import json
import re
import logging
import os
from datetime import datetime, timezone
from typing import Optional
from urllib.parse import urlparse

import stripe
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

logger = logging.getLogger(__name__)
TAX_MODE = "diy"
PAID = ("paid", "no_payment_required")
OPEN = ["pending", "failed", "expired"]
CATALOG = [
    {"emergent_product_id": "tracker_donation", "name": "Keep the Tide sewage tracker free", "tax_code": "txcd_90000001",
     "prices": [{"lookup_key": f"donate_{n}", "amount": n * 100, "currency": "gbp"} for n in (3, 5, 10, 25)]},
]
CATALOG_IDS = {e["emergent_product_id"] for e in CATALOG}
PRESETS = {p["lookup_key"]: p["amount"] for e in CATALOG for p in e["prices"]}


def stripe_ready() -> None:
    key = os.environ.get("STRIPE_SECRET_KEY")
    if not key:
        raise HTTPException(503, "Donations are not set up yet")
    stripe.api_key = key


def now():
    return datetime.now(timezone.utc)


def sync_catalog() -> None:
    products = {p.to_dict().get("metadata", {}).get("emergent_product_id"): p for p in stripe.Product.list(active=True).auto_paging_iter()}
    for entry in CATALOG:
        product = products.get(entry["emergent_product_id"]) or stripe.Product.create(
            name=entry["name"], metadata={"managed_by": "emergent", "emergent_product_id": entry["emergent_product_id"]})
        for p in entry["prices"]:
            found = stripe.Price.list(lookup_keys=[p["lookup_key"]], active=True, limit=1).data
            if found and found[0].product != product.id:
                logger.error("lookup_key %s held by another product", p["lookup_key"])
                continue
            if found and (found[0].unit_amount != p["amount"] or found[0].currency != p["currency"]):
                stripe.Price.modify(found[0].id, active=False)
                found = []
            if not found:
                stripe.Price.create(product=product.id, unit_amount=p["amount"], currency=p["currency"], lookup_key=p["lookup_key"], transfer_lookup_key=True)


async def sync_catalog_on_startup():
    if os.environ.get("STRIPE_MODE") == "live" or not os.environ.get("STRIPE_SECRET_KEY"):
        return
    stripe_ready()
    try:
        await run_in_threadpool(sync_catalog)
    except stripe.StripeError as e:
        logger.error("Stripe catalog sync failed: %s", e)


class DonateRequest(BaseModel):
    lookup_key: Optional[str] = Field(default=None, max_length=40)
    custom_pounds: Optional[int] = Field(default=None, ge=1, le=500)
    origin_url: str = Field(max_length=200)
    first_name: str = Field(default="", max_length=20)
    show_name: bool = False


def make_router(db) -> APIRouter:
    router = APIRouter()

    @router.get("/donations/options")
    async def options():
        return {"currency": "gbp", "presets": [{"lookup_key": k, "amount": v} for k, v in PRESETS.items()], "custom": {"min": 1, "max": 500}}

    @router.post("/donations/checkout")
    async def donate(req: DonateRequest, request: Request):
        host = urlparse(req.origin_url).hostname
        if host not in (request.url.hostname, (request.headers.get("x-forwarded-host") or "").split(",")[0].strip()):
            raise HTTPException(400, "Invalid origin_url")
        stripe_ready()
        if req.custom_pounds:
            line = {"price_data": {"currency": "gbp", "unit_amount": req.custom_pounds * 100, "product_data": {"name": CATALOG[0]["name"]}}, "quantity": 1}
            amount, key = req.custom_pounds * 100, "donate_custom"
        else:
            prices = (await run_in_threadpool(stripe.Price.list, lookup_keys=[req.lookup_key or ""], active=True, limit=1, expand=["data.product"])).data
            if not prices or prices[0].product.metadata.get("emergent_product_id") not in CATALOG_IDS:
                raise HTTPException(400, "Unknown amount")
            line, amount, key = {"price": prices[0].id, "quantity": 1}, prices[0].unit_amount, req.lookup_key
        session = await run_in_threadpool(stripe.checkout.Session.create, line_items=[line], mode="payment", submit_type="donate",
                                          success_url=f"{req.origin_url}/payment/success?session_id={{CHECKOUT_SESSION_ID}}",
                                          cancel_url=f"{req.origin_url}/payment/cancel", metadata={"kind": "donation", "lookup_key": key})
        await db.payment_transactions.insert_one({"session_id": session.id, "kind": "donation", "lookup_key": key, "amount_cents": amount, "currency": "gbp",
                                                  "status": "initiated", "payment_status": "pending", "created_at": now(), "updated_at": now(),
                                                  "first_name": re.sub(r"[^A-Za-zÀ-ÿ' -]", "", req.first_name).strip()[:20], "show_name": req.show_name})
        return {"checkout_url": session.url, "session_id": session.id}

    async def mark_paid(s: dict) -> None:
        await db.payment_transactions.update_one({"session_id": s["id"], "payment_status": {"$in": OPEN}},
                                                 {"$set": {"status": "completed", "payment_status": "paid", "stripe_customer_id": s.get("customer"),
                                                           "stripe_payment_intent_id": s.get("payment_intent"), "updated_at": now()}})

    @router.get("/supporters")
    async def supporters():
        rows = await db.payment_transactions.find({"kind": "donation", "payment_status": "paid", "show_name": True, "first_name": {"$nin": ["", None]}},
                                                  {"_id": 0, "first_name": 1, "updated_at": 1}).sort("updated_at", -1).limit(60).to_list(60)
        total = await db.payment_transactions.count_documents({"kind": "donation", "payment_status": "paid"})
        return {"items": [{"name": r["first_name"], "date": r["updated_at"].isoformat() if r.get("updated_at") else None} for r in rows], "count": total}

    @router.get("/payments/status/{session_id}")
    async def payment_status(session_id: str):
        record = await db.payment_transactions.find_one({"session_id": session_id}, {"_id": 0})
        if not record:
            raise HTTPException(404, "Payment not found")
        if record["payment_status"] in OPEN:
            stripe_ready()
            try:
                s = await run_in_threadpool(stripe.checkout.Session.retrieve, session_id)
                if s.payment_status in PAID:
                    await mark_paid(s.to_dict())
                    record = await db.payment_transactions.find_one({"session_id": session_id}, {"_id": 0})
            except stripe.StripeError:
                pass
        return {k: record.get(k) for k in ("session_id", "status", "payment_status", "amount_cents", "currency")}

    @router.post("/stripe/webhook")
    async def stripe_webhook(request: Request):
        stripe_ready()
        payload, secret = await request.body(), os.environ.get("STRIPE_WEBHOOK_SECRET")
        try:
            if secret:
                event = stripe.Webhook.construct_event(payload, request.headers.get("stripe-signature", ""), secret)
            else:
                event = await run_in_threadpool(stripe.Event.retrieve, json.loads(payload)["id"])
        except (ValueError, KeyError, TypeError, stripe.SignatureVerificationError, stripe.InvalidRequestError):
            raise HTTPException(400, "Invalid event")
        event = event.to_dict()
        obj, t = event["data"]["object"], event["type"]
        if t in ("checkout.session.completed", "checkout.session.async_payment_succeeded"):
            if obj.get("payment_status") in PAID:
                await mark_paid(obj)
        elif t in ("checkout.session.async_payment_failed", "checkout.session.expired"):
            state = "failed" if t.endswith("failed") else "expired"
            await db.payment_transactions.update_one({"session_id": obj["id"], "payment_status": {"$ne": "paid"}},
                                                     {"$set": {"status": state, "payment_status": state, "updated_at": now()}})
        elif t == "charge.refunded":
            state = "refunded" if obj.get("refunded") else "partially_refunded"
            await db.payment_transactions.update_one({"stripe_payment_intent_id": obj.get("payment_intent")},
                                                     {"$set": {"status": state, "payment_status": state, "updated_at": now()}})
        return {"received": True}

    return router
