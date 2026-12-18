import base64
import hashlib
import os
import re
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional
from urllib.parse import urlencode

import httpx
from cryptography.fernet import Fernet, InvalidToken
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import RedirectResponse
from pydantic import BaseModel

GRAPH_VERSION = "v23.0"
AUTH_URL = "https://www.instagram.com/oauth/authorize"
TOKEN_URL = "https://api.instagram.com/oauth/access_token"
GRAPH = f"https://graph.instagram.com/{GRAPH_VERSION}"
ORIGIN_RE = re.compile(r"^https://[A-Za-z0-9.-]+(:\d+)?$")
MEDIA_FIELDS = "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp"


def creds() -> Optional[tuple[str, str]]:
    app_id, secret = os.environ.get("INSTAGRAM_APP_ID"), os.environ.get("INSTAGRAM_APP_SECRET")
    return (app_id, secret) if app_id and secret else None


def fernet(secret: str) -> Fernet:
    return Fernet(base64.urlsafe_b64encode(hashlib.sha256(secret.encode()).digest()))


def digest(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def now() -> datetime:
    return datetime.now(timezone.utc)


def aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


class ConnectIn(BaseModel):
    origin: str


class ShareIn(BaseModel):
    media_id: str


def build_router(db, member, publish) -> APIRouter:
    r = APIRouter(prefix="/instagram")

    def require_creds() -> tuple[str, str]:
        c = creds()
        if not c:
            raise HTTPException(503, "Instagram isn't set up yet")
        return c

    @r.get("/status")
    async def status(user: dict = Depends(member)):
        acct = await db.instagram_accounts.find_one({"user_id": user["user_id"]}, {"_id": 0, "username": 1})
        return {"configured": creds() is not None, "connected": bool(acct), "username": acct.get("username") if acct else None}

    @r.post("/connect")
    async def connect(body: ConnectIn, user: dict = Depends(member)):
        app_id, _ = require_creds()
        if not ORIGIN_RE.match(body.origin):
            raise HTTPException(400, "Invalid origin")
        redirect_uri = f"{body.origin}/api/instagram/callback"
        state = secrets.token_urlsafe(32)
        await db.instagram_states.insert_one({"state_hash": digest(state), "user_id": user["user_id"],
                                              "redirect_uri": redirect_uri, "expires_at": now() + timedelta(minutes=10)})
        query = urlencode({"client_id": app_id, "redirect_uri": redirect_uri, "response_type": "code",
                           "scope": "instagram_business_basic", "state": state, "enable_fb_login": "false"})
        return {"url": f"{AUTH_URL}?{query}"}

    @r.get("/callback")
    async def callback(state: str = "", code: Optional[str] = None, error: Optional[str] = None, user: dict = Depends(member)):
        st = await db.instagram_states.find_one_and_delete({"state_hash": digest(state)}) if state else None
        if not st or aware(st["expires_at"]) < now():
            raise HTTPException(400, "This Instagram link has expired. Please try connecting again.")
        home = st["redirect_uri"].removesuffix("/api/instagram/callback") + "/home"
        if st["user_id"] != user["user_id"]:
            return RedirectResponse(f"{home}?instagram=error")
        if error or not code:
            return RedirectResponse(f"{home}?instagram=denied")
        app_id, secret = require_creds()
        try:
            async with httpx.AsyncClient(timeout=20) as http:
                short = await http.post(TOKEN_URL, data={"client_id": app_id, "client_secret": secret, "grant_type": "authorization_code",
                                                          "redirect_uri": st["redirect_uri"], "code": code})
                short.raise_for_status()
                sd = short.json()
                sd = sd.get("data", sd)
                sd = sd[0] if isinstance(sd, list) else sd
                long = await http.get(f"{GRAPH}/access_token", params={"grant_type": "ig_exchange_token", "client_secret": secret,
                                                                         "access_token": sd["access_token"]})
                long.raise_for_status()
                ld = long.json()
                token = ld["access_token"]
                me = await http.get(f"{GRAPH}/me", params={"fields": "user_id,username,account_type", "access_token": token})
                me.raise_for_status()
                md = me.json()
        except (httpx.HTTPError, KeyError, ValueError):
            return RedirectResponse(f"{home}?instagram=error")
        await db.instagram_accounts.update_one({"user_id": st["user_id"]}, {"$set": {
            "user_id": st["user_id"], "ig_user_id": str(md.get("user_id") or sd.get("user_id")), "username": md.get("username"),
            "account_type": md.get("account_type"), "token": fernet(secret).encrypt(token.encode()).decode(),
            "expires_at": now() + timedelta(seconds=int(ld.get("expires_in", 5184000))), "issued_at": now()}}, upsert=True)
        return RedirectResponse(f"{home}?instagram=connected")

    async def token_for(user_id: str, secret: str) -> tuple[dict, str]:
        acct = await db.instagram_accounts.find_one({"user_id": user_id}, {"_id": 0})
        if not acct:
            raise HTTPException(404, "Instagram isn't connected")
        try:
            token = fernet(secret).decrypt(acct["token"].encode()).decode()
        except InvalidToken:
            await db.instagram_accounts.delete_one({"user_id": user_id})
            raise HTTPException(409, "Please reconnect Instagram")
        exp, issued = aware(acct["expires_at"]), aware(acct["issued_at"])
        if exp <= now():
            raise HTTPException(409, "Your Instagram connection expired. Please reconnect.")
        if exp - now() < timedelta(days=7) and now() - issued > timedelta(days=1):
            async with httpx.AsyncClient(timeout=20) as http:
                res = await http.get(f"{GRAPH}/refresh_access_token", params={"grant_type": "ig_refresh_token", "access_token": token})
            if res.status_code == 200:
                data = res.json()
                token = data["access_token"]
                await db.instagram_accounts.update_one({"user_id": user_id}, {"$set": {
                    "token": fernet(secret).encrypt(token.encode()).decode(), "issued_at": now(),
                    "expires_at": now() + timedelta(seconds=int(data.get("expires_in", 5184000)))}})
        return acct, token

    @r.get("/media")
    async def media(after: Optional[str] = None, user: dict = Depends(member)):
        _, secret = require_creds()
        acct, token = await token_for(user["user_id"], secret)
        params = {"fields": MEDIA_FIELDS, "limit": 24, "access_token": token}
        if after:
            params["after"] = after
        try:
            async with httpx.AsyncClient(timeout=20) as http:
                res = await http.get(f"{GRAPH}/{acct['ig_user_id']}/media", params=params)
        except httpx.HTTPError:
            raise HTTPException(502, "Instagram didn't respond. Please try again.")
        if res.status_code in (400, 401, 403):
            raise HTTPException(409, "Your Instagram connection expired. Please reconnect.")
        if res.status_code == 429:
            raise HTTPException(429, "Instagram is busy. Try again in a minute.")
        if res.status_code >= 400:
            raise HTTPException(502, "Couldn't load your Instagram posts")
        data = res.json()
        nxt = (data.get("paging") or {}).get("cursors", {}).get("after") if (data.get("paging") or {}).get("next") else None
        return {"username": acct.get("username"), "items": data.get("data", []), "next_cursor": nxt}

    @r.post("/share")
    async def share(body: ShareIn, user: dict = Depends(member)):
        _, secret = require_creds()
        if not body.media_id.isdigit():
            raise HTTPException(400, "Invalid Instagram post")
        acct, token = await token_for(user["user_id"], secret)
        try:
            async with httpx.AsyncClient(timeout=30, follow_redirects=True) as http:
                res = await http.get(f"{GRAPH}/{body.media_id}", params={"fields": MEDIA_FIELDS + ",username", "access_token": token})
                if res.status_code >= 400:
                    raise HTTPException(404, "Couldn't find that Instagram post")
                m = res.json()
                if acct.get("username") and m.get("username") != acct["username"]:
                    raise HTTPException(403, "You can only share your own Instagram posts")
                src = m.get("thumbnail_url") if m.get("media_type") == "VIDEO" else (m.get("media_url") or m.get("thumbnail_url"))
                if not src:
                    raise HTTPException(400, "This post has no photo Tide can share")
                img = await http.get(src)
                img.raise_for_status()
        except httpx.HTTPError:
            raise HTTPException(502, "Instagram didn't respond. Please try again.")
        return await publish(user, (m.get("caption") or "").strip(), img.content, img.headers.get("content-type", ""))

    @r.delete("/connection")
    async def disconnect(user: dict = Depends(member)):
        await db.instagram_accounts.delete_one({"user_id": user["user_id"]})
        return {"ok": True}

    return r
