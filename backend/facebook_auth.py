import hashlib
import hmac
import os
import re
import secrets
import time
import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import RedirectResponse
from pymongo.errors import DuplicateKeyError

GRAPH_VERSION = "v23.0"
GRAPH = f"https://graph.facebook.com/{GRAPH_VERSION}"
STATE_COOKIE = "fb_oauth_state"


def creds() -> Optional[tuple[str, str]]:
    app_id, secret = os.environ.get("META_APP_ID"), os.environ.get("META_APP_SECRET")
    return (app_id, secret) if app_id and secret else None


def now() -> datetime:
    return datetime.now(timezone.utc)


def digest(v: str) -> str:
    return hashlib.sha256(v.encode()).hexdigest()


def site_origin(request: Request) -> str:
    # Ingress sets X-Forwarded-Host to the routed host (client values are replaced); Meta still enforces exact registered URIs.
    host = (request.headers.get("x-forwarded-host") or "").split(",")[0].strip()
    if not host:
        raise HTTPException(400, "Unknown host")
    return f"https://{host}"


def build_router(db) -> APIRouter:
    r = APIRouter(prefix="/auth/facebook")

    async def graph_get(path: str, params: dict) -> dict:
        async with httpx.AsyncClient(timeout=15) as http:
            res = await http.get(f"{GRAPH}/{path}", params=params)
        if res.is_error:
            raise HTTPException(502, "Meta sign-in request failed")
        return res.json()

    async def find_or_create(profile: dict) -> str:
        fb_id = str(profile.get("id") or "")
        if not fb_id:
            raise HTTPException(502, "Meta did not return a user id")
        user = await db.users.find_one({"facebook_id": fb_id}, {"_id": 0, "user_id": 1})
        if user:
            return user["user_id"]
        email = (profile.get("email") or "").strip().lower()
        if "@" not in email:
            raise HTTPException(409, "email_required")
        picture = ((profile.get("picture") or {}).get("data") or {}).get("url")
        existing = await db.users.find_one({"email": {"$regex": f"^{re.escape(email)}$", "$options": "i"}}, {"_id": 0})
        if existing:
            if existing.get("facebook_id") and existing["facebook_id"] != fb_id:
                raise HTTPException(409, "already_linked")
            await db.users.update_one({"user_id": existing["user_id"]}, {"$set": {"facebook_id": fb_id}})
            return existing["user_id"]
        user_id = f"user_{uuid.uuid4().hex[:12]}"
        try:
            await db.users.insert_one({"user_id": user_id, "email": email, "name": profile.get("name") or email.split("@")[0],
                                       "picture": picture, "facebook_id": fb_id, "handle": None, "bio": "",
                                       "created_at": now().isoformat()})
        except DuplicateKeyError:
            again = await db.users.find_one({"email": email}, {"_id": 0, "user_id": 1})
            if not again:
                raise
            await db.users.update_one({"user_id": again["user_id"]}, {"$set": {"facebook_id": fb_id}})
            return again["user_id"]
        return user_id

    @r.get("/status")
    async def status():
        return {"configured": creds() is not None}

    @r.get("/start")
    async def start(request: Request):
        c = creds()
        if not c:
            raise HTTPException(503, "Facebook sign-in isn't set up yet")
        origin = site_origin(request)
        state = secrets.token_urlsafe(32)
        redirect_uri = f"{origin}/api/auth/facebook/callback"
        await db.oauth_states.insert_one({"state_hash": digest(state), "provider": "facebook", "redirect_uri": redirect_uri,
                                          "expires_at": now() + timedelta(minutes=10)})
        query = urlencode({"client_id": c[0], "redirect_uri": redirect_uri, "state": state,
                           "response_type": "code", "scope": "public_profile,email"})
        resp = RedirectResponse(f"https://www.facebook.com/{GRAPH_VERSION}/dialog/oauth?{query}", status_code=302)
        resp.set_cookie(STATE_COOKIE, state, max_age=600, httponly=True, secure=True, samesite="lax", path="/api/auth/facebook")
        return resp

    @r.get("/callback")
    async def callback(request: Request, state: str = "", code: Optional[str] = None, error: Optional[str] = None):
        origin = site_origin(request)

        def back(err: Optional[str] = None) -> RedirectResponse:
            resp = RedirectResponse(f"{origin}/?auth_error={err}" if err else f"{origin}/home", status_code=302)
            resp.delete_cookie(STATE_COOKIE, path="/api/auth/facebook")
            return resp

        cookie = request.cookies.get(STATE_COOKIE) or ""
        st = await db.oauth_states.find_one_and_delete({"state_hash": digest(state), "provider": "facebook"}) if state else None
        if not st or not cookie or not hmac.compare_digest(cookie, state):
            return back("facebook_expired")
        exp = st["expires_at"] if st["expires_at"].tzinfo else st["expires_at"].replace(tzinfo=timezone.utc)
        if exp < now():
            return back("facebook_expired")
        if error or not code:
            return back("facebook_cancelled")
        c = creds()
        if not c:
            return back("facebook_failed")
        app_id, secret = c
        try:
            tok = await graph_get("oauth/access_token", {"client_id": app_id, "client_secret": secret,
                                                         "redirect_uri": st["redirect_uri"], "code": code})
            access = tok["access_token"]
            dbg = (await graph_get("debug_token", {"input_token": access, "access_token": f"{app_id}|{secret}"})).get("data") or {}
            if not dbg.get("is_valid") or str(dbg.get("app_id")) != app_id:
                return back("facebook_failed")
            ts = str(int(time.time()))
            proof = hmac.new(secret.encode(), f"{access}|{ts}".encode(), hashlib.sha256).hexdigest()
            profile = await graph_get("me", {"fields": "id,name,email,picture.type(large)", "access_token": access,
                                             "appsecret_proof": proof, "appsecret_time": ts})
            user_id = await find_or_create(profile)
        except HTTPException as exc:
            return back("facebook_email_required" if exc.detail == "email_required"
                        else "facebook_already_linked" if exc.detail == "already_linked" else "facebook_failed")
        except (KeyError, ValueError, httpx.HTTPError):
            return back("facebook_failed")
        token = f"fb_{secrets.token_urlsafe(40)}"
        await db.user_sessions.insert_one({"session_token": token, "user_id": user_id, "provider": "facebook",
                                           "expires_at": now() + timedelta(days=7), "created_at": now()})
        resp = back()
        resp.set_cookie("session_token", token, httponly=True, secure=True, samesite="none", path="/", max_age=7 * 24 * 3600)
        return resp

    return r
