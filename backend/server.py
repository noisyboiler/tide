import payments
from zoneinfo import ZoneInfo
import base64
from PIL import Image
import secrets
import contextvars
import html
import asyncio
import io
from xml.sax.saxutils import escape as xml_escape
import hashlib
import hmac
import json
import logging
import math
import os
import random
from email.utils import parsedate_to_datetime
import xml.etree.ElementTree as ET
import re
import time
import unicodedata
import uuid
from collections import Counter
from contextlib import suppress
from datetime import datetime, timedelta, timezone
from html import escape, unescape
from pathlib import Path
from typing import Optional
from urllib.parse import unquote, quote, urlparse

import httpx
import requests
from dotenv import load_dotenv
from fastapi import APIRouter, Depends, FastAPI, File, Form, HTTPException, Query, Request, Response, UploadFile
from fastapi.responses import HTMLResponse, JSONResponse
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field
from pymongo import ASCENDING, DESCENDING, IndexModel, UpdateOne
from pymongo.errors import DuplicateKeyError
from starlette.concurrency import run_in_threadpool
from starlette.middleware.cors import CORSMiddleware

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

from storage import APP_NAME, get_object, put_object  # noqa: E402
from emailer import send_email  # noqa: E402
from beach_photos import commons_photos_near, rank_photos  # noqa: E402

client = AsyncIOMotorClient(os.environ['MONGO_URL'], maxPoolSize=40, serverSelectionTimeoutMS=8000, connectTimeoutMS=8000, socketTimeoutMS=60000)
db = client[os.environ['DB_NAME']]
health_client = AsyncIOMotorClient(os.environ['MONGO_URL'], maxPoolSize=2, serverSelectionTimeoutMS=4000, connectTimeoutMS=4000)
logger = logging.getLogger(__name__)

METEO_PAUSE = {"until": 0.0}
_raw_send = httpx.AsyncClient.send


async def _guarded_send(self, request, *args, **kwargs):
    # one shared brake for every Open-Meteo call: after a 429, stop calling until the wait is over
    if not request.url.host.endswith("open-meteo.com"):
        return await _raw_send(self, request, *args, **kwargs)
    if time.time() < METEO_PAUSE["until"]:
        return httpx.Response(429, request=request, headers={"x-tide-paused": "1"})
    r = await _raw_send(self, request, *args, **kwargs)
    if r.status_code == 429:
        ra = r.headers.get("retry-after", "")
        METEO_PAUSE["until"] = time.time() + min(max(int(ra) if ra.isdigit() else 900, 60), 3600)
        logger.warning("open-meteo rate limited, pausing calls for %ds", int(METEO_PAUSE["until"] - time.time()))
    return r


INSTANCE = uuid.uuid4().hex

INDEXES: dict[str, list[IndexModel]] = {
    "users": [
        IndexModel([("user_id", ASCENDING)], name="user_id", unique=True),
        IndexModel([("email", ASCENDING)], name="email_1", unique=True,
                   partialFilterExpression={"email": {"$type": "string"}}),
        IndexModel([("handle", ASCENDING)], name="handle", unique=True,
                   partialFilterExpression={"handle": {"$type": "string"}}),
        IndexModel([("facebook_id", ASCENDING)], name="facebook_id", unique=True,
                   partialFilterExpression={"facebook_id": {"$type": "string"}}),
        IndexModel([("created_at", DESCENDING)], name="created_desc"),
    ],
    "user_sessions": [
        IndexModel([("session_token", ASCENDING)], name="token", unique=True),
        IndexModel([("user_id", ASCENDING)], name="user_id"),
        IndexModel([("expires_at", ASCENDING)], name="ttl", expireAfterSeconds=0),
    ],
    "beaches": [
        IndexModel([("slug", ASCENDING)], name="slug", unique=True),
        IndexModel([("lat", ASCENDING), ("lon", ASCENDING)], name="lat_lon", unique=True),
        IndexModel([("country_slug", ASCENDING), ("region_slug", ASCENDING)], name="country_region"),
    ],
    "sea_grid": [IndexModel([("cell", ASCENDING)], name="cell", unique=True), IndexModel([("at", ASCENDING)], name="at")],
    "waves": [
        IndexModel([("wave_id", ASCENDING)], name="wave_id", unique=True),
        IndexModel([("created_at", DESCENDING)], name="created_desc"),
        IndexModel([("author_id", ASCENDING), ("created_at", DESCENDING)], name="author_created"),
        IndexModel([("parent_id", ASCENDING), ("created_at", ASCENDING)], name="parent_created"),
    ],
    "shells": [IndexModel([("user_id", ASCENDING), ("wave_id", ASCENDING)], name="user_wave", unique=True)],
    "ripples": [
        IndexModel([("user_id", ASCENDING), ("wave_id", ASCENDING)], name="user_wave", unique=True),
        IndexModel([("user_id", ASCENDING), ("created_at", DESCENDING)], name="user_created"),
    ],
    "follows": [
        IndexModel([("follower_id", ASCENDING), ("followee_id", ASCENDING)], name="pair", unique=True),
        IndexModel([("followee_id", ASCENDING)], name="followee"),
    ],
    "files": [IndexModel([("storage_path", ASCENDING)], name="path", unique=True)],
    "instagram_states": [
        IndexModel([("state_hash", ASCENDING)], name="state", unique=True),
        IndexModel([("expires_at", ASCENDING)], name="ttl", expireAfterSeconds=0),
    ],
    "instagram_accounts": [IndexModel([("user_id", ASCENDING)], name="user_id", unique=True)],
    "bookmarks": [
        IndexModel([("user_id", ASCENDING), ("wave_id", ASCENDING)], name="user_wave", unique=True),
        IndexModel([("user_id", ASCENDING), ("created_at", DESCENDING)], name="user_created"),
    ],
    "cron_runs": [IndexModel([("run_id", ASCENDING)], name="run_id", unique=True)],
    "notes": [IndexModel([("user_id", ASCENDING), ("created_at", DESCENDING)], name="user_created"),
              IndexModel([("note_id", ASCENDING)], name="note_id", unique=True)],
    "coastal_photos": [
        IndexModel([("photo_id", ASCENDING)], name="photo_id", unique=True),
        IndexModel([("storage_path", ASCENDING)], name="path", unique=True),
        IndexModel([("region", ASCENDING), ("created_at", DESCENDING)], name="region_created"),
    ],
    "oauth_states": [
        IndexModel([("state_hash", ASCENDING)], name="state", unique=True),
        IndexModel([("expires_at", ASCENDING)], name="ttl", expireAfterSeconds=0),
    ],
    "beach_of_day": [IndexModel([("day", ASCENDING)], name="day", unique=True)],
    "beach_photos": [IndexModel([("slug", ASCENDING)], name="slug", unique=True)],
    "tide_cache": [IndexModel([("cid", ASCENDING)], name="cid", unique=True)],
    "notifications": [
        IndexModel([("user_id", ASCENDING), ("actor_id", ASCENDING), ("type", ASCENDING), ("wave_id", ASCENDING), ("ref_id", ASCENDING)], name="dedupe", unique=True),
        IndexModel([("user_id", ASCENDING), ("created_at", DESCENDING)], name="user_created"),
        IndexModel([("user_id", ASCENDING), ("read", ASCENDING)], name="user_read"),
    ],
}


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:
                logger.error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)


app = FastAPI()
IN_REQUEST = contextvars.ContextVar("in_request", default=False)


@app.middleware("http")
async def mark_request(request, call_next):
    IN_REQUEST.set(True)
    return await call_next(request)
api = APIRouter(prefix="/api")

HANDLE_RE = re.compile(r"^[a-zA-Z0-9_]{3,15}$")
MAX_TEXT = 280
MAX_UPLOAD = 8 * 1024 * 1024
MIME_TYPES = {"jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "gif": "image/gif", "webp": "image/webp"}
PAGE = 30


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


# ---------- serialization ----------
def file_url(path: Optional[str]) -> Optional[str]:
    return f"/api/files/{path}" if path else None


def public_user(u: dict) -> dict:
    return {
        "user_id": u["user_id"],
        "name": u.get("name") or "",
        "handle": u.get("handle"),
        "bio": u.get("bio") or "",
        "avatar": file_url(u.get("avatar_path")) or u.get("picture") or "",
        "banner": file_url(u.get("banner_path")) or u.get("banner_url") or "",
        "banner_credit": None if u.get("banner_path") else BG_CREDITS.get(u.get("banner_url") or ""),
        "created_at": u.get("created_at", ""),
    }


def me_user(u: dict) -> dict:
    return {**public_user(u), "email": u.get("email", ""), "email_alerts": u.get("email_alerts", True),
            "weekly_digest": u.get("weekly_digest", True), "fav_scenes": u.get("fav_scenes", []), "tide_spots": u.get("tide_spots", [])}


async def serialize_waves(waves: list[dict], viewer_id: str) -> list[dict]:
    if not waves:
        return []
    ids = [w["wave_id"] for w in waves]
    parent_ids = list({w["parent_id"] for w in waves if w.get("parent_id")})
    parents = {p["wave_id"]: p["author_id"] async for p in db.waves.find({"wave_id": {"$in": parent_ids}}, {"_id": 0, "wave_id": 1, "author_id": 1})}
    author_ids = list({w["author_id"] for w in waves} | set(parents.values()))
    authors = {u["user_id"]: public_user(u) async for u in db.users.find({"user_id": {"$in": author_ids}}, {"_id": 0})}
    shelled = {d["wave_id"] async for d in db.shells.find({"user_id": viewer_id, "wave_id": {"$in": ids}}, {"_id": 0, "wave_id": 1})}
    saved = {d["wave_id"] async for d in db.bookmarks.find({"user_id": viewer_id, "wave_id": {"$in": ids}}, {"_id": 0, "wave_id": 1})}
    rippled = {d["wave_id"] async for d in db.ripples.find({"user_id": viewer_id, "wave_id": {"$in": ids}}, {"_id": 0, "wave_id": 1})}
    out = []
    for w in waves:
        author = authors.get(w["author_id"])
        if not author:
            continue
        parent_author = authors.get(parents.get(w.get("parent_id") or "", ""))
        out.append({
            "wave_id": w["wave_id"],
            "text": w.get("text", ""),
            "image": file_url(w.get("image_path")) or w.get("image_url"),
            "created_at": w["created_at"],
            "shell_count": w.get("shell_count", 0),
            "ripple_count": w.get("ripple_count", 0),
            "echo_count": w.get("echo_count", 0),
            "parent_id": w.get("parent_id"),
            "reply_to_handle": parent_author["handle"] if parent_author else None,
            "author": author,
            "shelled": w["wave_id"] in shelled,
            "rippled": w["wave_id"] in rippled,
            "saved": w["wave_id"] in saved,
            "scene": w.get("scene"),
            "tide_card": w.get("tide_card"),
        })
    return out


# ---------- auth ----------
SIGN_IN_CLOSED = True


async def get_current_user(request: Request) -> dict:
    if SIGN_IN_CLOSED:
        raise HTTPException(401, "Sign-in is closed")
    token = request.cookies.get("session_token")
    if not token:
        header = request.headers.get("Authorization", "")
        if header.startswith("Bearer "):
            token = header[7:]
    if not token:
        raise HTTPException(401, "Not authenticated")
    session = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
    if not session:
        raise HTTPException(401, "Invalid session")
    expires_at = session["expires_at"]
    if isinstance(expires_at, str):
        expires_at = datetime.fromisoformat(expires_at)
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < datetime.now(timezone.utc):
        raise HTTPException(401, "Session expired")
    user = await db.users.find_one({"user_id": session["user_id"]}, {"_id": 0})
    if not user:
        raise HTTPException(401, "User not found")
    return user


async def member(user: dict = Depends(get_current_user)) -> dict:
    if not user.get("handle"):
        raise HTTPException(403, "Pick a handle first")
    return user


class SessionIn(BaseModel):
    session_id: str


@api.post("/auth/session")
async def create_session(body: SessionIn, response: Response):
    if SIGN_IN_CLOSED:
        raise HTTPException(410, "Sign-in is closed")
    async with httpx.AsyncClient(timeout=15) as http:
        r = await http.get("https://api.emergent.sh/auth/v1/env/oauth/session-data",
                           headers={"X-Session-ID": body.session_id})
    if r.status_code != 200:
        raise HTTPException(401, "Invalid session")
    data = r.json()
    email = data["email"]
    existing = await db.users.find_one({"email": email}, {"_id": 0})
    if existing:
        user_id = existing["user_id"]
        await db.users.update_one({"user_id": user_id}, {"$set": {"picture": data.get("picture")}})
    else:
        user_id = f"user_{uuid.uuid4().hex[:12]}"
        await db.users.insert_one({
            "user_id": user_id, "email": email, "name": data.get("name") or email.split("@")[0],
            "picture": data.get("picture"), "handle": None, "bio": "", "created_at": now_iso(),
        })
    token = data["session_token"]
    await db.user_sessions.insert_one({
        "session_token": token, "user_id": user_id,
        "expires_at": datetime.now(timezone.utc) + timedelta(days=7),
        "created_at": datetime.now(timezone.utc),
    })
    response.set_cookie("session_token", token, httponly=True, secure=True, samesite="none",
                        path="/", max_age=7 * 24 * 3600)
    user = await db.users.find_one({"user_id": user_id}, {"_id": 0})
    return {"session_token": token, "user": me_user(user)}


@api.get("/auth/me")
async def auth_me(user: dict = Depends(get_current_user)):
    return me_user(user)


@api.post("/auth/logout")
async def logout(request: Request, response: Response):
    token = request.cookies.get("session_token")
    header = request.headers.get("Authorization", "")
    if not token and header.startswith("Bearer "):
        token = header[7:]
    if token:
        await db.user_sessions.delete_one({"session_token": token})
    response.delete_cookie("session_token", path="/", secure=True, samesite="none")
    return {"ok": True}


# ---------- profile ----------
async def owned_file(path: Optional[str], user_id: str) -> Optional[str]:
    if not path:
        return None
    rec = await db.files.find_one({"storage_path": path, "owner_id": user_id, "is_deleted": False}, {"_id": 0})
    if not rec:
        raise HTTPException(400, "Unknown image")
    return path


@api.get("/handles/check")
async def check_handle(handle: str, user: dict = Depends(get_current_user)):
    if not HANDLE_RE.match(handle):
        return {"available": False, "reason": "3–15 letters, numbers or _"}
    taken = await db.users.find_one({"handle": handle.lower(), "user_id": {"$ne": user["user_id"]}}, {"_id": 0, "user_id": 1})
    return {"available": not taken, "reason": "Already taken" if taken else ""}


class OnboardIn(BaseModel):
    handle: str
    name: str = Field(min_length=1, max_length=50)
    bio: str = Field(default="", max_length=160)
    avatar_path: Optional[str] = None


@api.post("/me/onboard")
async def onboard(body: OnboardIn, user: dict = Depends(get_current_user)):
    if user.get("handle"):
        raise HTTPException(400, "Handle already set")
    if not HANDLE_RE.match(body.handle):
        raise HTTPException(400, "Handle must be 3–15 letters, numbers or _")
    update = {"handle": body.handle.lower(), "name": body.name.strip(), "bio": body.bio.strip()}
    if body.avatar_path:
        update["avatar_path"] = await owned_file(body.avatar_path, user["user_id"])
    try:
        await db.users.update_one({"user_id": user["user_id"]}, {"$set": update})
    except DuplicateKeyError:
        raise HTTPException(409, "That handle is taken")
    return me_user(await db.users.find_one({"user_id": user["user_id"]}, {"_id": 0}))


class ProfileIn(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=50)
    bio: Optional[str] = Field(default=None, max_length=160)
    avatar_path: Optional[str] = None
    banner_path: Optional[str] = None
    coastal_banner: Optional[str] = None
    email_alerts: Optional[bool] = None
    weekly_digest: Optional[bool] = None


@api.delete("/me")
async def delete_account(user: dict = Depends(get_current_user)):
    # Explicit, user-confirmed account deletion: remove personal data, soft-delete their waves and files.
    await erase_account(user["user_id"])
    response = JSONResponse({"ok": True})
    response.delete_cookie("session_token", path="/", secure=True, samesite="none")
    return response


async def erase_account(uid: str) -> None:
    shells = [d["wave_id"] async for d in db.shells.find({"user_id": uid}, {"_id": 0, "wave_id": 1})]
    ripples = [d["wave_id"] async for d in db.ripples.find({"user_id": uid}, {"_id": 0, "wave_id": 1})]
    if shells:
        await db.waves.update_many({"wave_id": {"$in": shells}}, {"$inc": {"shell_count": -1}})
    if ripples:
        await db.waves.update_many({"wave_id": {"$in": ripples}}, {"$inc": {"ripple_count": -1}})
    async for r in db.waves.find({"author_id": uid, "is_deleted": False, "parent_id": {"$ne": None}}, {"_id": 0, "parent_id": 1}):
        await db.waves.update_one({"wave_id": r["parent_id"]}, {"$inc": {"echo_count": -1}})
    await db.waves.update_many({"author_id": uid}, {"$set": {"is_deleted": True}})
    await db.files.update_many({"owner_id": uid}, {"$set": {"is_deleted": True}})
    await db.coastal_photos.update_many({"owner_id": uid}, {"$set": {"is_deleted": True}})
    for coll, field in (("shells", "user_id"), ("ripples", "user_id"), ("bookmarks", "user_id"), ("instagram_accounts", "user_id"), ("notes", "user_id"),
                        ("user_sessions", "user_id"), ("notifications", "user_id"), ("notifications", "actor_id"),
                        ("follows", "follower_id"), ("follows", "followee_id")):
        await db[coll].delete_many({field: uid})
    await db.users.update_one({"user_id": uid}, {
        "$set": {"is_deleted": True, "deleted_at": now_iso(), "name": "Deleted sailor", "bio": ""},
        "$unset": {k: "" for k in ("email", "picture", "handle", "avatar_path", "banner_path", "banner_url", "facebook_id",
                                   "last_alert_at", "digest_week", "email_alerts", "weekly_digest", "fav_scenes", "tide_spots")}})


# Owner-requested removal of the two QA accounts; matched by their exact ids/emails only.
QA_ACCOUNTS = {"user_ids": ["user_test1", "user_test2"], "emails": ["test.user.1@example.com", "test.user.2@example.com"]}


async def remove_qa_accounts() -> None:
    q = {"is_deleted": {"$ne": True}, "$or": [{"user_id": {"$in": QA_ACCOUNTS["user_ids"]}}, {"email": {"$in": QA_ACCOUNTS["emails"]}}]}
    async for u in db.users.find(q, {"_id": 0, "user_id": 1}):
        await erase_account(u["user_id"])
        logger.info("removed QA account %s", u["user_id"])


@api.get("/notes")
async def list_notes(user: dict = Depends(member)):
    return await db.notes.find({"user_id": user["user_id"]}, {"_id": 0, "user_id": 0}).sort([("pinned", -1), ("created_at", -1)]).limit(200).to_list(200)


class NoteIn(BaseModel):
    text: str = Field(min_length=1, max_length=1000)


@api.post("/notes")
async def add_note(body: NoteIn, user: dict = Depends(member)):
    doc = {"note_id": f"note_{uuid.uuid4().hex[:12]}", "user_id": user["user_id"], "text": body.text.strip(), "created_at": now_iso()}
    await db.notes.insert_one(doc.copy())
    return {k: v for k, v in doc.items() if k != "user_id"}


class PinIn(BaseModel):
    pinned: bool


@api.post("/notes/{note_id}/pin")
async def pin_note(note_id: str, body: PinIn, user: dict = Depends(member)):
    res = await db.notes.update_one({"note_id": note_id, "user_id": user["user_id"]}, {"$set": {"pinned": body.pinned}})
    if not res.matched_count:
        raise HTTPException(404, "Note not found")
    return {"ok": True, "pinned": body.pinned}


class CountsIn(BaseModel):
    ids: list[str] = Field(max_length=100)


@api.post("/waves/counts")
async def wave_counts(body: CountsIn):
    docs = await db.waves.find({"wave_id": {"$in": body.ids}, "is_deleted": {"$ne": True}},
                               {"_id": 0, "wave_id": 1, "shell_count": 1, "ripple_count": 1, "echo_count": 1}).to_list(100)
    return {d["wave_id"]: {k: d.get(k, 0) for k in ("shell_count", "ripple_count", "echo_count")} for d in docs}


@api.delete("/notes/{note_id}")
async def delete_note(note_id: str, user: dict = Depends(member)):
    res = await db.notes.delete_one({"note_id": note_id, "user_id": user["user_id"]})
    if not res.deleted_count:
        raise HTTPException(404, "Note not found")
    return {"ok": True}


async def is_coastal_photo(url: str) -> bool:
    if url in BG_CREDITS:
        return True
    return bool(url.startswith("/api/files/") and await db.coastal_photos.find_one(
        {"storage_path": url.removeprefix("/api/files/"), "is_deleted": False}, {"_id": 0, "photo_id": 1}))


class SceneIn(BaseModel):
    url: str = Field(min_length=1, max_length=2000)


@api.post("/me/fav-scenes")
async def add_fav_scene(body: SceneIn, user: dict = Depends(member)):
    if not await is_coastal_photo(body.url):
        raise HTTPException(400, "Pick one of the coastal photos")
    await db.users.update_one({"user_id": user["user_id"], "fav_scenes.49": {"$exists": False}}, {"$addToSet": {"fav_scenes": body.url}})
    u = await db.users.find_one({"user_id": user["user_id"]}, {"_id": 0, "fav_scenes": 1})
    if body.url not in u.get("fav_scenes", []):
        raise HTTPException(400, "You can keep up to 50 favourite scenes")
    return {"fav_scenes": u["fav_scenes"]}


@api.post("/me/fav-scenes/remove")
async def remove_fav_scene(body: SceneIn, user: dict = Depends(member)):
    await db.users.update_one({"user_id": user["user_id"]}, {"$pull": {"fav_scenes": body.url}})
    u = await db.users.find_one({"user_id": user["user_id"]}, {"_id": 0, "fav_scenes": 1})
    return {"fav_scenes": u.get("fav_scenes", [])}


class TideSpotIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    area: str = Field(default="", max_length=200)
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)


class SpotRef(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)


@api.post("/me/tide-spots")
async def add_tide_spot(body: TideSpotIn, user: dict = Depends(member)):
    spot = {"name": body.name.strip(), "area": body.area.strip(), "lat": round(body.lat, 4), "lon": round(body.lon, 4)}
    await db.users.update_one(
        {"user_id": user["user_id"], "tide_spots.11": {"$exists": False}, "tide_spots": {"$not": {"$elemMatch": {"lat": spot["lat"], "lon": spot["lon"]}}}},
        {"$push": {"tide_spots": spot}})
    u = await db.users.find_one({"user_id": user["user_id"]}, {"_id": 0, "tide_spots": 1})
    spots = u.get("tide_spots", [])
    if not any(s["lat"] == spot["lat"] and s["lon"] == spot["lon"] for s in spots):
        raise HTTPException(400, "You can pin up to 12 tide spots")
    return {"tide_spots": spots}


@api.post("/me/tide-spots/remove")
async def remove_tide_spot(body: SpotRef, user: dict = Depends(member)):
    await db.users.update_one({"user_id": user["user_id"]}, {"$pull": {"tide_spots": {"lat": round(body.lat, 4), "lon": round(body.lon, 4)}}})
    u = await db.users.find_one({"user_id": user["user_id"]}, {"_id": 0, "tide_spots": 1})
    return {"tide_spots": u.get("tide_spots", [])}


@api.patch("/me")
async def update_me(body: ProfileIn, user: dict = Depends(member)):
    update: dict = {}
    if body.email_alerts is not None:
        update["email_alerts"] = body.email_alerts
    if body.weekly_digest is not None:
        update["weekly_digest"] = body.weekly_digest
    if body.name is not None:
        update["name"] = body.name.strip()
    if body.bio is not None:
        update["bio"] = body.bio.strip()
    if body.avatar_path:
        update["avatar_path"] = await owned_file(body.avatar_path, user["user_id"])
    if body.banner_path:
        update["banner_path"] = await owned_file(body.banner_path, user["user_id"])
    unset: dict = {}
    if body.coastal_banner:
        if not await is_coastal_photo(body.coastal_banner):
            raise HTTPException(400, "Pick one of the coastal photos")
        update["banner_url"] = body.coastal_banner
        unset["banner_path"] = ""
    if update:
        await db.users.update_one({"user_id": user["user_id"]}, {"$set": update, **({"$unset": unset} if unset else {})})
    return me_user(await db.users.find_one({"user_id": user["user_id"]}, {"_id": 0}))


async def user_by_handle(handle: str) -> dict:
    u = await db.users.find_one({"handle": handle.lower().lstrip("@")}, {"_id": 0})
    if not u:
        raise HTTPException(404, "Sailor not found")
    return u


@api.get("/users/suggestions")
async def suggestions(user: dict = Depends(member)):
    following = [f["followee_id"] async for f in db.follows.find({"follower_id": user["user_id"]}, {"_id": 0, "followee_id": 1})]
    exclude = following + [user["user_id"]]
    docs = await db.users.find({"user_id": {"$nin": exclude}, "handle": {"$type": "string"}}, {"_id": 0}).sort("created_at", -1).limit(5).to_list(5)
    return [public_user(u) for u in docs]


@api.get("/users/{handle}")
async def get_profile(handle: str, user: dict = Depends(member)):
    u = await user_by_handle(handle)
    uid = u["user_id"]
    waves_count, followers, following, is_following, ig = await asyncio.gather(
        db.waves.count_documents({"author_id": uid, "is_deleted": False, "parent_id": None}),
        db.follows.count_documents({"followee_id": uid}),
        db.follows.count_documents({"follower_id": uid}),
        db.follows.find_one({"follower_id": user["user_id"], "followee_id": uid}, {"_id": 0}),
        db.instagram_accounts.find_one({"user_id": uid}, {"_id": 0, "username": 1}),
    )
    return {**public_user(u), "waves_count": waves_count, "followers_count": followers,
            "following_count": following, "is_following": bool(is_following), "is_me": uid == user["user_id"],
            "instagram": ig.get("username") if ig else None}


@api.post("/users/{handle}/follow")
async def follow(handle: str, request: Request, user: dict = Depends(member)):
    u = await user_by_handle(handle)
    if u["user_id"] == user["user_id"]:
        raise HTTPException(400, "You can't follow yourself")
    with suppress(DuplicateKeyError):
        await db.follows.insert_one({"follower_id": user["user_id"], "followee_id": u["user_id"], "created_at": now_iso()})
        await notify(u["user_id"], user["user_id"], "follow", origin=app_origin(request))
    return {"is_following": True, "followers_count": await db.follows.count_documents({"followee_id": u["user_id"]})}


@api.delete("/users/{handle}/follow")
async def unfollow(handle: str, user: dict = Depends(member)):
    u = await user_by_handle(handle)
    await db.follows.delete_one({"follower_id": user["user_id"], "followee_id": u["user_id"]})
    return {"is_following": False, "followers_count": await db.follows.count_documents({"followee_id": u["user_id"]})}


# ---------- feed ----------
async def build_items(viewer_id: str, author_ids: Optional[list[str]], rippler_ids: list[str], before: Optional[str]) -> dict:
    ts_filter = {"$lt": before} if before else {"$exists": True}
    wq: dict = {"is_deleted": False, "parent_id": None, "created_at": ts_filter}
    if author_ids is not None:
        wq["author_id"] = {"$in": author_ids}
    waves = await db.waves.find(wq, {"_id": 0}).sort("created_at", -1).limit(PAGE).to_list(PAGE)
    ripples = []
    if rippler_ids:
        ripples = await db.ripples.find({"user_id": {"$in": rippler_ids}, "created_at": ts_filter}, {"_id": 0}).sort("created_at", -1).limit(PAGE).to_list(PAGE)
    rippled_waves = {w["wave_id"]: w async for w in db.waves.find({"wave_id": {"$in": [r["wave_id"] for r in ripples]}, "is_deleted": False}, {"_id": 0})}
    entries = [("wave", w["created_at"], w, None, w["wave_id"]) for w in waves]
    entries += [("ripple", r["created_at"], rippled_waves[r["wave_id"]], r["user_id"], r["ripple_id"]) for r in ripples if r["wave_id"] in rippled_waves]
    entries.sort(key=lambda e: e[1], reverse=True)
    entries = entries[:PAGE]
    serialized = {w["wave_id"]: w for w in await serialize_waves(list({e[2]["wave_id"]: e[2] for e in entries}.values()), viewer_id)}
    ripplers = {u["user_id"]: public_user(u) async for u in db.users.find({"user_id": {"$in": list({e[3] for e in entries if e[3]})}}, {"_id": 0})}
    items = []
    for kind, ts, w, rid, iid in entries:
        sw = serialized.get(w["wave_id"])
        if sw:
            items.append({"id": f"{kind}_{iid}", "type": kind, "ts": ts, "wave": sw, "rippled_by": ripplers.get(rid) if rid else None})
    next_cursor = entries[-1][1] if len(entries) == PAGE else None
    return {"items": items, "next_cursor": next_cursor}


@api.get("/feed")
async def feed(tab: str = Query("open", pattern="^(open|harbor)$"), before: Optional[str] = None, user: dict = Depends(member)):
    if tab == "open":
        return await build_items(user["user_id"], None, [], before)
    following = [f["followee_id"] async for f in db.follows.find({"follower_id": user["user_id"]}, {"_id": 0, "followee_id": 1})]
    ids = following + [user["user_id"]]
    return await build_items(user["user_id"], ids, ids, before)


@api.get("/users/{handle}/waves")
async def user_waves(handle: str, tab: str = Query("waves", pattern="^(waves|echoes)$"), before: Optional[str] = None, user: dict = Depends(member)):
    u = await user_by_handle(handle)
    if tab == "waves":
        return await build_items(user["user_id"], [u["user_id"]], [u["user_id"]], before)
    q: dict = {"author_id": u["user_id"], "is_deleted": False, "parent_id": {"$ne": None}}
    if before:
        q["created_at"] = {"$lt": before}
    docs = await db.waves.find(q, {"_id": 0}).sort("created_at", -1).limit(PAGE).to_list(PAGE)
    waves = await serialize_waves(docs, user["user_id"])
    return {"items": [{"id": f"wave_{w['wave_id']}", "type": "wave", "ts": w["created_at"], "wave": w, "rippled_by": None} for w in waves],
            "next_cursor": docs[-1]["created_at"] if len(docs) == PAGE else None}


# ---------- waves ----------
class WaveIn(BaseModel):
    text: str = Field(default="", max_length=MAX_TEXT + 20)
    image_path: Optional[str] = None
    parent_id: Optional[str] = None


async def live_wave(wave_id: str) -> dict:
    w = await db.waves.find_one({"wave_id": wave_id, "is_deleted": False}, {"_id": 0})
    if not w:
        raise HTTPException(404, "This wave has washed away")
    return w


@api.post("/waves")
async def create_wave(body: WaveIn, request: Request, user: dict = Depends(member)):
    text = body.text.strip()
    if len(text) > MAX_TEXT:
        raise HTTPException(400, f"Waves are limited to {MAX_TEXT} characters")
    if not text and not body.image_path:
        raise HTTPException(400, "A wave needs words or a photo")
    image_path = await owned_file(body.image_path, user["user_id"])
    parent = await live_wave(body.parent_id) if body.parent_id else None
    return await insert_wave(user, text, image_path, parent, app_origin(request))


async def insert_wave(user: dict, text: str, image_path: Optional[str], parent: Optional[dict] = None, origin: Optional[str] = None) -> dict:
    parent_id = parent["wave_id"] if parent else None
    doc = {"wave_id": f"wave_{uuid.uuid4().hex[:12]}", "author_id": user["user_id"], "text": text,
           "image_path": image_path, "parent_id": parent_id, "created_at": now_iso(),
           "shell_count": 0, "ripple_count": 0, "echo_count": 0, "is_deleted": False}
    await db.waves.insert_one(doc.copy())
    if parent:
        await db.waves.update_one({"wave_id": parent_id}, {"$inc": {"echo_count": 1}})
        await notify(parent["author_id"], user["user_id"], "echo", parent_id, doc["wave_id"], origin)
    return (await serialize_waves([doc], user["user_id"]))[0]


@api.get("/waves/{wave_id}")
async def get_thread(wave_id: str, user: dict = Depends(member)):
    w = await live_wave(wave_id)
    ancestors = []
    pid = w.get("parent_id")
    while pid and len(ancestors) < 10:
        p = await db.waves.find_one({"wave_id": pid, "is_deleted": False}, {"_id": 0})
        if not p:
            break
        ancestors.insert(0, p)
        pid = p.get("parent_id")
    replies = await db.waves.find({"parent_id": wave_id, "is_deleted": False}, {"_id": 0}).sort("created_at", 1).limit(200).to_list(200)
    return {
        "wave": (await serialize_waves([w], user["user_id"]))[0],
        "ancestors": await serialize_waves(ancestors, user["user_id"]),
        "replies": await serialize_waves(replies, user["user_id"]),
    }


@api.delete("/waves/{wave_id}")
async def delete_wave(wave_id: str, user: dict = Depends(member)):
    w = await live_wave(wave_id)
    if w["author_id"] != user["user_id"]:
        raise HTTPException(403, "You can only sink your own waves")
    await db.waves.update_one({"wave_id": wave_id}, {"$set": {"is_deleted": True}})
    if w.get("parent_id"):
        await db.waves.update_one({"wave_id": w["parent_id"]}, {"$inc": {"echo_count": -1}})
    return {"ok": True}


async def toggle(collection: str, counter: str, wave_id: str, user_id: str, on: bool) -> dict:
    target = await live_wave(wave_id)
    coll = db[collection]
    if on:
        doc = {"user_id": user_id, "wave_id": wave_id, "created_at": now_iso()}
        if collection == "ripples":
            doc["ripple_id"] = uuid.uuid4().hex[:12]
        try:
            await coll.insert_one(doc)
            await db.waves.update_one({"wave_id": wave_id}, {"$inc": {counter: 1}})
            if collection == "shells":
                await notify(target["author_id"], user_id, "shell", wave_id)
        except DuplicateKeyError:
            pass
    else:
        res = await coll.delete_one({"user_id": user_id, "wave_id": wave_id})
        if res.deleted_count:
            await db.waves.update_one({"wave_id": wave_id}, {"$inc": {counter: -1}})
    w = await db.waves.find_one({"wave_id": wave_id}, {"_id": 0, counter: 1})
    return {"active": on, "count": max(0, w.get(counter, 0))}


@api.post("/waves/{wave_id}/shell")
async def shell(wave_id: str, user: dict = Depends(member)):
    return await toggle("shells", "shell_count", wave_id, user["user_id"], True)


@api.delete("/waves/{wave_id}/shell")
async def unshell(wave_id: str, user: dict = Depends(member)):
    return await toggle("shells", "shell_count", wave_id, user["user_id"], False)


@api.post("/waves/{wave_id}/ripple")
async def ripple(wave_id: str, user: dict = Depends(member)):
    return await toggle("ripples", "ripple_count", wave_id, user["user_id"], True)


@api.delete("/waves/{wave_id}/ripple")
async def unripple(wave_id: str, user: dict = Depends(member)):
    return await toggle("ripples", "ripple_count", wave_id, user["user_id"], False)


# ---------- search ----------
@api.get("/search")
async def search(q: str = Query(..., min_length=1, max_length=80), user: dict = Depends(member)):
    term = q.strip()
    people_rx = re.escape(term.lstrip("@"))
    people = await db.users.find(
        {"handle": {"$type": "string"}, "$or": [{"name": {"$regex": people_rx, "$options": "i"}}, {"handle": {"$regex": people_rx, "$options": "i"}}]},
        {"_id": 0}).limit(20).to_list(20)
    followed = {f["followee_id"] async for f in db.follows.find({"follower_id": user["user_id"], "followee_id": {"$in": [u["user_id"] for u in people]}}, {"_id": 0, "followee_id": 1})}
    wave_rx = re.escape(term) + (r"\b" if term.startswith("#") else "")
    waves = await db.waves.find({"is_deleted": False, "text": {"$regex": wave_rx, "$options": "i"}}, {"_id": 0}).sort("created_at", -1).limit(PAGE).to_list(PAGE)
    return {"people": [{**public_user(u), "is_following": u["user_id"] in followed} for u in people], "waves": await serialize_waves(waves, user["user_id"])}


# ---------- files ----------
@api.post("/upload")
async def upload(file: UploadFile = File(...), user: dict = Depends(get_current_user)):
    data = await file.read()
    if len(data) > MAX_UPLOAD:
        raise HTTPException(413, "Photo is too large (max 8 MB)")
    ext = file.filename.rsplit(".", 1)[-1].lower() if "." in (file.filename or "") else ""
    if ext not in MIME_TYPES:
        raise HTTPException(400, "Only JPG, PNG, GIF or WebP photos")
    path = await store_image(user, data, ext, file.filename)
    return {"storage_path": path, "url": file_url(path)}


async def store_image(user: dict, data: bytes, ext: str, filename: Optional[str]) -> str:
    path = f"{APP_NAME}/uploads/{user['user_id']}/{uuid.uuid4()}.{ext}"
    try:
        result = await run_in_threadpool(put_object, path, data, MIME_TYPES[ext])
    except requests.HTTPError as exc:
        code = exc.response.status_code if exc.response is not None else 0
        logger.error("upload failed: %s", code)
        if code == 402:
            raise HTTPException(402, "Photo storage is out of credits right now")
        raise HTTPException(502, "Could not store the photo, please try again")
    except RuntimeError:
        raise HTTPException(503, "Photo storage is not ready yet")
    record = {"id": str(uuid.uuid4()), "owner_id": user["user_id"], "storage_path": result["path"],
              "original_filename": filename, "content_type": MIME_TYPES[ext], "size": result.get("size", len(data)),
              "is_deleted": False, "created_at": now_iso()}
    await db.files.insert_one(record.copy())
    return record["storage_path"]


CT_EXT = {"image/jpeg": "jpg", "image/png": "png", "image/gif": "gif", "image/webp": "webp"}


async def publish_image_wave(user: dict, text: str, data: bytes, content_type: str) -> dict:
    ext = CT_EXT.get(content_type.split(";")[0].strip().lower())
    if not ext:
        raise HTTPException(400, "This post has no photo Tide can share")
    if len(data) > MAX_UPLOAD:
        raise HTTPException(413, "That photo is too large to share")
    if len(text) > MAX_TEXT:
        text = text[:MAX_TEXT - 1].rstrip() + "…"
    path = await store_image(user, data, ext, f"instagram.{ext}")
    return await insert_wave(user, text, path)


# ---------- notifications ----------
async def notify(recipient_id: str, actor_id: str, kind: str, wave_id: Optional[str] = None, ref_id: Optional[str] = None,
                 origin: Optional[str] = None) -> None:
    if recipient_id == actor_id:
        return
    key = {"user_id": recipient_id, "actor_id": actor_id, "type": kind, "wave_id": wave_id, "ref_id": ref_id}
    with suppress(DuplicateKeyError):
        res = await db.notifications.update_one(key, {"$set": {"created_at": now_iso(), "read": False},
                                                      "$setOnInsert": {"notif_id": f"ntf_{uuid.uuid4().hex[:12]}"}}, upsert=True)
        if res.upserted_id is not None and kind in ("follow", "echo"):
            task = asyncio.create_task(email_alert(recipient_id, actor_id, kind, ref_id, origin))
            ALERT_TASKS.add(task)
            task.add_done_callback(ALERT_TASKS.discard)


ALERT_TASKS: set = set()
ALERT_GAP = timedelta(minutes=10)


def app_origin(request: Request) -> Optional[str]:
    # Ingress overwrites X-Forwarded-Host with the real routed host (client values are replaced), so links stay on Tide.
    origin = request.headers.get("origin") or ""
    host = (request.headers.get("x-forwarded-host") or "").split(",")[0].strip()
    return origin if origin.startswith("https://") and host and urlparse(origin).netloc == host else None


async def email_alert(recipient_id: str, actor_id: str, kind: str, reply_id: Optional[str], origin: Optional[str]) -> None:
    claimed = None
    try:
        r = await db.users.find_one({"user_id": recipient_id}, {"_id": 0})
        actor = await db.users.find_one({"user_id": actor_id}, {"_id": 0})
        if not r or not actor or not r.get("email") or r.get("is_sample") or r.get("email_alerts") is False:
            return
        cutoff = (datetime.now(timezone.utc) - ALERT_GAP).isoformat()
        claimed = await db.users.update_one(
            {"user_id": recipient_id, "$or": [{"last_alert_at": {"$exists": False}}, {"last_alert_at": {"$lt": cutoff}}]},
            {"$set": {"last_alert_at": now_iso()}})
        if not claimed.modified_count:
            return
        name, handle = escape(actor.get("name") or "A sailor"), escape(actor.get("handle") or "")
        if kind == "follow":
            subject = f"{actor.get('name') or 'A sailor'} followed you on Tide"
            line = f"<strong>{name}</strong> (@{handle}) started following you."
            path = f"/u/{handle}"
            extra = ""
        else:
            reply = await db.waves.find_one({"wave_id": reply_id}, {"_id": 0, "text": 1}) if reply_id else None
            subject = f"{actor.get('name') or 'A sailor'} echoed your wave on Tide"
            line = f"<strong>{name}</strong> (@{handle}) echoed your wave:"
            path = f"/wave/{escape(reply_id or '')}"
            extra = (f'<p style="margin:12px 0;padding:12px 14px;border-left:3px solid #38BDF8;background:#F0F9FF;color:#0B1724">'
                     f'{escape((reply or {}).get("text", ""))[:280]}</p>')
        button = (f'<p style="margin:20px 0"><a href="{origin}{path}" style="background:#FF6B6B;color:#ffffff;text-decoration:none;'
                  f'padding:10px 18px;border-radius:999px;font-weight:bold">Open Tide</a></p>') if origin else ""
        html = (f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:24px;font-family:Arial,sans-serif;color:#0B1724">'
                f'<p style="font-size:20px;font-weight:bold;margin:0 0 16px">tide</p>'
                f'<p>Hi {escape(r.get("name") or "there")},</p><p>{line}</p>{extra}{button}'
                f'<p style="font-size:12px;color:#577390;margin-top:24px">Sent by Tide. You get at most one alert every 10 minutes. '
                f'You can turn email alerts off on your Notifications page in Tide.</p></td></tr></table>')
        await send_email(to=[r["email"]], subject=subject, html=html, idempotency_key=f"alert-{recipient_id}-{kind}-{actor_id}-{reply_id}")
    except Exception as exc:  # alerts must never break the action that triggered them
        logger.warning("email alert skipped: %s", exc)
        if claimed is not None and claimed.modified_count:
            await db.users.update_one({"user_id": recipient_id}, {"$unset": {"last_alert_at": ""}})


@api.get("/notifications")
async def list_notifications(user: dict = Depends(member)):
    docs = await db.notifications.find({"user_id": user["user_id"]}, {"_id": 0}).sort("created_at", -1).limit(60).to_list(60)
    actors = {u["user_id"]: public_user(u) async for u in db.users.find({"user_id": {"$in": list({d["actor_id"] for d in docs})}}, {"_id": 0})}
    wave_ids = list({d.get("ref_id") or d.get("wave_id") for d in docs if d.get("wave_id")})
    waves = {w["wave_id"]: w async for w in db.waves.find({"wave_id": {"$in": wave_ids}, "is_deleted": False}, {"_id": 0, "wave_id": 1, "text": 1, "image_path": 1, "image_url": 1})}
    items = []
    for d in docs:
        actor = actors.get(d["actor_id"])
        target = d.get("ref_id") or d.get("wave_id")
        if not actor or (target and target not in waves):
            continue
        w = waves.get(target or "")
        items.append({"id": d["notif_id"], "type": d["type"], "created_at": d["created_at"], "read": d.get("read", False),
                      "actor": actor, "wave_id": target, "snippet": (w.get("text") or ("Photo" if w.get("image_path") or w.get("image_url") else "")) if w else ""})
    return items


@api.get("/notifications/unread_count")
async def unread_count(user: dict = Depends(member)):
    return {"count": await db.notifications.count_documents({"user_id": user["user_id"], "read": False})}


@api.post("/notifications/read")
async def mark_read(user: dict = Depends(member)):
    await db.notifications.update_many({"user_id": user["user_id"], "read": False}, {"$set": {"read": True}})
    return {"ok": True}


# ---------- trending ----------
TAG_RE = re.compile(r"#([A-Za-z0-9_]{1,40})")


@api.get("/trending")
async def trending(user: dict = Depends(member)):
    return await top_tags(timedelta(days=1), 6)


async def top_tags(window: timedelta, n: int) -> list[dict]:
    since = (datetime.now(timezone.utc) - window).isoformat()
    counts: Counter = Counter()
    async for w in db.waves.find({"is_deleted": False, "created_at": {"$gte": since}, "text": {"$regex": "#"}}, {"_id": 0, "text": 1}).limit(3000):
        counts.update({t.lower() for t in TAG_RE.findall(w["text"])})
    return [{"tag": f"#{t}", "count": c} for t, c in counts.most_common(n)]


# ---------- treasure chest (saved waves) ----------
@api.post("/waves/{wave_id}/bookmark")
async def save_wave(wave_id: str, user: dict = Depends(member)):
    await live_wave(wave_id)
    with suppress(DuplicateKeyError):
        await db.bookmarks.insert_one({"user_id": user["user_id"], "wave_id": wave_id, "created_at": now_iso()})
    return {"saved": True}


@api.delete("/waves/{wave_id}/bookmark")
async def unsave_wave(wave_id: str, user: dict = Depends(member)):
    await db.bookmarks.delete_one({"user_id": user["user_id"], "wave_id": wave_id})
    return {"saved": False}


@api.get("/bookmarks")
async def list_bookmarks(before: Optional[str] = None, user: dict = Depends(member)):
    return await collected_page("bookmarks", user, before)


@api.get("/me/collected")
async def list_collected(kind: str = Query(pattern="^(shells|ripples)$"), before: Optional[str] = None, user: dict = Depends(member)):
    return await collected_page(kind, user, before)


async def collected_page(collection: str, user: dict, before: Optional[str]) -> dict:
    q: dict = {"user_id": user["user_id"]}
    if before:
        q["created_at"] = {"$lt": before}
    marks = await db[collection].find(q, {"_id": 0}).sort("created_at", -1).limit(PAGE).to_list(PAGE)
    docs = await db.waves.find({"wave_id": {"$in": [m["wave_id"] for m in marks]}, "is_deleted": False}, {"_id": 0}).to_list(PAGE)
    waves = {w["wave_id"]: w for w in await serialize_waves(docs, user["user_id"])}
    items = [{"id": f"{collection}_{m['wave_id']}", "type": "wave", "ts": m["created_at"], "wave": waves[m["wave_id"]], "rippled_by": None}
             for m in marks if m["wave_id"] in waves]
    return {"items": items, "next_cursor": marks[-1]["created_at"] if len(marks) == PAGE else None}


# ---------- weekly digest (platform cron, Sundays) ----------
DIGEST_GAP_SECONDS = 65  # managed email allows ~10 sends per 10 minutes per app


@api.post("/cron/weekly-digest")
async def cron_weekly_digest(request: Request):
    # Cron endpoints must ack 2xx immediately; enqueue/background the actual work.
    secret = os.environ.get("WEBHOOK_CRON_SECRET") or ""
    auth = request.headers.get("authorization", "")
    if not secret or not auth.startswith("Bearer ") or not hmac.compare_digest(auth[7:].encode(), secret.encode()):
        return JSONResponse({"detail": "Unauthorized"}, status_code=401)
    if SIGN_IN_CLOSED:
        return {"status": "skipped", "reason": "sign-in is closed"}
    try:
        envelope = await request.json()
    except ValueError:
        return JSONResponse({"detail": "Invalid body"}, status_code=400)
    run_id = request.headers.get("x-webhook-id") or (envelope or {}).get("run_id")
    if not run_id:
        return JSONResponse({"detail": "Missing run id"}, status_code=400)
    try:
        await db.cron_runs.insert_one({"run_id": run_id, "job": "weekly-digest", "created_at": now_iso()})
    except DuplicateKeyError:
        return {"status": "duplicate"}
    host = (request.headers.get("x-forwarded-host") or request.headers.get("host") or "").split(",")[0].strip()
    task = asyncio.create_task(send_weekly_digests(f"https://{host}" if host else None))
    ALERT_TASKS.add(task)
    task.add_done_callback(ALERT_TASKS.discard)
    return {"status": "accepted"}


def digest_html(u: dict, top: list[dict], followers: list[dict], tags: list[dict], origin: Optional[str]) -> str:
    def link(path: str, label: str) -> str:
        return f'<a href="{origin}{path}" style="color:#0EA5E9;text-decoration:none">{label}</a>' if origin else label

    rows = "".join(
        f'<tr><td style="padding:10px 12px;border-bottom:1px solid #E0F2FE">{link("/wave/" + escape(w["wave_id"]), escape(w.get("text") or "Photo wave")[:140])}'
        f'<div style="font-size:12px;color:#577390;margin-top:4px">{w.get("shell_count", 0)} shells · {w.get("ripple_count", 0)} ripples · {w.get("echo_count", 0)} echoes</div></td></tr>'
        for w in top)
    waves_block = (f'<p style="font-weight:bold;margin:20px 0 6px">Your top waves</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0">{rows}</table>'
                   if top else "")
    names = ", ".join(link("/u/" + escape(f.get("handle") or ""), escape(f.get("name") or "")) for f in followers[:3])
    more = f" and {len(followers) - 3} more" if len(followers) > 3 else ""
    follow_block = (f'<p style="font-weight:bold;margin:20px 0 6px">New followers: {len(followers)}</p><p style="margin:0">{names}{more}</p>'
                    if followers else "")
    tag_block = ('<p style="font-weight:bold;margin:20px 0 6px">Trending currents this week</p><p style="margin:0">'
                 + " &nbsp; ".join(link("/search?q=" + quote(t["tag"]), escape(t["tag"])) for t in tags) + "</p>") if tags else ""
    return (f'<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:24px;font-family:Arial,sans-serif;color:#0B1724">'
            f'<p style="font-size:20px;font-weight:bold;margin:0 0 16px">tide</p><p>Hi {escape(u.get("name") or "there")}, here is your week at sea.</p>'
            f'{waves_block}{follow_block}{tag_block}'
            f'<p style="font-size:12px;color:#577390;margin-top:28px">Sent by Tide every Sunday. You can turn the weekly digest off on your Notifications page in Tide.</p>'
            f'</td></tr></table>')


async def send_weekly_digests(origin: Optional[str]) -> None:
    week = datetime.now(timezone.utc).strftime("%G-W%V")
    since = (datetime.now(timezone.utc) - timedelta(days=7)).isoformat()
    tags = await top_tags(timedelta(days=7), 5)
    users = await db.users.find({"handle": {"$type": "string"}, "email": {"$type": "string"}, "is_sample": {"$ne": True},
                                 "weekly_digest": {"$ne": False}, "digest_week": {"$ne": week}}, {"_id": 0}).to_list(5000)
    for u in users:
        try:
            uid = u["user_id"]
            mine = await db.waves.find({"author_id": uid, "is_deleted": False, "created_at": {"$gte": since}}, {"_id": 0}).to_list(500)
            top = sorted(mine, key=lambda w: w.get("shell_count", 0) + w.get("ripple_count", 0) + w.get("echo_count", 0), reverse=True)[:3]
            fids = [f["follower_id"] async for f in db.follows.find({"followee_id": uid, "created_at": {"$gte": since}}, {"_id": 0, "follower_id": 1})]
            followers = await db.users.find({"user_id": {"$in": fids}}, {"_id": 0, "name": 1, "handle": 1}).to_list(50)
            if not top and not followers:
                continue
            claimed = await db.users.update_one({"user_id": uid, "digest_week": {"$ne": week}}, {"$set": {"digest_week": week}})
            if not claimed.modified_count:
                continue
            try:
                await send_email(to=[u["email"]], subject="Your week on Tide", html=digest_html(u, top, followers, tags, origin),
                                 idempotency_key=f"digest-{uid}-{week}")
            except Exception:
                await db.users.update_one({"user_id": uid, "digest_week": week}, {"$unset": {"digest_week": ""}})
                raise
            await asyncio.sleep(DIGEST_GAP_SECONDS)
        except Exception as exc:  # one failed digest must not stop the rest
            logger.warning("weekly digest skipped for a user: %s", exc)


@api.get("/files/{path:path}")
async def download(path: str, request: Request):
    record = await db.files.find_one({"storage_path": path, "is_deleted": False}, {"_id": 0})
    if not record:
        raise HTTPException(404, "File not found")
    shared = await db.coastal_photos.find_one({"storage_path": path, "is_deleted": False}, {"_id": 0, "photo_id": 1})
    if not shared:
        await get_current_user(request)
    try:
        data, content_type = await run_in_threadpool(get_object, path)
    except requests.HTTPError:
        raise HTTPException(502, "Could not load the photo")
    return Response(content=data, media_type=record.get("content_type", content_type),
                    headers={"Cache-Control": f"{'public' if shared else 'private'}, max-age=86400"})


# ---------- coastal backgrounds (Wikimedia Commons, credited) ----------
BACKGROUNDS = json.loads((ROOT_DIR / "coastal_images.json").read_text())
BG_CREDITS = {b["url"]: {"artist": b["artist"], "license": b["license"], "page": b["page"]} for b in BACKGROUNDS}


BG_BY_URL = {b["url"]: b for b in BACKGROUNDS}
LOCATED = [b for b in BACKGROUNDS if b.get("lat") is not None]
SCENE_KEYS = ("url", "title", "artist", "license", "page", "lat", "lon", "region")


@api.get("/backgrounds")
async def backgrounds():
    return BACKGROUNDS


TIDE_CACHE: dict = {}
INFLIGHT: dict = {}


async def once(key, factory):
    if key not in INFLIGHT:
        INFLIGHT[key] = asyncio.ensure_future(factory())
        INFLIGHT[key].add_done_callback(lambda _: INFLIGHT.pop(key, None))
    return await asyncio.shield(INFLIGHT[key])


async def week_tides_cached(lat: float, lon: float, today: str) -> dict:
    cid = f"{lat:.2f},{lon:.2f}"
    doc = await db.tide_cache.find_one({"cid": cid}, {"_id": 0})
    if doc and doc["date"] == today:
        return doc["week"]
    try:
        week = await fetch_week_tides(lat, lon)
    except HTTPException:
        if not doc:
            raise
        week = {**doc["week"], "days": [d for d in doc["week"]["days"] if d["date"] >= today], "saved_at": doc.get("saved") or f"{doc['date']}T00:00:00+00:00"}
        if not week["days"]:
            raise
        return week
    await db.tide_cache.update_one({"cid": cid}, {"$set": {"cid": cid, "date": today, "week": week, "saved": now_iso()}}, upsert=True)
    return week


def tide_events(times: list[str], levels: list) -> list[dict]:
    out = []
    for i in range(1, len(levels) - 1):
        a, b, c = levels[i - 1], levels[i], levels[i + 1]
        if None in (a, b, c) or not ((b > a and b >= c) or (b < a and b <= c)):
            continue
        denom = a - 2 * b + c
        shift = 0.5 * (a - c) / denom if denom else 0.0
        t = datetime.fromisoformat(times[i]) + timedelta(hours=max(-0.5, min(0.5, shift)))
        out.append({"type": "high" if b > a else "low", "time": t.strftime("%H:%M"), "date": t.strftime("%Y-%m-%d"), "height": round(b, 2)})
    return out


async def sea_conditions(client: httpx.AsyncClient, lat: float, lon: float) -> Optional[dict]:
    try:
        r = await client.get("https://marine-api.open-meteo.com/v1/marine", params={
            "latitude": lat, "longitude": lon, "current": "sea_surface_temperature,wave_height,wave_period", "timezone": "auto"})
        r.raise_for_status()
        c = r.json().get("current") or {}
    except (httpx.HTTPError, ValueError):
        old = await db.cond_cache.find_one({"cid": f"{lat:.2f},{lon:.2f}"}, {"_id": 0})
        return {**old["c"], "saved_at": old["at"]} if old and old["at"] > (datetime.now(timezone.utc) - timedelta(days=2)).isoformat() else None
    out = {"water_temp": c.get("sea_surface_temperature"), "wave_height": c.get("wave_height"), "wave_period": c.get("wave_period")}
    if not any(v is not None for v in out.values()):
        return None
    await db.cond_cache.update_one({"cid": f"{lat:.2f},{lon:.2f}"}, {"$set": {"cid": f"{lat:.2f},{lon:.2f}", "c": out, "at": now_iso()}}, upsert=True)
    return out


@api.get("/tides")
async def tides(lat: float = Query(ge=-90, le=90), lon: float = Query(ge=-180, le=180), day: int = Query(default=0, ge=0, le=6)):
    key = (round(lat, 2), round(lon, 2), datetime.now(timezone.utc).strftime("%Y-%m-%d"))
    if key not in TIDE_CACHE:
        week = await once(("tides", *key), lambda: week_tides_cached(key[0], key[1], key[2]))
        if len(TIDE_CACHE) > 2000:
            TIDE_CACHE.clear()
        if "saved_at" not in week:
            TIDE_CACHE[key] = week
    else:
        week = TIDE_CACHE[key]
    days = week["days"]
    picked = days[day] if day < len(days) else {"date": None, "levels": [], "events": [], "sunrise": None, "sunset": None}
    return {"timezone": week["timezone"], "utc_offset_seconds": week["utc_offset_seconds"], "dates": [d["date"] for d in days], **picked,
            **({"saved_at": week["saved_at"]} if week.get("saved_at") else {})}


def solar_times(lat: float, lon: float, iso: str, offset_s: int) -> tuple:
    n = datetime.fromisoformat(iso).timetuple().tm_yday
    g = 2 * math.pi / 365 * (n - 1)
    eqt = 229.18 * (0.000075 + 0.001868 * math.cos(g) - 0.032077 * math.sin(g) - 0.014615 * math.cos(2 * g) - 0.040849 * math.sin(2 * g))
    decl = 0.006918 - 0.399912 * math.cos(g) + 0.070257 * math.sin(g) - 0.006758 * math.cos(2 * g) + 0.000907 * math.sin(2 * g)
    x = (math.cos(math.radians(90.833)) / (math.cos(math.radians(lat)) * math.cos(decl))) - math.tan(math.radians(lat)) * math.tan(decl)
    if abs(x) > 1:
        return None, None
    ha = math.degrees(math.acos(x))
    fmt = lambda m: f"{int(m // 60) % 24:02d}:{int(m % 60):02d}"
    noon = 720 - 4 * lon - eqt + offset_s / 60
    return fmt(noon - 4 * ha), fmt(noon + 4 * ha)


async def fetch_week_tides(lat: float, lon: float) -> dict:
    try:
        async with httpx.AsyncClient(timeout=8) as client:
            r, sun = await asyncio.gather(
                client.get("https://marine-api.open-meteo.com/v1/marine", params={
                    "latitude": lat, "longitude": lon, "hourly": "sea_level_height_msl", "timezone": "auto", "forecast_days": 7}),
                client.get("https://api.open-meteo.com/v1/forecast", params={
                    "latitude": lat, "longitude": lon, "daily": "sunrise,sunset", "timezone": "auto", "forecast_days": 7}),
                return_exceptions=True)
        if isinstance(r, Exception):
            raise r
        r.raise_for_status()
        d = r.json()
    except (httpx.HTTPError, ValueError):
        raise HTTPException(503, "Tide times are out of reach right now")
    try:
        daily = sun.json()["daily"]
        suns = {t: (rise[11:16], set_[11:16]) for t, rise, set_ in zip(daily["time"], daily["sunrise"], daily["sunset"])}
    except (AttributeError, KeyError, TypeError, ValueError):
        suns = {}
    hourly = d.get("hourly") or {}
    times, levels = hourly.get("time") or [], hourly.get("sea_level_height_msl") or []
    events = tide_events(times, levels)
    by_date: dict = {}
    for t, h in zip(times, levels):
        if h is not None:
            by_date.setdefault(t[:10], {"date": t[:10], "levels": [], "events": []})["levels"].append({"time": t[11:16], "height": round(h, 2)})
    for e in events:
        if e["date"] in by_date:
            by_date[e["date"]]["events"].append({k: e[k] for k in ("type", "time", "height")})
    days = []
    for date, item in by_date.items():
        rise, set_ = suns.get(date) or solar_times(lat, lon, date, d.get("utc_offset_seconds") or 0)
        days.append({**item, "sunrise": rise, "sunset": set_})
    if not any(h is not None for h in levels):
        sea = await nearest_sea(lat, lon)
        if sea and sea != (lat, lon):
            return await fetch_week_tides(*sea)
    return {"timezone": d.get("timezone_abbreviation") or d.get("timezone") or "", "utc_offset_seconds": d.get("utc_offset_seconds") or 0, "days": days}


def sea_ring(lat: float, lon: float) -> list:
    k = 1 / max(math.cos(math.radians(lat)), 0.2)
    return [(round(lat + a * d, 3), round(lon + b * d * k, 3)) for d in (0.15, 0.3, 0.5)
            for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1))]


async def marine_has_levels(pts: list) -> Optional[list]:
    async with httpx.AsyncClient(timeout=30) as client:
        r = await client.get("https://marine-api.open-meteo.com/v1/marine", params={
            "latitude": ",".join(str(p[0]) for p in pts), "longitude": ",".join(str(p[1]) for p in pts),
            "hourly": "sea_level_height_msl", "forecast_days": 1})
    if r.status_code != 200:
        return None
    res = r.json()
    res = res if isinstance(res, list) else [res]
    return [any(h is not None for h in (o.get("hourly") or {}).get("sea_level_height_msl") or []) for o in res]


async def nearest_sea(lat: float, lon: float):
    """(lat, lon) of the nearest point with tide data, None if no sea nearby, False if unknown."""
    pts = [(lat, lon), *sea_ring(lat, lon)]
    try:
        ok = await marine_has_levels(pts)
    except (httpx.HTTPError, ValueError):
        return False
    if ok is None:
        return False
    return next((p for p, good in zip(pts, ok) if good), None)


async def hide_docs(docs: list, reason: str) -> int:
    if not docs:
        return 0
    for d in docs:
        d.update(hidden_reason=reason, hidden_at=now_iso())
    try:
        await db.beaches_hidden.insert_many(docs, ordered=False)
    except Exception as exc:
        logger.info("hidden insert partial: %s", str(exc)[:120])
    ids = [d["_id"] for d in docs]
    kept = [x["_id"] for x in await db.beaches_hidden.find({"_id": {"$in": ids}}, {"_id": 1}).to_list(len(ids))]
    await db.beaches.delete_many({"_id": {"$in": kept}})
    BEACH_COUNT.clear()
    return len(kept)


async def hide_beaches_at(lat: float, lon: float, r: float) -> None:
    docs = await db.beaches.find({"lat": {"$gte": lat - r, "$lte": lat + r}, "lon": {"$gte": lon - r, "$lte": lon + r}}).to_list(200)
    if await hide_docs(docs, "no tide"):
        logger.info("hid %d beaches with no tide near %.3f,%.3f", len(docs), lat, lon)


async def tide_check_sweep() -> None:
    await asyncio.sleep(600)
    while True:
        try:
            docs = await db.beaches.find({"tide_ok": {"$exists": False}}, {"_id": 1, "lat": 1, "lon": 1}).sort([("unnamed", 1), ("views", -1)]).limit(400).to_list(400)
            cells: dict = {}
            for d in docs:
                cells.setdefault((round(d["lat"], 2), round(d["lon"], 2)), []).append(d["_id"])
            pts = list(cells)[:50]
            if not pts:
                await asyncio.sleep(6 * 3600)
                continue
            ok = await marine_has_levels(pts)
            if ok is None:
                await asyncio.sleep(1800)
                continue
            ok_ids, bad_ids = [], []
            for p, good in zip(pts, ok):
                if not good:
                    await asyncio.sleep(20)
                    sea = await nearest_sea(*p)
                    if sea is False:
                        continue
                    good = sea is not None
                (ok_ids if good else bad_ids).extend(cells[p])
            if ok_ids:
                await db.beaches.update_many({"_id": {"$in": ok_ids}}, {"$set": {"tide_ok": True}})
            if bad_ids:
                await db.beaches.update_many({"_id": {"$in": bad_ids}}, {"$set": {"tide_ok": False, "inland": True}})
        except (httpx.HTTPError, ValueError) as exc:
            logger.info("tide sweep error: %s", exc)
        await asyncio.sleep(900)


SWIM_CACHE: dict = {}


def swim_rating(h: float) -> str:
    return "calm" if h < 0.5 else "choppy" if h < 1.25 else "rough"


@api.get("/swim-time")
async def best_swim_time(lat: float = Query(ge=-90, le=90), lon: float = Query(ge=-180, le=180)):
    key = (round(lat, 2), round(lon, 2), datetime.now(timezone.utc).strftime("%Y-%m-%dT%H"))
    if key in SWIM_CACHE:
        return SWIM_CACHE[key]
    try:
        async with httpx.AsyncClient(timeout=8) as client:
            r = await client.get("https://marine-api.open-meteo.com/v1/marine", params={
                "latitude": key[0], "longitude": key[1], "hourly": "wave_height", "timezone": "auto", "forecast_days": 2})
        r.raise_for_status()
        d = r.json()
    except (httpx.HTTPError, ValueError):
        raise HTTPException(503, "Swim times are out of reach right now")
    hourly = d.get("hourly") or {}
    waves = dict(zip(hourly.get("time") or [], hourly.get("wave_height") or []))
    local_now = (datetime.now(timezone.utc) + timedelta(seconds=d.get("utc_offset_seconds") or 0)).strftime("%Y-%m-%dT%H:00")
    best = None
    for day in (0, 1):
        t = await tides(key[0], key[1], day)
        if not t.get("date") or not t.get("sunrise") or not t.get("sunset"):
            continue
        levels = {f"{t['date']}T{lv['time']}": lv["height"] for lv in t["levels"]}
        lo, hi = (min(levels.values()), max(levels.values())) if levels else (0, 1)
        for stamp, h in waves.items():
            if h is None or not stamp.startswith(t["date"]) or stamp < local_now:
                continue
            hh = stamp[11:16]
            if not (t["sunrise"] <= hh <= t["sunset"][:2] + ":00"):
                continue
            tide = (levels.get(stamp, lo) - lo) / ((hi - lo) or 1)
            score = h + 0.25 * (1 - tide)
            if not best or score < best["score"]:
                best = {"score": score, "day": "today" if day == 0 else "tomorrow", "time": hh, "wave_height": round(h, 2),
                        "tide": "high" if tide > 0.66 else "mid" if tide > 0.33 else "low", "rating": swim_rating(h)}
        if best:
            break
    result = {"best": {k: v for k, v in best.items() if k != "score"} if best else None}
    if len(SWIM_CACHE) > 2000:
        SWIM_CACHE.clear()
    SWIM_CACHE[key] = result
    return result


BEACH_CACHE: dict = {}


def km_between(a: tuple, b: tuple) -> float:
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))


@api.get("/nearest-beach")
async def nearest_beach(lat: float = Query(ge=-90, le=90), lon: float = Query(ge=-180, le=180)):
    here = (round(lat, 2), round(lon, 2))
    key = (*here, datetime.now(timezone.utc).strftime("%Y-%m-%dT%H"))
    if key in BEACH_CACHE:
        return BEACH_CACHE[key]
    best = None
    for row in await find_beaches("beach", near=here):
        if row["name"].strip().lower() in ("beach", "strand", "plage", "playa", "spiaggia") or re.search(NUDE_NAME, row["name"]):
            continue
        d = km_between(here, (row["lat"], row["lon"]))
        if not best or d < best["km"]:
            best = {**row, "km": round(d, 1)}
    if best:
        best = ((await remember_beaches([best])) or [None])[0]
    if best:
        async with httpx.AsyncClient(timeout=8) as client:
            best["conditions"] = await sea_conditions(client, round(best["lat"], 3), round(best["lon"], 3))
    result = {"beach": best}
    if len(BEACH_CACHE) > 2000:
        BEACH_CACHE.clear()
    BEACH_CACHE[key] = result
    return result


OSM_HEADERS = {"User-Agent": "tide.cool/1.0 (https://tide.cool)"}
NOMINATIM_LOCK = asyncio.Lock()
NOMINATIM_LAST = [0.0]


def osm_area(*parts) -> str:
    return ", ".join(x for x in dict.fromkeys(parts) if x)


async def photon_beaches(q: str, bias: Optional[tuple]) -> list[dict]:
    params: dict = {"q": q, "osm_tag": "natural:beach", "limit": 20, "lang": "en"}
    if bias:
        params.update(lat=bias[0], lon=bias[1])
    async with httpx.AsyncClient(timeout=6, headers=OSM_HEADERS) as client:
        r = await client.get("https://photon.komoot.io/api/", params=params)
    r.raise_for_status()
    out = []
    for f in r.json().get("features") or []:
        p, c = f.get("properties") or {}, (f.get("geometry") or {}).get("coordinates")
        if p.get("name") and c:
            out.append({"name": p["name"], "area": osm_area(p.get("city") or p.get("district"), p.get("county") or p.get("state"), p.get("country")), "lat": c[1], "lon": c[0]})
    return out


async def nominatim_beaches(q: str, near: Optional[tuple] = None, span: tuple = (0.3, 0.4), limit: int = 20, types: tuple = ("beach",)) -> list[dict]:
    params: dict = {"q": q, "format": "jsonv2", "limit": limit, "addressdetails": 1, "accept-language": "en"}
    if near:
        params.update(viewbox=f"{near[1] - span[1]},{near[0] + span[0]},{near[1] + span[1]},{near[0] - span[0]}", bounded=1)
    async with NOMINATIM_LOCK:
        wait = 1.05 - (time.monotonic() - NOMINATIM_LAST[0])
        if wait > 0:
            await asyncio.sleep(wait)
        try:
            async with httpx.AsyncClient(timeout=8, headers=OSM_HEADERS) as client:
                r = await client.get("https://nominatim.openstreetmap.org/search", params=params)
        finally:
            NOMINATIM_LAST[0] = time.monotonic()
    r.raise_for_status()
    out = []
    for p in r.json():
        if p.get("type") not in types or not p.get("name"):
            continue
        a = p.get("address") or {}
        out.append({"name": p["name"], "area": osm_area(a.get("town") or a.get("city") or a.get("village"), a.get("county") or a.get("state"), a.get("country")),
                    "lat": float(p["lat"]), "lon": float(p["lon"])})
    return out


async def find_beaches(q: str, bias: Optional[tuple] = None, near: Optional[tuple] = None) -> list[dict]:
    try:
        return await photon_beaches(q, bias or near)
    except (httpx.HTTPError, ValueError):
        pass
    try:
        rows = await nominatim_beaches(q if "beach" in q.lower() or near else f"{q} beach", near)
        if not rows and not near:
            rows = await nominatim_beaches(q)
        return rows
    except (httpx.HTTPError, ValueError):
        raise HTTPException(503, "Beach search is out of reach right now")


BEACH_SEARCH_CACHE: dict = {}


def slugify(text: str) -> str:
    plain = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", plain.lower()).strip("-")[:70] or "beach"


from un_countries import clean_area, country_status, without_beaches, ALIASES, TAILS

OLD_COUNTRY_SLUGS = {slugify(k) for k in ALIASES} | {slugify(k.split(",")[-1]) for k, _ in TAILS} | {"abkhazia"}


def country_alias(slug: str) -> str:
    for k, v in ALIASES.items():
        if slugify(k) == slug:
            return slugify(v)
    for k, v in TAILS:
        if slugify(k.split(",")[-1]) == slug:
            return slugify(v)
    return slug


async def page_slugs(slug: str) -> list:
    return [slug] + [d["slug"] async for d in db.beaches.find({"duplicate_of": slug}, {"_id": 0, "slug": 1}).limit(50)]


async def fill_town_slugs() -> None:
    await db.beaches.create_index("town_slug")
    while True:
        docs = await db.beaches.find({"town_slug": {"$exists": False}}, {"_id": 1, "area": 1}).limit(2000).to_list(2000)
        if not docs:
            return
        await db.beaches.bulk_write([UpdateOne({"_id": d["_id"]}, {"$set": {"town_slug": place_slugs(d.get("area") or "")["town_slug"]}}) for d in docs])
        await asyncio.sleep(0.2)


TOWN_Q = re.compile(r"(?i)^(.+?)\s+(?:tides?|tide times?|tide charts?|tide tables?|high tide|low tide)(?:\s+(?:today|tomorrow|this week|now))?$")


async def top_towns() -> list:
    saved = await db.cache.find_one({"_id": "top-towns"})
    if saved and (saved.get("at", 0) > time.time() - 7 * 86400 or not os.environ.get("GSC_CONNECTION_ID") or saved.get("tried", 0) > time.time() - 86400):
        return saved["items"]
    items = (saved or {}).get("items", [])
    try:
        import gsc
        end = datetime.now(timezone.utc).date()
        rows = await gsc.analytics(str(end - timedelta(days=90)), str(end), ["query"], 5000)
        score: dict = {}
        for r in rows:
            m = TOWN_Q.match(r["keys"][0].strip())
            if m and "near me" not in m.group(1).lower():
                t = slugify(m.group(1))
                score[t] = score.get(t, 0) + r["impressions"] + 10 * r["clicks"]
        found = []
        for t, n in sorted(score.items(), key=lambda x: -x[1]):
            d = await db.beaches.find_one({"town_slug": t, "naturist": {"$ne": True}, "inland": {"$ne": True}}, {"_id": 0, "area": 1})
            if d:
                found.append({"slug": t, "name": d["area"].split(",")[0].strip(), "country": d["area"].split(",")[-1].strip(), "searches": n})
            if len(found) >= 60:
                break
        if found:
            items = found
        await db.cache.update_one({"_id": "top-towns"}, {"$set": {"items": items, **({"at": time.time()} if found else {}), "tried": time.time()}}, upsert=True)
    except Exception as exc:
        logger.info("top towns failed: %s", exc)
    return items


@api.get("/top-towns")
async def top_towns_api():
    return {"items": await top_towns()}


@api.get("/towns/{town}")
async def town_page(town: str):
    docs = await db.beaches.find({"town_slug": town, "naturist": {"$ne": True}, "duplicate_of": {"$exists": False}},
                                 {"_id": 0, "slug": 1, "name": 1, "area": 1, "lat": 1, "lon": 1, "inland": 1, "unnamed": 1, "photo_count": 1}).limit(400).to_list(400)
    if not docs:
        raise HTTPException(404, "We couldn't find that town")
    docs.sort(key=lambda d: (bool(d.get("inland")), bool(d.get("unnamed")), -(d.get("photo_count") or 0), d["name"]))
    main = docs[0]
    parts = [x.strip() for x in main["area"].split(",")]
    out = {"slug": town, "name": parts[0], "region": parts[-2] if len(parts) > 2 else "", "country": parts[-1], "inland": bool(main.get("inland")),
           "main": {k: main.get(k) for k in ("slug", "name", "lat", "lon")}, "beaches": [{k: d.get(k) for k in ("slug", "name", "lat", "lon", "inland", "unnamed")} for d in docs[:60]],
           "count": len(docs)}
    if not main.get("inland"):
        try:
            t = await tides(lat=main["lat"], lon=main["lon"], day=0)
            out["tides"] = {"events": t.get("events", []), "sunrise": t.get("sunrise"), "sunset": t.get("sunset"), "timezone": t.get("timezone"), "date": t.get("date")}
        except Exception as exc:
            logger.info("town tides %s: %s", town, exc)
    try:
        async with httpx.AsyncClient(timeout=8) as client:
            c = await cached_conditions(client, main["lat"], main["lon"])
        out["water_temp"] = (c or {}).get("water_temp")
        out["wave_height"] = (c or {}).get("wave_height")
    except Exception:
        pass
    return out


async def mark_duplicate_beaches() -> None:
    day = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    if (await db.cache.find_one({"_id": "dupes-marked"}) or {}).get("day") == day:
        return
    await db.cache.update_one({"_id": "dupes-marked"}, {"$set": {"day": day}}, upsert=True)
    groups = db.beaches.aggregate([{"$match": {"naturist": {"$ne": True}}},
                                   {"$group": {"_id": {"n": "$name", "la": {"$round": ["$lat", 2]}, "lo": {"$round": ["$lon", 2]}}, "c": {"$sum": 1},
                                               "b": {"$push": {"slug": "$slug", "lat": "$lat", "lon": "$lon", "p": {"$ifNull": ["$photo_count", 0]}, "t": "$created_at"}}}},
                                   {"$match": {"c": {"$gt": 1}}}], allowDiskUse=True)
    n = 0
    async for g in groups:
        keep: list = []
        for x in sorted(g["b"], key=lambda x: (-x["p"], x.get("t") or "", x["slug"])):
            main = next((k for k in keep if km_between((k["lat"], k["lon"]), (x["lat"], x["lon"])) <= 0.25), None)
            if main:
                await db.beaches.update_one({"slug": x["slug"]}, {"$set": {"duplicate_of": main["slug"]}})
                n += 1
            else:
                keep.append(x)
    logger.info("duplicate beaches marked: %d", n)


async def fix_country_names() -> None:
    n = 0
    async for d in db.beaches.find({"country_slug": {"$in": list(OLD_COUNTRY_SLUGS)}}, {"_id": 0, "slug": 1, "area": 1, "lat": 1, "lon": 1, "country_slug": 1}):
        area = d.get("area") or ""
        if d["country_slug"] == "abkhazia":
            parts = [x.strip() for x in area.split(",") if x.strip()]
            area = f"{parts[0]}, Abkhazia, Georgia" if d["lat"] > 42.45 and d["lon"] < 41.65 else ", ".join(parts[:-1] + ["Georgia"])
        else:
            area = clean_area(area)
        await db.beaches.update_one({"slug": d["slug"]}, {"$set": {"area": area, **place_slugs(area)}})
        n += 1
    async for d in db.beaches.find({"area": {"$regex": "Autonomous Republic of Abkhazia, Georgia$"}}, {"_id": 0, "slug": 1, "area": 1}):
        area = d["area"].replace("Autonomous Republic of Abkhazia, Georgia", "Abkhazia, Georgia")
        await db.beaches.update_one({"slug": d["slug"]}, {"$set": {"area": area, **place_slugs(area)}})
        n += 1
    if n:
        PLACES_CACHE.clear()
        BEACH_COUNT.clear()
        logger.info("country names fixed: %d", n)


def place_slugs(area: str) -> dict:
    parts = [x.strip() for x in (area or "").split(",") if x.strip()]
    return {"country_slug": slugify(parts[-1]) if parts else "", "region_slug": slugify(parts[-2]) if len(parts) >= 2 else "",
            "town_slug": slugify(parts[0]) if len(parts) >= 2 else ""}


async def remember_beaches(rows: list[dict], auto_photos: bool = True, fetch: bool = True) -> list[dict]:
    out = []
    for row in rows:
        lat, lon = round(row["lat"], 4), round(row["lon"], 4)
        doc = await db.beaches.find_one({"lat": lat, "lon": lon}, {"_id": 0, "slug": 1})
        if not doc and await db.beaches_hidden.find_one({"lat": lat, "lon": lon, "hidden_reason": "not a beach"}, {"_id": 1}):
            continue
        if not doc:
            town = (row.get("area") or "").split(",")[0]
            base = slugify(f"{row['name']} {town}" if town and town.lower() not in row["name"].lower() else row["name"])
            slug, n = base, 1
            while await db.beaches.find_one({"slug": slug}, {"_id": 1}):
                n += 1
                slug = f"{base}-{n}"
            doc = {"slug": slug, "name": row["name"], "area": clean_area(row.get("area", "")), "lat": lat, "lon": lon, "created_at": now_iso(),
                   **place_slugs(clean_area(row.get("area", ""))), "auto_photos": auto_photos, **{k: True for k in ("inland", "unnamed") if row.get(k)}, **({"naturist": True} if row.get("naturist") or re.search(NUDE_NAME, row["name"]) else {})}
            try:
                await db.beaches.insert_one(doc.copy())
                if fetch:
                    spawn(fetch_photos_for(doc["slug"]))
            except DuplicateKeyError:
                doc = await db.beaches.find_one({"lat": lat, "lon": lon}, {"_id": 0, "slug": 1}) or doc
        out.append({**row, "slug": doc["slug"]})
    return out


PHOTO_LOCK = asyncio.Semaphore(4)
PHOTOS_VERSION = 2
BG_TASKS: set = set()


def spawn(coro) -> None:
    task = asyncio.create_task(coro)
    BG_TASKS.add(task)
    task.add_done_callback(BG_TASKS.discard)


async def photos_now(b: dict) -> None:
    slug = b["slug"]
    known = {x["page"] for x in BACKGROUNDS}
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            found = [f for f in await commons_photos_near(client, b["lat"], b["lon"], b["name"]) if f["page"] not in known]
            fresh = (found[:10] if b.get("auto_photos") else await rank_photos(client, found)) if found else []
    except Exception as exc:  # leave old photos in place and retry on a later run
        logger.info("beach photos %s: %s", slug, exc)
        if "429" in str(exc):
            WIKIMEDIA_PAUSE["until"] = time.time() + 300
        return
    if fresh:
        await db.beach_photos.update_one({"slug": slug}, {"$set": {"slug": slug, "photos": fresh, "updated_at": now_iso()}}, upsert=True)
    elif found:
        await db.beach_photos.update_one({"slug": slug}, {"$set": {"photos": [], "updated_at": now_iso()}})
    kept = (await db.beach_photos.find_one({"slug": slug}, {"_id": 0, "photos": 1}) or {}).get("photos", [])
    await db.beaches.update_one({"slug": slug}, {"$set": {"photos_fetched": True, "photos_version": PHOTOS_VERSION, "photo_count": len(kept)}})


PAGE_PHOTO_JOBS: dict = {}
WIKIMEDIA_PAUSE = {"until": 0.0}
FEED_LIMITS: dict = {}
FEED_NAMES = (("open-meteo", "tides, sea and weather"), ("wikimedia", "beach photos"), ("wikipedia", "beach stories"), ("wikidata", "beach stories"),
              ("overpass", "map data"), ("windy", "live webcams"), ("openverse", "extra naturist photos"), ("nominatim", "place names"), ("inaturalist", "wildlife sightings"), ("gbif", "wildlife sightings"))


async def _send_watch(self, request, *args, **kwargs):
    r = await _guarded_send(self, request, *args, **kwargs)
    if r.status_code == 429 and IN_REQUEST.get():
        host = request.url.host or ""
        feed = next((n for k, n in FEED_NAMES if k in host), None)
        if feed:
            ra = r.headers.get("retry-after", "")
            FEED_LIMITS[feed] = time.time() + (min(int(ra), 86400) if ra.isdigit() else 300)
    return r


httpx.AsyncClient.send = _send_watch


async def photos_for_visit(b: dict) -> None:
    job = PAGE_PHOTO_JOBS.get(b["slug"])
    if not job:
        job = PAGE_PHOTO_JOBS[b["slug"]] = asyncio.create_task(photos_now(b))
        job.add_done_callback(lambda _: PAGE_PHOTO_JOBS.pop(b["slug"], None))
    try:
        await asyncio.wait_for(asyncio.shield(job), 12)
    except asyncio.TimeoutError:
        pass


async def fetch_photos_for(slug: str) -> None:
    async with PHOTO_LOCK:
        b = await db.beaches.find_one({"slug": slug, "photos_version": {"$ne": PHOTOS_VERSION}}, {"_id": 0})
        if not b:
            return
        while WIKIMEDIA_PAUSE["until"] > time.time():
            await asyncio.sleep(30)
        await photos_now(b)
        await asyncio.sleep(1.5)


async def backfill_beach_photos() -> None:
    await asyncio.sleep(20)
    slugs = [b["slug"] async for b in db.beaches.find({"photos_version": {"$ne": PHOTOS_VERSION}}, {"_id": 0, "slug": 1}).sort([("unnamed", 1), ("views", -1)])]
    for i in range(0, len(slugs), 4):
        await asyncio.gather(*(fetch_photos_for(x) for x in slugs[i:i + 4]))


FAMOUS_BEACHES = [("Fistral Beach, Newquay", "fistral"), ("Porthcurno Beach", "porth"), ("Porthmeor Beach", "porthmeor"),
                  ("Kynance Cove, Cornwall", "kynance"), ("Woolacombe Sands", "woolacombe"), ("Durdle Door", "durdle"),
                  ("Knoll Beach, Studland", "knoll"), ("St Ouen's Bay, Jersey", "ouen"), ("Rhossili Bay", "rhossili"), ("Luskentyre", "luskentyre"),
                  ("Bamburgh Beach", "bamburgh"), ("Holkham Bay", "holkham"), ("Bondi Beach", "bondi"), ("Manly Beach", "manly"),
                  ("Whitehaven Beach", "whitehaven"), ("Bells Beach, Torquay, Victoria", "bells", "victoria"), ("Copacabana Beach", "copacabana"),
                  ("Praia de Ipanema", "ipanema", "rio de janeiro"), ("Waikiki Beach", "waikiki"), ("Santa Monica State Beach", "santa monica"),
                  ("Praia da Marinha", "marinha"), ("Playa de la Concha, San Sebastián", "kontxa"), ("Navagio Beach", "navagio"),
                  ("Camps Bay Beach", "camps bay"), ("Anse Source d'Argent", "source"), ("Grande Plage, Biarritz", "grande plage")]


COAST_SEEDS = {
    "extra-2026-12a": [("Charmouth Beach", "Charmouth, Dorset, United Kingdom", 50.7333, -2.9012)],
    "extra-2026-12b": [("West Bay Beach", "West Bay, Bridport, Dorset, United Kingdom", 50.7106, -2.7655)],
    "surf-classics-2026-12": [
        ("Banzai Pipeline", "Haleiwa, Hawaii, United States", 21.6650, -158.0530), ("Supertubes, Jeffreys Bay", "Jeffreys Bay, Eastern Cape, South Africa", -34.0330, 24.9300),
        ("Uluwatu", "Pecatu, Bali, Indonesia", -8.8150, 115.0870), ("Supertubos", "Peniche, Leiria District, Portugal", 39.3440, -9.3630),
        ("Mundaka", "Mundaka, Basque Country, Spain", 43.4080, -2.6980), ("Bells Beach", "Torquay, Victoria, Australia", -38.3700, 144.2810),
        ("Teahupo'o", "Teahupo'o, Tahiti, French Polynesia", -17.8470, -149.2670), ("Trestles", "San Clemente, California, United States", 33.3830, -117.5890),
        ("Thurso East", "Thurso, Scotland, United Kingdom", 58.5960, -3.5090), ("Cloud 9", "General Luna, Caraga, Philippines", 9.8130, 126.1650)],
    "scotland-extra-2026-12": [("Aberdeen Beach", "Aberdeen, Scotland, United Kingdom", 57.1587, -2.0780)],
    "jersey-2026-12": [
        ("Rozel Bay", "St Martin", 49.2365, -2.0447), ("Bouley Bay", "Trinity", 49.2384, -2.0810), ("Bonne Nuit Bay", "St John", 49.2509, -2.1127),
        ("Grève de Lecq", "St Mary", 49.2477, -2.2028), ("Plémont Bay", "St Ouen", 49.2572, -2.2308), ("Le Pulec", "St Ouen", 49.2427, -2.2498),
        ("St Brelade's Bay", "St Brelade", 49.1837, -2.1922), ("Ouaisné Bay", "St Brelade", 49.1789, -2.1857), ("Portelet Bay", "St Brelade", 49.1716, -2.1767),
        ("Beauport", "St Brelade", 49.1794, -2.2083), ("Belcroute Bay", "St Brelade", 49.1764, -2.1681), ("St Aubin's Bay", "St Helier", 49.1911, -2.1673),
        ("Havre des Pas", "St Helier", 49.1768, -2.0996), ("Green Island", "St Clement", 49.1628, -2.0757), ("La Rocque", "Grouville", 49.1647, -2.0327),
        ("Royal Bay of Grouville", "Grouville", 49.1821, -2.0330), ("Anne Port", "St Martin", 49.2051, -2.0223), ("Archirondel", "St Martin", 49.2130, -2.0264),
        ("Flicquet Bay", "St Martin", 49.2270, -2.0239), ("Belval Cove", "St Martin", 49.2213, -2.0265),
    ],
}


def tiles(south: float, north: float, west: float, east: float, step: float = 0.15) -> list:
    out, lat = [], south
    while lat < north:
        lon = west
        while lon < east:
            out.append((lat, min(lat + step, north), lon, min(lon + step, east)))
            lon += step
        lat += step
    return out


OSM_FILL = json.loads((ROOT_DIR / "osm_fill_cells.json").read_text())
SCOTLAND = ("scotland", "aberdeen", "highland", "argyll", "fife", "shetland", "orkney", "na h-eileanan", "western isles", "moray", "angus", "ayrshire",
            "lothian", "dumfries", "galloway", "scottish borders", "inverclyde", "renfrewshire", "dunbartonshire", "dundee", "edinburgh", "falkirk", "stirling", "perth")
BOX_SEEDS = {
    "italy-osm-2026-12": ([tuple(b) for b in OSM_FILL["IT"]], ("italy",)),
    "channel-islands-2026-12": ([(49.40, 49.52, -2.69, -2.49), (49.40, 49.45, -2.40, -2.33, "Sark"), (49.45, 49.48, -2.47, -2.43, "Herm"), (49.69, 49.74, -2.25, -2.15, "Alderney")],
                                ("guernsey", "sark", "herm", "alderney")),
    "cornwall-2026-12": (tiles(49.94, 50.95, -5.76, -4.15), ("cornwall",)),
    "cornwall-coves-2026-12b": (tiles(49.94, 50.95, -5.76, -4.15), ("cornwall",), "cove"),
    "devon-2026-12": (tiles(50.19, 51.25, -4.70, -2.88), ("devon",)),
    "devon-coves-2026-12": (tiles(50.19, 51.25, -4.70, -2.88), ("devon",), "cove"),
    "dorset-2026-12": (tiles(50.50, 50.85, -2.97, -1.68), ("dorset",)),
    "dorset-coves-2026-12": (tiles(50.50, 50.85, -2.97, -1.68), ("dorset",), "cove"),
    "somerset-2026-12": (tiles(51.10, 51.50, -3.85, -2.90), ("somerset",)),
    "somerset-coves-2026-12": (tiles(51.10, 51.50, -3.85, -2.90), ("somerset",), "cove"),
    "scotland-2026-12": (tiles(54.63, 60.86, -8.65, -0.72, 0.3), SCOTLAND),
    "scotland-coves-2026-12": (tiles(54.63, 60.86, -8.65, -0.72, 0.3), SCOTLAND, "cove"),
    "brazil-osm-2026-12": ([tuple(b) for b in OSM_FILL["BR"]], ("brazil",)),
    "france-osm-2026-12": ([tuple(b) for b in OSM_FILL["FR"]], ("france",)),
    "croatia-osm-2026-12": ([tuple(b) for b in OSM_FILL["HR"]], ("croatia",)),
}
ASIA_LANE = {f"{c.lower()}-osm-2026-12": ([tuple(b) for b in OSM_FILL[k]], (c.lower(),)) for k, c in
             [("MV", "Maldives"), ("TH", "Thailand"), ("JP", "Japan"), ("CN", "China")]}
PACIFIC_LANE = {f"{c.lower().replace(' ', '-')}-osm-2026-12": ([tuple(b) for b in OSM_FILL[k]], (c.lower(),)) for k, c in
                [("WS", "Samoa"), ("TO", "Tonga"), ("FJ", "Fiji"), ("PF", "French Polynesia")]}
AFRICA_NAMES = ("morocco", "algeria", "tunisia", "libya", "egypt", "sudan", "eritrea", "djibouti", "somalia", "kenya", "tanzania", "mozambique",
                "south africa", "namibia", "angola", "congo", "gabon", "equatorial guinea", "cameroon", "nigeria", "benin", "togo", "ghana", "ivory coast",
                "côte d'ivoire", "liberia", "sierra leone", "guinea", "senegal", "gambia", "mauritania", "cape verde", "cabo verde", "são tomé", "sao tome",
                "madagascar", "mauritius", "seychelles", "comoros", "réunion", "reunion", "mayotte", "western sahara")
AFRICA_LANE = {"africa-osm-2026-12": ([tuple(b) for b in OSM_FILL["AF"]], AFRICA_NAMES)}
RUSSIA_LANE = {"russia-osm-2026-12": (tiles(43.35, 45.4, 36.7, 40.0) + tiles(45.6, 47.3, 37.5, 39.5) + tiles(54.3, 55.3, 19.6, 21.3) + tiles(59.7, 60.7, 27.8, 30.5)
                                       + tiles(42.3, 44.6, 130.6, 136.2, 0.2) + tiles(45.9, 54.4, 141.6, 144.8, 0.3) + tiles(52.8, 53.4, 158.2, 159.2, 0.2), ("russia",))}
POLAR_LANE = {"alaska-osm-2026-12": (tiles(59.0, 61.5, -152.5, -148.5, 0.2) + tiles(57.0, 58.5, -155.0, -152.0, 0.25) + tiles(55.0, 59.5, -138.0, -130.0, 0.3)
                                      + tiles(64.3, 64.8, -166.0, -164.5, 0.25) + tiles(53.7, 54.0, -166.8, -166.3, 0.25), ("alaska",)),
              "antarctica-osm-2026-12": (tiles(-63.5, -61.8, -62.0, -57.0, 0.3) + tiles(-65.5, -63.5, -64.5, -56.5, 0.3) + tiles(-78.0, -77.3, 165.5, 167.5, 0.3), ("antarctica",))}
BALTIC_LANE = {"greenland-osm-2026-12": (tiles(59.8, 61.3, -48.5, -44.5, 0.25) + tiles(63.9, 64.4, -52.0, -51.4, 0.2) + tiles(66.8, 67.2, -54.0, -53.4, 0.2)
                                         + tiles(68.6, 69.4, -51.4, -50.4, 0.25) + tiles(65.5, 65.8, -37.9, -37.3, 0.2) + tiles(76.4, 76.7, -69.0, -68.4, 0.2), ("greenland",)),
               "baltic-osm-2026-12": (tiles(53.9, 54.85, 14.2, 19.7, 0.2) + tiles(54.3, 54.9, 9.8, 14.2, 0.2) + tiles(55.6, 56.1, 20.9, 21.3, 0.2)
                                      + tiles(56.0, 58.1, 21.0, 24.5, 0.2) + tiles(57.8, 59.7, 21.7, 28.2, 0.25) + tiles(59.8, 60.6, 21.0, 27.8, 0.25)
                                      + tiles(60.6, 65.9, 21.0, 25.5, 0.25) + tiles(55.3, 60.7, 12.5, 19.1, 0.25),
                                      ("poland", "germany", "lithuania", "latvia", "estonia", "finland", "sweden", "denmark"))}
def grid(south: float, north: float, west: float, east: float, dlat: float, dlon: float) -> list:
    return [(round(la, 3), round(min(la + dlat, north), 3), round(lo, 3), round(min(lo + dlon, east), 3))
            for la in [south + i * dlat for i in range(math.ceil((north - south) / dlat))]
            for lo in [west + j * dlon for j in range(math.ceil((east - west) / dlon))]]


CHANNEL = ("jersey", "guernsey", "sark", "herm", "alderney", "bailiwick")
NORTH_LANE = {
    "shetland-osm-2026-12": (tiles(59.5, 60.9, -1.8, -0.7, 0.15), ("shetland",)),
    "shetland-coves-2026-12": (tiles(59.5, 60.9, -1.8, -0.7, 0.15), ("shetland",), "cove"),
    "channel-all-2026-12": (tiles(49.15, 49.28, -2.27, -1.98, 0.07) + tiles(49.40, 49.75, -2.70, -2.15, 0.07), CHANNEL),
    "channel-coves-2026-12": (tiles(49.15, 49.28, -2.27, -1.98, 0.07) + tiles(49.40, 49.75, -2.70, -2.15, 0.07), CHANNEL, "cove"),
    "svalbard-osm-2026-12": (grid(76.3, 80.9, 10.0, 34.0, 0.6, 2.0), ("svalbard",)),
    "russia-north-osm-2026-12": (grid(68.3, 70.5, 28.0, 41.5, 0.5, 1.0) + grid(63.8, 67.0, 32.0, 44.5, 0.5, 1.0) + grid(67.5, 69.8, 44.0, 61.0, 0.5, 1.0)
                                 + grid(66.0, 77.0, 61.0, 113.0, 1.0, 2.0) + grid(69.0, 73.0, 113.0, 180.0, 1.0, 3.0)
                                 + grid(64.0, 67.0, 172.0, 180.0, 1.0, 2.0) + grid(64.0, 67.0, -180.0, -169.0, 1.0, 2.0), ("russia",)),
    "siberia-osm-2026-12": (grid(73.0, 77.5, 113.0, 160.0, 1.0, 3.0) + grid(77.0, 81.5, 88.0, 108.0, 1.0, 3.0) + grid(61.0, 67.0, -180.0, -172.0, 1.0, 2.0)
                            + grid(61.0, 66.0, 168.0, 180.0, 1.0, 2.0) + grid(58.0, 62.5, 150.0, 170.0, 1.0, 2.0) + grid(50.8, 60.0, 155.0, 164.5, 1.0, 1.5)
                            + grid(53.0, 60.0, 135.0, 155.0, 1.0, 2.0) + grid(44.5, 54.5, 136.0, 142.0, 1.0, 1.5) + grid(43.3, 50.9, 145.3, 156.7, 0.8, 1.5), ("russia",)),
    "kara-sea-osm-2026-12": (grid(69.5, 77.2, 51.0, 69.5, 1.0, 2.0) + grid(66.0, 81.0, 60.0, 100.0, 1.0, 2.0), ("russia",)),
    "north-korea-osm-2026-12": (grid(38.6, 42.4, 127.4, 130.8, 0.5, 0.6) + grid(37.6, 40.1, 124.1, 126.0, 0.5, 0.6), ("korea", "조선", "dprk")),
    "greenland-all-osm-2026-12": (grid(59.6, 78.0, -74.0, -44.0, 1.0, 2.0) + grid(59.6, 72.0, -44.0, -18.0, 1.0, 2.0) + grid(72.0, 84.0, -74.0, -11.0, 1.0, 3.0), ("greenland",)),
}
AFRICA_LAKES = {"africa-lakes-osm-2026-12": (
    grid(-14.5, -9.4, 33.9, 35.4, 0.5, 0.5) + grid(-3.1, 0.6, 31.5, 34.9, 0.5, 0.5) + grid(-8.8, -3.3, 29.0, 31.3, 0.5, 0.5) + grid(-2.6, -1.6, 28.8, 29.4, 0.5, 0.6)
    + grid(2.3, 4.7, 35.7, 36.7, 0.6, 0.5) + grid(6.2, 9.0, -1.0, 0.7, 0.5, 0.6) + grid(-18.1, -16.4, 26.6, 29.1, 0.6, 0.6) + grid(1.0, 2.5, 30.5, 31.6, 0.5, 0.6)
    + grid(-1.5, 0.7, 29.3, 30.0, 0.6, 0.7) + grid(-0.9, 0.7, 35.9, 36.5, 0.5, 0.6) + grid(11.5, 12.3, 36.9, 37.7, 0.4, 0.4) + grid(12.4, 14.5, 13.0, 15.2, 0.7, 0.8)
    + grid(21.9, 24.0, 31.0, 33.2, 0.7, 0.8) + grid(-13.6, -10.9, 29.4, 31.2, 0.6, 0.6),
    ("malawi", "mozambique", "tanzania", "uganda", "kenya", "zambia", "burundi", "congo", "rwanda", "ghana", "zimbabwe", "ethiopia", "chad", "cameroon",
     "nigeria", "niger", "egypt", "sudan", "togo"))}
SLOW_RUNS = {**{k: 6 for k in NORTH_LANE}, **{k: 6 for k in AFRICA_LAKES}, "greenland-osm-2026-12": 6, "baltic-osm-2026-12": 8, "alaska-osm-2026-12": 6, "antarctica-osm-2026-12": 6, "russia-osm-2026-12": 6, **{k: 20 for k in ASIA_LANE}, "africa-osm-2026-12": 20, **{k: 20 for k in PACIFIC_LANE}, "italy-osm-2026-12": 20, "brazil-osm-2026-12": 20, "france-osm-2026-12": 20, "croatia-osm-2026-12": 20}
RELABEL = [("Somerset", 51.1, 51.6, -3.78, -2.85), ("Dorset", 50.4, 50.85, -2.95, -1.68), ("Devon", 50.1, 51.3, -4.5, -2.95), ("Cornwall", 49.8, 51.0, -6.5, -4.5)]


OVERPASS_URLS = ("https://maps.mail.ru/osm/tools/overpass/api/interpreter", "https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter")


async def overpass_low_tide(lat: float, lon: float) -> dict:
    dlat, dlon = 0.027, 0.027 / max(math.cos(math.radians(lat)), 0.2)
    box = f"{lat - dlat},{lon - dlon},{lat + dlat},{lon + dlon}"
    parts = ['way["tidal"="yes"]["highway"]', 'way["tidal"="yes"]["man_made"]', 'node["natural"="rock"]["name"]', 'node["natural"="reef"]["name"]', 'way["natural"="reef"]["name"]',
             'node["place"="islet"]["name"]', 'way["place"="islet"]["name"]', 'node["place"="island"]["name"]', 'way["place"="island"]["name"]']
    q = "[out:json][timeout:25];(" + "".join(f"{p}({box});" for p in parts) + ");out tags center 40;"
    r, last = None, None
    async with httpx.AsyncClient(timeout=35, headers={"User-Agent": "tide.cool/1.0 (https://tide.cool)"}) as client:
        for url in OVERPASS_URLS:
            try:
                r = await client.post(url, data={"data": q})
                r.raise_for_status()
                elements = r.json().get("elements", [])
                break
            except (httpx.HTTPError, ValueError) as exc:
                r, last = None, exc
    if r is None:
        raise last
    paths, places = 0, {}
    for el in elements:
        t = el.get("tags", {})
        if t.get("tidal") == "yes" and ("highway" in t or "man_made" in t):
            paths += 1
            if t.get("name"):
                places.setdefault(t["name"], "path")
        elif t.get("name"):
            places.setdefault(t["name"], t.get("place") or t.get("natural") or "rock")
    return {"tidal_paths": paths, "places": [{"name": n, "kind": k} for n, k in list(places.items())[:6]]}


@api.get("/beach-pages/{slug}/low-tide")
async def low_tide_walks(slug: str):
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "lat": 1, "lon": 1, "low_tide": 1})
    if not b:
        raise HTTPException(404, "Beach not found")
    if "low_tide" not in b:
        try:
            found = await overpass_low_tide(b["lat"], b["lon"])
        except (httpx.HTTPError, ValueError) as exc:
            logger.info("overpass %s: %s", slug, exc)
            return {"walks": None}
        await db.beaches.update_one({"slug": slug}, {"$set": {"low_tide": found}})
        b["low_tide"] = found
    lt = b["low_tide"]
    return {"walks": lt if lt["tidal_paths"] or lt["places"] else None}


async def nominatim_box(box: tuple, q: str = "beach") -> list[dict]:
    s_, n_, w_, e_ = box[:4]
    if q == "beach":
        return await nominatim_beaches("beach", near=((s_ + n_) / 2, (w_ + e_) / 2), span=((n_ - s_) / 2, (e_ - w_) / 2), limit=50)
    rows = await nominatim_beaches("bay", near=((s_ + n_) / 2, (w_ + e_) / 2), span=((n_ - s_) / 2, (e_ - w_) / 2), limit=50, types=("bay",))
    out = []
    for r in rows:
        if q not in r["name"].lower():
            continue
        for region, la0, la1, lo, hi in RELABEL:
            if region.lower() not in r["area"].lower() and "england" in r["area"].lower() and la0 <= r["lat"] < la1 and lo <= r["lon"] < hi:
                r["area"] = ", ".join([x.strip() for x in r["area"].split(",")[:1] if x.strip() not in ("England", "United Kingdom")] + [region, "United Kingdom"])
        out.append(r)
    return out


SEED_GAP = 3
BUSY = (429, 503, 629)


async def seed_boxes(lane: dict = BOX_SEEDS) -> None:
    for run, (boxes, must, *q) in lane.items():
        state = await db.seed_runs.find_one({"run": run}) or {}
        if state.get("count") is not None and "next" not in state:
            continue
        total = state.get("found", 0)
        for bi in range(state.get("next", 0), len(boxes)):
            box = boxes[bi]
            found: dict = {}
            for attempt in range(4):
                try:
                    rows = await nominatim_box(box, *q)
                    break
                except httpx.HTTPStatusError as exc:
                    logger.info("box seed %s busy (%s), pausing", run, exc.response.status_code)
                    await asyncio.sleep(600 if exc.response.status_code in BUSY else 60)
                except (httpx.HTTPError, ValueError):
                    await asyncio.sleep(60)
            else:
                logger.warning("box seed %s stopped at box %d; resumes on next start", run, bi)
                return
            try:
                for r in rows:
                    name = r["name"].strip()
                    if len(box) > 4 and box[4].lower() not in r["area"].lower():
                        town = [x.strip() for x in r["area"].split(",") if x.strip() and x.strip().lower() != "guernsey"][:1]
                        r["area"] = ", ".join(town + [box[4], "Guernsey"])
                    if name.lower() in GENERIC_BEACH or "naturist" in name.lower() or not any(m in r["area"].lower() for m in must):
                        continue
                    if must is SCOTLAND and "scotland" not in r["area"].lower():
                        r["area"] = r["area"].replace("United Kingdom", "Scotland, United Kingdom")
                    found.setdefault((name.lower(), round(r["lat"], 2)), r)
            except (KeyError, ValueError) as exc:
                logger.info("box seed %s %s: %s", run, box, exc)
            fresh = [x for x in found.values() if not await is_known_beach(x)]
            await remember_beaches(fresh)
            total += len(fresh)
            await db.seed_runs.update_one({"run": run}, {"$set": {"run": run, "next": bi + 1, "found": total}}, upsert=True)
            await asyncio.sleep(SLOW_RUNS.get(run, SEED_GAP))
        await db.seed_runs.update_one({"run": run}, {"$set": {"count": total, "created_at": now_iso()}, "$unset": {"next": ""}})
        logger.info("box seed %s: %d beaches", run, total)


BULK_OVERPASS = ("https://overpass.openstreetmap.fr/api/interpreter", "https://overpass-api.de/api/interpreter",
                 "https://overpass.kumi.systems/api/interpreter", "https://overpass.private.coffee/api/interpreter")
BULK_Q = '[out:json][timeout:120];way["natural"="coastline"]({b})->.c;nwr["natural"="beach"]["name"]({b})(around.c:1500);out tags center;'


class OverpassTooBig(Exception):
    pass


BULK_ALL_Q = ('[out:json][timeout:150];way["natural"="coastline"]({b})->.c;nwr["natural"="beach"]({b})->.a;'
              '.a out tags center;nwr.a(around.c:1500);out ids;')
BULK_ALL_RUN = "osm-bulk-every-beach-2026-12"
BULK_LAKE_Q = '[out:json][timeout:150];nwr["natural"="beach"]({b});out tags center;'
LAKES_RUN = "osm-bulk-lakes-2026-12"


async def overpass_bulk(client: httpx.AsyncClient, box: tuple, first: int, query: str = BULK_Q) -> list:
    q = query.format(b=f"{box[0]},{box[2]},{box[1]},{box[3]}")
    errors = 0
    for i in range(len(BULK_OVERPASS)):
        url = BULK_OVERPASS[(first + i) % len(BULK_OVERPASS)]
        try:
            r = await client.post(url, data={"data": q})
            if r.status_code in (429, 503, 504):
                errors += 1
                continue
            r.raise_for_status()
            d = r.json()
        except (httpx.HTTPError, ValueError):
            errors += 1
            continue
        if "runtime error" in (d.get("remark") or ""):
            if "Query timed out" in d["remark"] or "out of memory" in d["remark"]:
                raise OverpassTooBig()
            errors += 1
            continue
        return d.get("elements", [])
    raise httpx.HTTPError(f"all overpass servers failed ({errors})")


class Places:
    def __init__(self) -> None:
        self.country: dict = {}
        self.region: dict = {}
        self.rg = None

    async def lookup(self, pts: list) -> list:
        if self.rg is None:
            import reverse_geocoder
            self.rg = await asyncio.to_thread(lambda: reverse_geocoder.RGeocoder(mode=1, verbose=False))
        return await asyncio.to_thread(self.rg.query, pts)

    @staticmethod
    def region_key(g: dict) -> str:
        return g["admin2"] if g["cc"] == "GB" and g.get("admin2") else g.get("admin1") or ""

    async def learn(self) -> None:
        docs = [d async for d in db.beaches.find({"area": {"$regex": ","}}, {"_id": 0, "lat": 1, "lon": 1, "area": 1})]
        geo = await self.lookup([(d["lat"], d["lon"]) for d in docs]) if docs else []
        cc: dict = {}
        reg: dict = {}
        for d, g in zip(docs, geo):
            parts = [x.strip() for x in d["area"].split(",") if x.strip()]
            cc.setdefault(g["cc"], Counter())[parts[-1]] += 1
            if len(parts) >= 3:
                reg.setdefault((g["cc"], self.region_key(g)), Counter())[parts[-2]] += 1
        self.country = {k: c.most_common(1)[0][0] for k, c in cc.items() if c.most_common(1)[0][1] >= 2}
        self.region = {k: c.most_common(1)[0][0] for k, c in reg.items() if c.most_common(1)[0][1] >= 2}

    async def areas(self, pts: list) -> list[str]:
        import pycountry
        out = []
        for g in await self.lookup(pts):
            country = self.country.get(g["cc"])
            if not country:
                c = pycountry.countries.get(alpha_2=g["cc"])
                country = (getattr(c, "common_name", None) or c.name) if c else g["cc"]
            region = self.region.get((g["cc"], self.region_key(g))) or self.region_key(g)
            if g["cc"] == "RU" and region and "alask" in region.lower():
                region = "Chukotka"
            out.append(", ".join(x for x in dict.fromkeys([g["name"], region, country]) if x))
        return out


BULK_RUN = "osm-bulk-coast-2026-12"
BULK_STEP = 3.0


async def bulk_worker(n: int, places: Places, every: bool = False, lakes: bool = False) -> None:
    tiles_db, query, run = (db.bulk_tiles_lakes, BULK_LAKE_Q, LAKES_RUN) if lakes else (db.bulk_tiles_all, BULK_ALL_Q, BULK_ALL_RUN) if every else (db.bulk_tiles, BULK_Q, BULK_RUN)
    every = every or lakes
    async with httpx.AsyncClient(timeout=170, headers={"User-Agent": "tide.cool/1.0 (https://tide.cool)"}) as client:
        while True:
            t = await tiles_db.find_one_and_update({"status": "todo"}, {"$set": {"status": "doing"}}, sort=[("priority", -1)])
            if not t:
                return
            box = tuple(t["box"])
            try:
                els = await overpass_bulk(client, box, n, query)
            except OverpassTooBig:
                half_la, half_lo = (box[1] - box[0]) / 2, (box[3] - box[2]) / 2
                kids = [{"box": [box[0] + i * half_la, box[0] + (i + 1) * half_la, box[2] + j * half_lo, box[2] + (j + 1) * half_lo], "status": "todo", "priority": t["priority"]}
                        for i in range(2) for j in range(2)]
                await tiles_db.insert_many(kids)
                await tiles_db.update_one({"_id": t["_id"]}, {"$set": {"status": "split"}})
                continue
            except httpx.HTTPError as exc:
                logger.info("bulk osm %s busy: %s", box, exc)
                await tiles_db.update_one({"_id": t["_id"]}, {"$set": {"status": "todo"}, "$inc": {"tries": 1, "priority": -1}})
                await asyncio.sleep(90)
                continue
            rows, seen = [], set()
            sea = {(e["type"], e["id"]) for e in els if "tags" not in e and "center" not in e and "lat" not in e} if every else set()
            for e in els:
                if every and "tags" not in e:
                    continue
                tags = e.get("tags", {})
                name = (tags.get("name:en") or tags.get("name") or "").strip()
                lat, lon = (e.get("lat"), e.get("lon")) if e["type"] == "node" else ((e.get("center") or {}).get("lat"), (e.get("center") or {}).get("lon"))
                if every and (not name or name.lower() in GENERIC_BEACH):
                    name = ""
                if (not name and not every) or lat is None or name.lower() in GENERIC_BEACH or re.search(r"(?i)naturist|nudist|\bfkk\b", name) or tags.get("access") == "private":
                    continue
                if not (box[0] <= lat < box[1] and box[2] <= lon < box[3]) or (name.lower(), round(lat, 3), round(lon, 3)) in seen:
                    continue
                seen.add((name.lower(), round(lat, 3), round(lon, 3)))
                row = {"name": name[:120], "lat": lat, "lon": lon}
                if every and not lakes and (e["type"], e["id"]) not in sea:
                    continue
                if lakes:
                    row["inland"] = True
                rows.append(row)
            fresh = [r for r in rows if not await is_known_beach(r)]
            if fresh:
                for r, area in zip(fresh, await places.areas([(r["lat"], r["lon"]) for r in fresh])):
                    r["area"] = area
                    if not r["name"]:
                        r["name"], r["unnamed"] = f"Beach near {area.split(',')[0].strip() or 'the coast'}", True
                await remember_beaches(fresh, fetch=False)
            await tiles_db.update_one({"_id": t["_id"]}, {"$set": {"status": "done", "found": len(rows), "added": len(fresh), "at": now_iso()}})
            await db.seed_runs.update_one({"run": run}, {"$inc": {"found": len(fresh), "tiles": 1}}, upsert=True)
            await asyncio.sleep(1)


BIG_LAKES = (
    ("Lake Superior", "lake-superior", 46.4, 49.0, -92.2, -84.3, 82100), ("Lake Victoria", "lake-victoria", -3.1, 0.6, 31.5, 34.9, 68800),
    ("Lake Huron", "lake-huron", 43.0, 46.4, -84.8, -79.6, 59600), ("Lake Michigan", "lake-michigan", 41.6, 46.1, -88.1, -84.7, 58000),
    ("Lake Tanganyika", "lake-tanganyika", -8.8, -3.3, 29.0, 31.3, 32600), ("Lake Baikal", "lake-baikal", 51.4, 55.8, 103.6, 110.0, 31500),
    ("Great Bear Lake", "great-bear-lake", 64.8, 67.2, -125.0, -117.5, 31000), ("Lake Malawi", "lake-malawi", -14.5, -9.4, 33.9, 35.4, 29600),
    ("Great Slave Lake", "great-slave-lake", 60.8, 62.9, -117.0, -108.8, 27200), ("Lake Erie", "lake-erie", 41.3, 43.0, -83.6, -78.8, 25700),
    ("Lake Winnipeg", "lake-winnipeg", 50.3, 54.0, -99.4, -96.2, 24400), ("Lake Ontario", "lake-ontario", 43.1, 44.3, -79.9, -76.0, 18960),
    ("Lake Ladoga", "lake-ladoga", 59.9, 61.8, 29.4, 33.0, 17700), ("Lake Balkhash", "lake-balkhash", 45.0, 47.3, 73.4, 79.3, 16400),
    ("Lake Onega", "lake-onega", 60.8, 62.9, 34.2, 36.6, 9700), ("Lake Titicaca", "lake-titicaca", -16.6, -15.2, -70.1, -68.6, 8372),
    ("Lake Vänern", "lake-vanern", 58.4, 59.4, 12.3, 14.2, 5650), ("Lake Peipus", "lake-peipus", 57.8, 59.0, 26.9, 28.2, 3555),
    ("Lake Taupō", "lake-taupo", -39.0, -38.6, 175.7, 176.1, 616), ("Lake Balaton", "lake-balaton", 46.68, 47.1, 17.2, 18.2, 592),
    ("Lake Geneva", "lake-geneva", 46.2, 46.55, 6.1, 6.95, 580), ("Lake Constance", "lake-constance", 47.45, 47.85, 8.9, 9.8, 536),
    ("Lake Tahoe", "lake-tahoe", 38.9, 39.3, -120.2, -119.9, 490), ("Lake Garda", "lake-garda", 45.43, 45.9, 10.55, 10.9, 370),
)
LAKE_REGIONS = ((60.0, 64.0, 23.0, 30.0), (45.4, 47.9, 5.9, 13.0), (53.0, 54.0, 11.0, 14.0), (53.5, 54.3, 21.0, 22.5), (54.2, 54.7, -3.4, -2.7),
                (44.0, 46.5, -81.0, -76.0), (44.5, 49.0, -97.0, -89.0), (58.0, 61.5, 12.0, 17.5))


async def lakes_osm_import() -> None:
    await asyncio.sleep(60)
    boxes = {(math.floor(b[0]), math.floor(b[2])) for b in AFRICA_LAKES["africa-lakes-osm-2026-12"][0]}
    for s_, n_, w_, e_ in [l[2:6] for l in BIG_LAKES] + list(LAKE_REGIONS):
        boxes |= {(la, lo) for la in range(math.floor(s_), math.ceil(n_)) for lo in range(math.floor(w_), math.ceil(e_))}
    have = {(t["box"][0], t["box"][2]) async for t in db.bulk_tiles_lakes.find({}, {"_id": 0, "box": 1})}
    new = [{"box": [la, la + 1, lo, lo + 1], "status": "todo", "priority": 0} for la, lo in sorted(boxes - have)]
    if new:
        await db.bulk_tiles_lakes.insert_many(new)
    await db.bulk_tiles_lakes.update_many({"status": "doing"}, {"$set": {"status": "todo"}})
    if not await db.bulk_tiles_lakes.find_one({"status": "todo"}, {"_id": 1}):
        return
    await asyncio.gather(*(bulk_worker(i, Places(), lakes=True) for i in range(2)))
    logger.info("lake osm import finished")


COUNTRY_BEACH_Q = ('[out:json][timeout:180];area["ISO3166-1"="{cc}"][admin_level=2]->.a;'
                   '(nwr["natural"="beach"](area.a);nwr["leisure"="beach_resort"](area.a);nwr["leisure"="bathing_place"](area.a););out tags center;')
NOT_LAKE_BEACH = re.compile(r"(?i)pool|piscine|басс|баня|сауна|sauna|aqua ?park|аквапарк|water ?park|dashtak|namak|shōrazār|shorazar|kavir|salt")
WD_BEACH_Q = 'SELECT ?i ?l ?c WHERE {{ ?i wdt:P31 wd:Q40080; wdt:P17 ?k; wdt:P625 ?c. ?k wdt:P297 "{cc}". ?i rdfs:label ?l. FILTER(LANG(?l)="en") }} LIMIT 400'


async def wikidata_country_beaches(client: httpx.AsyncClient, cc: str) -> list:
    try:
        r = await client.get("https://query.wikidata.org/sparql", params={"query": WD_BEACH_Q.format(cc=cc), "format": "json"})
        rows = r.json()["results"]["bindings"]
    except (httpx.HTTPError, ValueError, KeyError):
        return []
    out = []
    for b in rows:
        m = re.match(r"Point\(([-\d.]+) ([-\d.]+)\)", b["c"]["value"])
        if m:
            if re.search(r"(?i)beach|plage|playa|praia|strand|spiaggia|пляж|plaj", b["l"]["value"]):
                out.append({"name": b["l"]["value"][:120], "lat": float(m.group(2)), "lon": float(m.group(1))})
    return out


async def missing_country_beaches() -> dict:
    import pycountry
    places = Places()
    names = {c["name"] for c in (await beach_pages(country="", region=""))["countries"]}
    report = {}
    async with httpx.AsyncClient(timeout=200, headers={"User-Agent": "tide.cool/1.0 (https://tide.cool)"}) as client:
        for c in without_beaches(names):
            hit = pycountry.countries.get(common_name=c["name"]) or pycountry.countries.get(name=c["name"])
            if not hit:
                try:
                    hit = pycountry.countries.search_fuzzy(c["name"])[0]
                except LookupError:
                    continue
            cc = hit.alpha_2
            try:
                els = await overpass_bulk(client, (0, 0, 0, 0), 0, COUNTRY_BEACH_Q.replace("{cc}", cc).replace("{b}", ""))
            except (httpx.HTTPError, OverpassTooBig) as exc:
                logger.info("country beaches %s: %s", cc, exc)
                els = []
            rows, seen = [], set()
            for e in els:
                tags = e.get("tags", {})
                name = (tags.get("name:en") or tags.get("name") or "").strip()
                lat, lon = (e.get("lat"), e.get("lon")) if e["type"] == "node" else ((e.get("center") or {}).get("lat"), (e.get("center") or {}).get("lon"))
                if lat is None or tags.get("access") == "private" or re.search(r"(?i)naturist|nudist|\bfkk\b", name) or NOT_LAKE_BEACH.search(name) or NOT_BEACH.search(name) or tags.get("sport") == "beachvolleyball" or tags.get("leisure") == "swimming_pool":
                    continue
                if name.lower() in GENERIC_BEACH or name.lower() == "пляж":
                    name = ""
                rows.append({"name": name[:120], "lat": lat, "lon": lon})
            rows += await wikidata_country_beaches(client, cc)
            fresh = []
            for r in rows:
                k = (r["name"].lower(), round(r["lat"], 2), round(r["lon"], 2))
                if k in seen or any(abs(r["lat"] - f["lat"]) < 0.003 and abs(r["lon"] - f["lon"]) < 0.003 for f in fresh):
                    continue
                seen.add(k)
                if not await is_known_beach(r):
                    fresh.append({**r, "inland": True})
            if fresh:
                for r, area in zip(fresh, await places.areas([(r["lat"], r["lon"]) for r in fresh])):
                    r["area"] = area
                    if not r["name"]:
                        r["name"], r["unnamed"] = f"Beach near {area.split(',')[0].strip() or 'the lake'}", True
                await remember_beaches(fresh, fetch=False)
            report[c["name"]] = {"osm": len(els), "added": len(fresh)}
            logger.info("country beaches %s: %s", c["name"], report[c["name"]])
            await asyncio.sleep(2)
    PLACES_CACHE.clear()
    BEACH_COUNT.clear()
    return report


ZIMBABWE_BEACHES = (
    ("Binga Sand Beach", -17.6242, 27.3411, "Binga, Matabeleland North, Zimbabwe"),
    ("Caribbea Bay Beach", -16.5331, 28.7950, "Kariba, Mashonaland West, Zimbabwe"),
    ("Mlibizi Lakeshore", -17.9385, 27.0757, "Mlibizi, Matabeleland North, Zimbabwe"),
    ("Chivero Beach", -17.9117, 30.7875, "Norton, Mashonaland West, Zimbabwe"),
)


async def seed_zimbabwe_beaches() -> None:
    if await db.seed_runs.find_one({"run": "zimbabwe-lake-beaches-2026-12"}):
        return
    rows = [{"name": n, "lat": la, "lon": lo, "area": a, "inland": True} for n, la, lo, a in ZIMBABWE_BEACHES]
    await remember_beaches([r for r in rows if not await db.beaches.find_one({"name": r["name"], "country_slug": "zimbabwe"}, {"_id": 1})], fetch=False)
    await db.seed_runs.update_one({"run": "zimbabwe-lake-beaches-2026-12"}, {"$set": {"created_at": now_iso()}}, upsert=True)
    PLACES_CACHE.clear()
    BEACH_COUNT.clear()


async def missing_country_beaches_once() -> None:
    await asyncio.sleep(120)
    if await db.seed_runs.find_one({"run": "missing-country-beaches-2026-12"}):
        return
    report = await missing_country_beaches()
    await db.seed_runs.update_one({"run": "missing-country-beaches-2026-12"}, {"$set": {"report": report, "created_at": now_iso()}}, upsert=True)


LAKE_LEAGUE: dict = {}


@api.get("/lakes")
async def lake_league():
    if LAKE_LEAGUE.get("at", 0) > time.time() - 3600:
        return LAKE_LEAGUE["data"]
    items = []
    for name, slug, s_, n_, w_, e_, km2 in BIG_LAKES:
        n = await db.beaches.count_documents({"inland": True, "naturist": {"$ne": True}, "lat": {"$gte": s_, "$lte": n_}, "lon": {"$gte": w_, "$lte": e_}})
        items.append({"name": name, "slug": slug, "km2": km2, "beaches": n})
    items.sort(key=lambda r: (-r["beaches"], -r["km2"]))
    data = {"items": items}
    LAKE_LEAGUE.update(at=time.time(), data=data)
    return data


@api.get("/lakes/{slug}")
async def lake_beaches(slug: str):
    lake = next((l for l in BIG_LAKES if l[1] == slug), None)
    if not lake:
        raise HTTPException(404, "We couldn't find that lake")
    name, _, s_, n_, w_, e_, km2 = lake
    docs = await db.beaches.find({"inland": True, "naturist": {"$ne": True}, "lat": {"$gte": s_, "$lte": n_}, "lon": {"$gte": w_, "$lte": e_}},
                                 {"_id": 0, "slug": 1, "name": 1, "area": 1, "lat": 1, "lon": 1, "unnamed": 1}).to_list(5000)
    docs.sort(key=lambda d: (bool(d.get("unnamed")), d["name"]))
    return {"name": name, "slug": slug, "km2": km2, "items": docs}

async def bulk_osm_import() -> None:
    await asyncio.sleep(30)
    if not await db.bulk_tiles.find_one({}, {"_id": 1}):
        counts = Counter()
        async for b in db.beaches.find({}, {"_id": 0, "lat": 1, "lon": 1}):
            counts[(math.floor(b["lat"] / BULK_STEP), math.floor(b["lon"] / BULK_STEP))] += 1
        tiles_ = [{"box": [la * BULK_STEP, (la + 1) * BULK_STEP, lo * BULK_STEP, (lo + 1) * BULK_STEP], "status": "todo",
                   "priority": counts.get((la, lo), 0) + sum(counts.get((la + a, lo + b), 0) for a in (-1, 0, 1) for b in (-1, 0, 1)) / 10}
                  for la in range(int(-57 // BULK_STEP), int(81 // BULK_STEP)) for lo in range(int(-180 // BULK_STEP), int(180 // BULK_STEP))]
        await db.bulk_tiles.insert_many(tiles_)
    await db.bulk_tiles.update_many({"status": "doing"}, {"$set": {"status": "todo"}})
    places = Places()
    await places.learn()
    if not (await db.seed_runs.find_one({"run": BULK_RUN}) or {}).get("count"):
        await asyncio.gather(*(bulk_worker(i, places) for i in range(2)))
        await db.seed_runs.update_one({"run": BULK_RUN}, {"$set": {"count": 1, "created_at": now_iso()}}, upsert=True)
        logger.info("bulk osm import finished")
    if (await db.seed_runs.find_one({"run": BULK_ALL_RUN}) or {}).get("count"):
        return
    if not await db.bulk_tiles_all.find_one({}, {"_id": 1}):
        old = {tuple(t["box"]): t.get("priority", 0) async for t in db.bulk_tiles.find({"status": {"$ne": "split"}}, {"_id": 0, "box": 1, "priority": 1})}
        await db.bulk_tiles_all.insert_many([{"box": [la * BULK_STEP, (la + 1) * BULK_STEP, lo * BULK_STEP, (lo + 1) * BULK_STEP], "status": "todo",
                                              "priority": old.get((la * BULK_STEP, (la + 1) * BULK_STEP, lo * BULK_STEP, (lo + 1) * BULK_STEP), 0)}
                                             for la in range(int(-57 // BULK_STEP), int(81 // BULK_STEP)) for lo in range(int(-180 // BULK_STEP), int(180 // BULK_STEP))])
    await db.bulk_tiles_all.update_many({"status": "doing"}, {"$set": {"status": "todo"}})
    await asyncio.gather(*(bulk_worker(i, places, every=True) for i in range(2)))
    await db.seed_runs.update_one({"run": BULK_ALL_RUN}, {"$set": {"count": 1, "created_at": now_iso()}}, upsert=True)
    logger.info("every-beach osm import finished")


async def seed_coasts() -> None:
    for run, rows in COAST_SEEDS.items():
        if await db.seed_runs.find_one({"run": run}):
            continue
        await remember_beaches([{"name": n, "area": area if "," in area else f"{area}, Jersey", "lat": lat, "lon": lon} for n, area, lat, lon in rows])
        await db.seed_runs.insert_one({"run": run, "count": len(rows), "created_at": now_iso()})
        logger.info("coast seed %s: %d beaches", run, len(rows))


EUROPE_RUN = "europe-wikidata-2026-12"
SA_BOX = (-60, 16, -95, -30)
ASIA_BOX = (-12, 62, 25, 155)
CARIB_BOX = (5, 33, -120, -58)
WORLD_BOX = (-90, 90, -180, 180)
AFRICA_BOX = (-48, 38, -26, 64)
EUROPE = [("Q142", "France"), ("Q29", "Spain"), ("Q45", "Portugal"), ("Q38", "Italy"), ("Q41", "Greece"), ("Q27", "Ireland"),
          ("Q145", "United Kingdom"), ("Q224", "Croatia"), ("Q229", "Cyprus"), ("Q233", "Malta"), ("Q222", "Albania"), ("Q236", "Montenegro"),
          ("Q225", "Bosnia and Herzegovina"), ("Q215", "Slovenia"), ("Q219", "Bulgaria"), ("Q218", "Romania"), ("Q212", "Ukraine"),
          ("Q20", "Norway"), ("Q34", "Sweden"), ("Q33", "Finland"), ("Q35", "Denmark"), ("Q183", "Germany"), ("Q55", "Netherlands"),
          ("Q31", "Belgium"), ("Q36", "Poland"), ("Q37", "Lithuania"), ("Q211", "Latvia"), ("Q191", "Estonia"), ("Q189", "Iceland"),
          ("Q235", "Monaco"), ("Q4628", "Faroe Islands"), ("Q1410", "Gibraltar"), ("Q9676", "Isle of Man"), ("Q25230", "Guernsey"), ("Q785", "Jersey"),
          ("Q43", "Turkey", (40.0, 42.2, 25.9, 29.1)), ("Q159", "Russia", (41.0, 72.0, 19.0, 60.0)),
          ("Q155", "Brazil", SA_BOX), ("Q414", "Argentina", SA_BOX), ("Q298", "Chile", (-60, -17, -110, -60)), ("Q419", "Peru", SA_BOX), ("Q739", "Colombia", (-5, 16, -82, -66)),
          ("Q717", "Venezuela", SA_BOX), ("Q736", "Ecuador", SA_BOX), ("Q77", "Uruguay", SA_BOX), ("Q734", "Guyana", SA_BOX), ("Q730", "Suriname", SA_BOX),
          ("Q142", "French Guiana", (1.5, 6.5, -55, -51)), ("Q145", "Falkland Islands", (-53, -50.5, -62, -57)),
          # Asia
          *((q, c, ASIA_BOX) for q, c in [("Q17", "Japan"), ("Q148", "China"), ("Q884", "South Korea"), ("Q423", "North Korea"), ("Q865", "Taiwan"), ("Q928", "Philippines"),
            ("Q881", "Vietnam"), ("Q869", "Thailand"), ("Q833", "Malaysia"), ("Q252", "Indonesia"), ("Q334", "Singapore"), ("Q424", "Cambodia"), ("Q836", "Myanmar"),
            ("Q921", "Brunei"), ("Q574", "Timor-Leste"), ("Q902", "Bangladesh"), ("Q668", "India"), ("Q854", "Sri Lanka"), ("Q826", "Maldives"), ("Q843", "Pakistan"),
            ("Q794", "Iran"), ("Q842", "Oman"), ("Q878", "United Arab Emirates"), ("Q846", "Qatar"), ("Q398", "Bahrain"), ("Q851", "Saudi Arabia"), ("Q805", "Yemen"),
            ("Q817", "Kuwait"), ("Q796", "Iraq"), ("Q801", "Israel"), ("Q822", "Lebanon"), ("Q858", "Syria"), ("Q810", "Jordan"), ("Q230", "Georgia")]),
          ("Q43", "Turkey", (35.8, 42.2, 25.6, 45.0)), ("Q159", "Russia", (41.0, 78.0, 60.0, 180.0)),
          # North America
          ("Q30", "United States", (17.5, 72, -180, -64)), ("Q16", "Canada", (41, 84, -142, -52)), ("Q223", "Greenland", (59, 84, -75, -10)), ("Q23635", "Bermuda", WORLD_BOX),
          # Mexico, Central America, Caribbean
          *((q, c, CARIB_BOX) for q, c in [("Q96", "Mexico"), ("Q774", "Guatemala"), ("Q242", "Belize"), ("Q783", "Honduras"), ("Q792", "El Salvador"), ("Q811", "Nicaragua"),
            ("Q800", "Costa Rica"), ("Q804", "Panama"), ("Q241", "Cuba"), ("Q766", "Jamaica"), ("Q790", "Haiti"), ("Q786", "Dominican Republic"), ("Q778", "Bahamas"),
            ("Q244", "Barbados"), ("Q754", "Trinidad and Tobago"), ("Q760", "Saint Lucia"), ("Q769", "Grenada"), ("Q757", "Saint Vincent and the Grenadines"),
            ("Q781", "Antigua and Barbuda"), ("Q763", "Saint Kitts and Nevis"), ("Q784", "Dominica"), ("Q21203", "Aruba"), ("Q25279", "Curaçao"), ("Q26273", "Sint Maarten"),
            ("Q5785", "Cayman Islands"), ("Q18221", "Turks and Caicos Islands"), ("Q25305", "British Virgin Islands"), ("Q25228", "Anguilla"), ("Q13353", "Montserrat"),
            ("Q1183", "Puerto Rico")]),
          ("Q142", "Guadeloupe", (15.8, 16.6, -61.9, -60.9)), ("Q142", "Martinique", (14.3, 14.95, -61.3, -60.75)), ("Q55", "Bonaire", (12.0, 12.35, -68.45, -68.15)),
          # Africa
          *((q, c, AFRICA_BOX) for q, c in [("Q1028", "Morocco"), ("Q262", "Algeria"), ("Q948", "Tunisia"), ("Q1016", "Libya"), ("Q79", "Egypt"), ("Q1049", "Sudan"),
            ("Q986", "Eritrea"), ("Q977", "Djibouti"), ("Q1045", "Somalia"), ("Q114", "Kenya"), ("Q924", "Tanzania"), ("Q1029", "Mozambique"), ("Q258", "South Africa"),
            ("Q1030", "Namibia"), ("Q916", "Angola"), ("Q974", "DR Congo"), ("Q971", "Republic of the Congo"), ("Q1000", "Gabon"), ("Q983", "Equatorial Guinea"),
            ("Q1009", "Cameroon"), ("Q1033", "Nigeria"), ("Q962", "Benin"), ("Q945", "Togo"), ("Q117", "Ghana"), ("Q1008", "Ivory Coast"), ("Q1014", "Liberia"),
            ("Q1044", "Sierra Leone"), ("Q1006", "Guinea"), ("Q1007", "Guinea-Bissau"), ("Q1041", "Senegal"), ("Q1005", "The Gambia"), ("Q1025", "Mauritania"),
            ("Q1011", "Cape Verde"), ("Q1039", "São Tomé and Príncipe"), ("Q1019", "Madagascar"), ("Q1027", "Mauritius"), ("Q1042", "Seychelles"), ("Q970", "Comoros")]),
          ("Q142", "Réunion", (-21.45, -20.85, 55.2, 55.9)), ("Q142", "Mayotte", (-13.05, -12.6, 44.95, 45.35)),
          # Oceania
          *((q, c, WORLD_BOX) for q, c in [("Q408", "Australia"), ("Q664", "New Zealand"), ("Q712", "Fiji"), ("Q691", "Papua New Guinea"), ("Q683", "Samoa"),
            ("Q678", "Tonga"), ("Q686", "Vanuatu"), ("Q685", "Solomon Islands"), ("Q710", "Kiribati"), ("Q702", "Micronesia"), ("Q709", "Marshall Islands"),
            ("Q695", "Palau"), ("Q697", "Nauru"), ("Q672", "Tuvalu"), ("Q26988", "Cook Islands"), ("Q34020", "Niue")]),
          ("Q142", "French Polynesia", (-28, -7, -155, -134)), ("Q142", "New Caledonia", (-23, -19, 163, 169)), ("Q30", "Guam", (13.2, 13.7, 144.6, 145.0)),
          ("Q30", "American Samoa", (-14.6, -14.1, -171, -168)), ("Q30", "Northern Mariana Islands", (14.0, 20.6, 144.8, 146.1))]
WIKIDATA_Q = """SELECT ?b ?bLabel ?coord (SAMPLE(?townLabel) AS ?town) (SAMPLE(?regLabel) AS ?region) WHERE {
  ?b wdt:P31/wdt:P279* wd:Q40080; wdt:P17 wd:%s; wdt:P625 ?coord.
  OPTIONAL { ?b wdt:P131 ?t. ?t rdfs:label ?townLabel. FILTER(LANG(?townLabel) IN ("en", "es", "pt", "fr", "nl")) }
  OPTIONAL { ?b wdt:P131+ ?reg. ?reg wdt:P31/wdt:P279* wd:Q10864048. ?reg rdfs:label ?regLabel. FILTER(LANG(?regLabel) IN ("en", "es", "pt", "fr", "nl")) }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul,fr,es,pt,it,el,de,nl,hr,sv,no,da,fi,pl". ?b rdfs:label ?bLabel. }
} GROUP BY ?b ?bLabel ?coord"""
NOT_BEACH = re.compile(r"(?i)^(salar|salina|laguna|lago|lake|reservoir|embalse)\b")
POINT_RE = re.compile(r"Point\(([-\d.eE]+) ([-\d.eE]+)\)")


def european_turkey(lat: float, lon: float) -> bool:
    # East Thrace: west of the Bosphorus, and north-west of the Dardanelles line.
    if lat >= 40.75:
        return lon <= 29.0
    return (lat - 40.03) * 0.52 - (lon - 26.18) * 0.39 > 0


async def wikidata_beaches(qid: str, country: str, box: tuple = (27, 72, -32, 45)) -> list[dict]:
    async with httpx.AsyncClient(timeout=120, headers={**OSM_HEADERS, "Accept": "application/sparql-results+json"}) as client:
        r = await client.get("https://query.wikidata.org/sparql", params={"query": WIKIDATA_Q % qid, "format": "json"})
    r.raise_for_status()
    out = []
    for x in r.json()["results"]["bindings"]:
        m = POINT_RE.match(x["coord"]["value"])
        name = x["bLabel"]["value"].strip()
        if not m or re.fullmatch(r"Q\d+", name) or name.lower() in GENERIC_BEACH or "naturist" in name.lower() or NOT_BEACH.match(name):
            continue
        lon, lat = float(m.group(1)), float(m.group(2))
        if not (box[0] <= lat <= box[1] and box[2] <= lon <= box[3]) or (qid == "Q43" and european_turkey(lat, lon) != (box[3] < 30)):
            continue
        out.append({"name": name, "area": osm_area(x.get("town", {}).get("value"), x.get("region", {}).get("value"), country), "lat": lat, "lon": lon})
    return out


async def is_known_beach(row: dict) -> bool:
    near = await db.beaches.find({"lat": {"$gt": row["lat"] - 0.03, "$lt": row["lat"] + 0.03}, "lon": {"$gt": row["lon"] - 0.045, "$lt": row["lon"] + 0.045}},
                                 {"_id": 0, "name": 1, "lat": 1, "lon": 1}).to_list(100)
    key = slugify(row["name"])
    return any(km_between((row["lat"], row["lon"]), (d["lat"], d["lon"])) < (3 if slugify(d["name"]) == key else 0.3) for d in near)


async def seed_europe() -> None:
    state = await db.seed_runs.find_one({"run": EUROPE_RUN}) or {}
    for i in range(state.get("next", 0), len(EUROPE)):
        qid, country, *box = EUROPE[i]
        rows = None
        for attempt in range(5):
            try:
                rows = await wikidata_beaches(qid, country, *box)
                break
            except (httpx.HTTPError, ValueError, KeyError) as exc:
                logger.info("europe seed %s: %s", country, exc)
                await asyncio.sleep(60 * (attempt + 1))
        if rows is None:
            logger.warning("europe seed stopped at %s; resumes on next start", country)
            return
        fresh = [x for x in rows if not await is_known_beach(x)]
        await remember_beaches(fresh, auto_photos=True)
        await db.seed_runs.update_one({"run": EUROPE_RUN}, {"$set": {"run": EUROPE_RUN, "next": i + 1, "updated_at": now_iso()},
                                                             "$inc": {"count": len(fresh)}}, upsert=True)
        logger.info("europe seed %s: %d new of %d", country, len(fresh), len(rows))
        await asyncio.sleep(5)


ANTARCTIC_Q = """SELECT ?b ?bLabel ?coord WHERE {
  ?b wdt:P31/wdt:P279* wd:Q40080; wdt:P625 ?coord; p:P625/psv:P625/wikibase:geoLatitude ?lat. FILTER(?lat < -60)
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul,es,fr,de,ru,bg". }
}"""


async def seed_antarctica() -> None:
    run = "antarctica-wikidata-2026-12"
    if await db.seed_runs.find_one({"run": run, "done": True}):
        return
    for attempt in range(5):
        try:
            async with httpx.AsyncClient(timeout=120, headers={**OSM_HEADERS, "Accept": "application/sparql-results+json"}) as client:
                r = await client.get("https://query.wikidata.org/sparql", params={"query": ANTARCTIC_Q, "format": "json"})
            r.raise_for_status()
            break
        except httpx.HTTPError as exc:
            logger.info("antarctica seed: %s", exc)
            await asyncio.sleep(60 * (attempt + 1))
    else:
        return
    rows, seen = [], set()
    for x in r.json()["results"]["bindings"]:
        m = POINT_RE.match(x["coord"]["value"])
        name = x["bLabel"]["value"].strip()
        if not m or re.fullmatch(r"Q\d+", name) or name.lower() in GENERIC_BEACH or name.lower() in seen:
            continue
        seen.add(name.lower())
        rows.append({"name": name, "area": "Antarctica", "lat": float(m.group(2)), "lon": float(m.group(1))})
    fresh = [x for x in rows if not await is_known_beach(x)]
    await remember_beaches(fresh, auto_photos=True)
    await db.seed_runs.update_one({"run": run}, {"$set": {"run": run, "done": True, "count": len(fresh), "updated_at": now_iso()}}, upsert=True)
    logger.info("antarctica seed: %d new of %d", len(fresh), len(rows))


async def fill_place_slugs() -> None:
    async for d in db.beaches.find({"country_slug": {"$exists": False}}, {"_id": 0, "slug": 1, "area": 1}):
        await db.beaches.update_one({"slug": d["slug"]}, {"$set": place_slugs(d.get("area", ""))})


async def seed_famous_beaches() -> None:
    await fill_place_slugs()
    await seed_coasts()
    spawn(access_sweep())
    for job in (seed_europe(), seed_boxes(ASIA_LANE), seed_boxes(PACIFIC_LANE), seed_boxes(AFRICA_LANE), seed_boxes(RUSSIA_LANE),
                seed_boxes(POLAR_LANE), seed_boxes(BALTIC_LANE), seed_boxes(NORTH_LANE), seed_boxes(AFRICA_LAKES), seed_antarctica(),
                seed_boxes(), lakes_osm_import(), bulk_osm_import()):
        await run_quietly(job)
    if await db.beaches.count_documents({}) >= len(FAMOUS_BEACHES) // 2:
        return
    for q, must, *area in FAMOUS_BEACHES:
        try:
            rows = [r for r in await find_beaches(q) if must in slugify(r["name"]).replace("-", " ") and "naturist" not in r["name"].lower()
                    and (not area or area[0] in r["area"].lower())]
            if rows:
                await remember_beaches(rows[:1])
        except Exception as exc:
            logger.info("beach seed %s: %s", q, exc)
        await asyncio.sleep(1.1)


BEACH_FIELDS = {"_id": 0, "slug": 1, "name": 1, "area": 1, "views": 1, "lat": 1, "lon": 1, "inland": 1}
PLACES_CACHE: dict = {}


@api.get("/beach-pages")
async def beach_pages(country: str = Query(default="", max_length=80), region: str = Query(default="", max_length=80)):
    if country:
        country = country_alias(country)
        q = {"country_slug": country, **({"region_slug": region} if region else {}), "naturist": {"$ne": True}}
        return {"items": await db.beaches.find(q, BEACH_FIELDS).sort("name", 1).limit(8000).to_list(8000)}
    popular = await db.beaches.find({"views": {"$gt": 0}, "naturist": {"$ne": True}}, BEACH_FIELDS).sort("views", -1).limit(6).to_list(6)
    hour = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H")
    if hour not in PLACES_CACHE:
        rows = await db.beaches.aggregate([{"$match": {"naturist": {"$ne": True}}}, {"$group": {"_id": {"c": "$country_slug", "r": "$region_slug"}, "n": {"$sum": 1}, "area": {"$first": "$area"}}}]).to_list(20000)
        countries: dict = {}
        for g in rows:
            parts = [x.strip() for x in (g["area"] or "").split(",") if x.strip()]
            c = countries.setdefault(g["_id"]["c"] or "", {"name": parts[-1] if parts else "elsewhere", "slug": g["_id"]["c"] or "", "count": 0, "regions": []})
            c["count"] += g["n"]
            if g["_id"]["r"]:
                c["regions"].append({"name": parts[-2], "slug": g["_id"]["r"], "count": g["n"]})
        for c in countries.values():
            c["regions"].sort(key=lambda x: x["name"])
            c.update(country_status(c["name"]))
        PLACES_CACHE.clear()
        PLACES_CACHE[hour] = sorted(countries.values(), key=lambda c: c["name"])
    places = PLACES_CACHE[hour]
    return {"items": [], "popular": popular, "countries": places, "total": sum(c["count"] for c in places), "without": without_beaches({c["name"] for c in places})}


@api.get("/beach-pins")
async def beach_pins(grid: float = Query(default=1.0, ge=0.001, le=5), s: float = Query(default=-90, ge=-90, le=90), n: float = Query(default=90, ge=-90, le=90),
                     w: float = Query(default=-180, ge=-540, le=540), e: float = Query(default=180, ge=-540, le=540)):
    lon = {"$gte": w, "$lte": e} if e - w < 360 and -180 <= w and e <= 180 else None
    if lon is None and e - w < 360:
        w, e = ((w + 180) % 360) - 180, ((e + 180) % 360) - 180
        lon = {"$gte": w, "$lte": e} if w <= e else None
        wrap = None if lon else {"$or": [{"lon": {"$gte": w}}, {"lon": {"$lte": e}}]}
    else:
        wrap = None
    match = {"lat": {"$gte": s, "$lte": n}, **({"lon": lon} if lon else {}), **(wrap or {}), "naturist": {"$ne": True}}
    pins = await db.beaches.aggregate([
        {"$match": match},
        {"$sort": {"unnamed": 1, "views": -1}},
        {"$group": {"_id": {"a": {"$floor": {"$divide": ["$lat", grid]}}, "o": {"$floor": {"$divide": ["$lon", grid]}}},
                    "slug": {"$first": "$slug"}, "name": {"$first": "$name"}, "area": {"$first": "$area"}, "lat": {"$first": "$lat"}, "lon": {"$first": "$lon"}, "n": {"$sum": 1}}},
        {"$project": {"_id": 0, "slug": 1, "name": 1, "area": 1, "lat": 1, "lon": 1, "n": 1}}, {"$limit": 2500}], allowDiskUse=True).to_list(2500)
    return {"items": pins, "total": sum(p["n"] for p in pins)}


@api.post("/beach-pages/{slug}/view")
async def count_beach_view(slug: str):
    r = await db.beaches.update_one({"slug": slug}, {"$inc": {"views": 1}})
    return {"ok": bool(r.matched_count)}


def beach_photo(b: dict) -> Optional[str]:
    here = (b["lat"], b["lon"])
    near = min(LOCATED, key=lambda x: km_between(here, (x["lat"], x["lon"])), default=None)
    return near["url"] if near and km_between(here, (near["lat"], near["lon"])) <= 40 else None


@api.get("/share/beach/{slug}")
async def share_beach(slug: str, request: Request):
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0})
    host = (request.headers.get("x-forwarded-host") or request.headers.get("host") or "tide.cool").split(",")[0].strip()
    site = f"https://{host}"
    if not b:
        return Response(status_code=302, headers={"Location": f"{site}/beaches"})
    esc = lambda t: html.escape(t, quote=True)
    town = b["area"].split(",")[0] if b.get("area") else ""
    title = f"{b['name']} tide times today{f' · {town}' if town else ''} · Tide"
    desc = f"Tide times for {b['name']}{', ' + b['area'] if b.get('area') else ''}: high and low tides, sunrise and sunset, sea temperature, waves and the best time to swim."
    page = f"{site}/beach/{slug}"
    img = beach_photo(b) or "https://images.unsplash.com/photo-1508624217470-5ef0f947d8be?auto=format&fit=crop&w=1200&h=630&q=80"
    if img.startswith("/"):
        img = site + img
    body = f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}"><link rel="canonical" href="{esc(page)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="Tide"><meta property="og:url" content="{esc(page)}">
<meta property="og:title" content="{esc(title)}"><meta property="og:description" content="{esc(desc)}"><meta property="og:image" content="{esc(img)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="{esc(title)}"><meta name="twitter:description" content="{esc(desc)}"><meta name="twitter:image" content="{esc(img)}">
<meta http-equiv="refresh" content="0; url={esc(page)}"></head>
<body style="background:#070F18;color:#C9DCEC;font-family:sans-serif"><p><a href="{esc(page)}" style="color:#7DD3FC">{esc(b['name'])} tide times on Tide</a></p>
<script>location.replace({json.dumps(page)})</script></body></html>"""
    return Response(content=body, media_type="text/html")


@api.get("/beach-pages/{slug}")
async def beach_page(slug: str):
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0})
    if not b:
        raise HTTPException(404, "We couldn't find that beach")
    here = (b["lat"], b["lon"])
    photos = sorted(((km_between(here, (x["lat"], x["lon"])), x) for x in LOCATED), key=lambda t: t[0])
    reach = 1.5 if b.get("naturist") else 40
    picked = [{**{k: x[k] for k in SCENE_KEYS if x.get(k) is not None}, "km": round(d, 1)} for d, x in photos if d <= reach][:8]
    ups = await db.coastal_photos.find({"is_deleted": False, "lat": {"$gte": b["lat"] - 0.36, "$lte": b["lat"] + 0.36}}, {"_id": 0}).limit(200).to_list(200)
    ups = [p for p in ups if p.get("lon") is not None and km_between(here, (p["lat"], p["lon"])) <= 40][:8]
    owners = {u["user_id"]: u async for u in db.users.find({"user_id": {"$in": [p["owner_id"] for p in ups]}}, {"_id": 0, "user_id": 1, "name": 1, "handle": 1})}
    async def conds():
        async with httpx.AsyncClient(timeout=8) as client:
            return await cached_conditions(client, b["lat"], b["lon"])
    async def tide_check():
        if "tide_ok" in b or b.get("inland"):
            return
        try:
            sea = await asyncio.wait_for(nearest_sea(b["lat"], b["lon"]), 8)
        except asyncio.TimeoutError:
            return
        if sea is False:
            return
        if sea is None:
            c = await conds()
            if not c or c.get("water_temp") is not None or c.get("wave_height") is not None:
                return
        b.update(tide_ok=sea is not None, **({} if sea else {"inland": True}))
        await db.beaches.update_one({"slug": slug}, {"$set": {"tide_ok": sea is not None, **({} if sea else {"inland": True})}})
    conditions, _, _ = await asyncio.gather(conds(), photos_for_visit(b) if b.get("photos_version") != PHOTOS_VERSION else asyncio.sleep(0), tide_check())
    slugs = await page_slugs(slug)
    stored, urls = [], set()
    async for d in db.beach_photos.find({"slug": {"$in": slugs}}, {"_id": 0, "photos": 1}):
        for p in d.get("photos", []):
            if p.get("url") and p["url"] not in urls:
                urls.add(p["url"])
                stored.append(p)
    seen = {p["url"] for p in picked}
    own = [{**{k: p[k] for k in SCENE_KEYS if p.get(k) is not None}, "km": round(km_between(here, (p["lat"], p["lon"])), 1)} for p in stored if p["url"] not in seen]
    best = [p for p in own if p.get("quality")]
    photos = (await no_people(best + sorted([p for p in own if not p.get("quality")] + picked, key=lambda p: p["km"])))[:12]
    gallery = [visitor_out(v) async for v in db.visitor_photos.find({"slug": {"$in": slugs}, "status": "approved"}, {"_id": 0}).sort("created_at", -1).limit(12)] + [coastal_out(p, owners.get(p["owner_id"])) for p in ups] + photos
    top = b.get("scenic_best")
    if top is None and not b.get("naturist") and photos:
        spawn(pick_scenic_best(slug, [p["url"] for p in photos if p.get("url")][:4]))
    elif top:
        gallery = sorted(gallery, key=lambda p: p.get("url") != top)
    return {**{k: b[k] for k in ("slug", "name", "area", "lat", "lon")}, "canonical": b.get("duplicate_of") or slug, "inland": bool(b.get("inland")), "unnamed": bool(b.get("unnamed")), "naturist": bool(b.get("naturist")), "conditions": conditions, "safety": swim_safety(conditions, b["lat"]),
            "photos": gallery}


async def beach_gallery(b: dict) -> list[dict]:
    stored = (await db.beach_photos.find_one({"slug": b["slug"]}, {"_id": 0, "photos": 1}) or {}).get("photos", [])
    here = (b["lat"], b["lon"])
    reach = 1.5 if b.get("naturist") else 5
    near = sorted((x for x in LOCATED if km_between(here, (x["lat"], x["lon"])) <= reach), key=lambda x: km_between(here, (x["lat"], x["lon"])))
    ups = await db.coastal_photos.find({"is_deleted": False, "lat": {"$gte": b["lat"] - 0.05, "$lte": b["lat"] + 0.05}}, {"_id": 0}).limit(50).to_list(50)
    shared = [{"url": file_url(p["storage_path"]), "title": p.get("place", "")} for p in ups if p.get("lon") is not None and km_between(here, (p["lat"], p["lon"])) <= reach]
    return shared + await no_people([p for p in stored if p.get("quality")] + near + [p for p in stored if not p.get("quality")])


async def beach_cover(b: dict) -> Optional[dict]:
    return next(iter(await beach_gallery(b)), None)


DAY_CACHE: dict = {}


@api.get("/beach-of-the-day")
async def beach_of_the_day(day: str = Query(pattern=r"^\d{4}-\d{2}-\d{2}$")):
    if day in DAY_CACHE:
        return DAY_CACHE[day]
    saved = await db.beach_of_day.find_one({"day": day}, {"_id": 0})
    if saved:
        DAY_CACHE[day] = {"beach": saved["beach"]}
        return DAY_CACHE[day]
    total = await db.beaches.count_documents({"photo_count": {"$gt": 0}, "naturist": {"$ne": True}})
    if not total:
        return {"beach": None}
    start = int(hashlib.sha256(day.encode()).hexdigest(), 16) % total
    docs = await db.beaches.find({"photo_count": {"$gt": 0}, "naturist": {"$ne": True}}, {"_id": 0, "slug": 1, "name": 1, "area": 1, "lat": 1, "lon": 1}).sort("slug", 1).skip(start).limit(40).to_list(40)
    for b in docs:
        cover = await beach_cover(b)
        if cover:
            result = {"beach": {**b, "photo": {k: cover[k] for k in ("url", "title", "artist", "license") if cover.get(k)}}}
            await db.beach_of_day.update_one({"day": day}, {"$setOnInsert": {"day": day, "beach": result["beach"]}}, upsert=True)
            result = {"beach": (await db.beach_of_day.find_one({"day": day}, {"_id": 0}))["beach"]}
            if len(DAY_CACHE) > 400:
                DAY_CACHE.clear()
            DAY_CACHE[day] = result
            return result
    return {"beach": None}


@api.get("/beach-of-the-day/another")
async def another_beach(exclude: str = Query(default="", max_length=120)):
    for _ in range(8):
        docs = await db.beaches.aggregate([{"$match": {"slug": {"$ne": exclude}, "photo_count": {"$gt": 0}, "naturist": {"$ne": True}}}, {"$sample": {"size": 1}},
                                           {"$project": {"_id": 0, "slug": 1, "name": 1, "area": 1, "lat": 1, "lon": 1}}]).to_list(1)
        if not docs:
            break
        cover = await beach_cover(docs[0])
        if cover:
            return {"beach": {**docs[0], "photo": {k: cover[k] for k in ("url", "title", "artist", "license") if cover.get(k)}}}
    return {"beach": None}


SITEMAP_PAGE = 10000

HTML_CSS = ("body{margin:0;background:#070F18;color:#E6F0F8;font:16px/1.6 system-ui,sans-serif}main{max-width:860px;margin:auto;padding:24px}"
            "a{color:#7DD3FC}h1{font-size:2.2rem;margin:.2em 0}h2{font-size:1.15rem;margin-top:2em;color:#BAE6FD}figure{margin:0}"
            ".g{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:12px}img{width:100%;height:180px;object-fit:cover;border-radius:10px}"
            "figcaption,small{font-size:12px;color:#8BA2B9}ul{padding-left:1.2em}nav{font-size:13px}")


def html_doc(title: str, desc: str, canonical: str, body: str, ld: Optional[list] = None) -> Response:
    lds = "".join('<script type="application/ld+json">' + json.dumps(x, ensure_ascii=False).replace("</", "<\\/") + "</script>" for x in ld or [])
    page = (f'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            f'<title>{escape(title)}</title><meta name="description" content="{escape(desc[:300])}"><link rel="canonical" href="{escape(canonical)}">'
            f'<meta property="og:title" content="{escape(title)}"><meta property="og:description" content="{escape(desc[:300])}"><meta property="og:url" content="{escape(canonical)}">'
            f'<style>{HTML_CSS}</style>{lds}</head><body><main><nav><a href="{HTML_BASE}">all beaches</a> · <a href="{HTML_BASE}/lakes">lakes</a> · '
            f'<a href="{HTML_BASE}/webcams">webcams</a> · <a href="{HTML_BASE}/map">map</a> · <a href="{SITE}/">open Tide</a></nav>{body}<p><small>Data: tides and weather Open-Meteo (CC BY 4.0) · beaches © OpenStreetMap contributors (ODbL) · '
            f'text from Wikipedia (CC BY-SA 4.0) · photos from Wikimedia Commons, credited to each author · <a href="https://tide.cool/">Tide</a></small></p></main></body></html>')
    return Response(content=page, media_type="text/html; charset=utf-8", headers={"Cache-Control": "public, max-age=3600"})


SITE = "https://tide.cool"
HTML_BASE = f"{SITE}/api/html"


@api.get("/html/beach/{slug}")
async def html_beach(slug: str):
    b = await db.beaches.find_one({"slug": slug, "naturist": {"$ne": True}}, {"_id": 0})
    if not b:
        raise HTTPException(404, "We couldn't find that beach")
    here = (b["lat"], b["lon"])
    area = b.get("area") or ""
    country = area.split(",")[-1].strip()
    photos = [p for d in await db.beach_photos.find({"slug": {"$in": await page_slugs(slug)}}, {"_id": 0, "photos": 1}).to_list(50) for p in d.get("photos", [])
              if p.get("url", "").startswith("http") and (p.get("lat") is None or km_between(here, (p["lat"], p["lon"])) <= 5)][:12]
    near = sorted((d for d in await db.beaches.find({**near_box(b["lat"], b["lon"], 15), "naturist": {"$ne": True}, "slug": {"$ne": slug}, "unnamed": {"$ne": True}},
                                                    {"_id": 0, "slug": 1, "name": 1, "lat": 1, "lon": 1}).to_list(200)), key=lambda d: km_between(here, (d["lat"], d["lon"])))[:10]
    water = await water_near(b["lat"], b["lon"])
    wiki = b.get("wiki") or {}
    stories = (b.get("stories") or {}).get("items") or []
    hist = (b.get("history") or {}).get("text") or []
    desc = (wiki.get("summary") or f"{b['name']}, {area}: tide times, sea temperature, weather, water quality, photos and things to do.")
    parts = [f'<nav><a href="{HTML_BASE}">all beaches</a> › <a href="{HTML_BASE}/beaches/{escape(b.get("country_slug") or "")}">{escape(country)}</a></nav>',
             f"<h1>{escape(b['name'])}</h1><p>{escape(area)}</p>",
             f'<p><a href="{SITE}/beach/{escape(slug)}">Open the live page for {escape(b["name"])}</a> with today\'s tide times, sea temperature, waves, weather and webcams.</p>']
    if wiki.get("summary"):
        parts.append(f"<p>{escape(wiki['summary'])}" + (f' <a href="{escape(wiki["url"])}">Wikipedia</a>' if wiki.get("url") else "") + "</p>")
    if b.get("inland"):
        parts.append("<p>This is a lake or river beach, so there are no sea tides here.</p>")
    bw = water.get("bathing")
    if (b.get("summary") or {}).get("text"):
        parts.insert(1, f'<h2>About {escape(b["name"])}</h2><p>{escape(b["summary"]["text"])}' + (f' <small>Summarised from <a href="{escape(b["summary"]["url"])}">Wikipedia</a></small>' if b["summary"].get("url") else " <small>Written from map data</small>") + "</p>")
    parts.append("<h2>Water quality and sewage</h2><p>" + escape(
        (f"Official rating {bw.get('year') or ''}: {bw['cls']} ({bw['name']}, {bw['source']}). " if bw and bw.get("cls") else "No official water-quality rating nearby. ")
        + (f"{len(water['spilling'])} storm overflows within {water['km']} km were spilling when this page was made." if water["spilling"] else "")) + "</p>")
    nat = await db.beach_nature.find_one({"slug": slug}, {"_id": 0}) or {}
    for key, head in (("animals", "Wildlife"), ("plants", "Plants")):
        if nat.get(key):
            parts.append(f"<h2>{head} seen at {escape(b['name'])}</h2><ul>" + "".join(
                f'<li><a href="{escape(x["url"])}">{escape(x["name"])}</a> <i>{escape(x["latin"])}</i> · {x["count"]} sightings</li>' for x in nat[key]) + "</ul>")
    if stories:
        parts.append("<h2>Stories</h2>" + "".join(f"<h3>{escape(x.get('title') or '')}{' (' + escape(str(x['year'])) + ')' if x.get('year') else ''}</h3><p>{escape(x.get('text') or '')}"
                                               + (f' <a href="{escape(x["url"])}">source</a>' if x.get("url") else "") + "</p>" for x in stories[:6]))
    if hist:
        parts.append("<h2>History</h2>" + "".join(f"<p>{escape(t)}</p>" for t in hist[:3]))
    ld = [{"@context": "https://schema.org", "@type": "Beach", "name": b["name"], "address": area, "url": f"{SITE}/beach/{slug}",
           "geo": {"@type": "GeoCoordinates", "latitude": b["lat"], "longitude": b["lon"]}}]
    if photos:
        figs = []
        for p in photos:
            credit = sitemap_credit(p)
            title = sitemap_title(p, b)
            figs.append(f'<figure><img src="{escape(p["url"])}" alt="{escape(title)}" loading="lazy"><figcaption>{escape(title)} · {escape(credit)}</figcaption></figure>')
            lic = re.search(r"https://[^<]+", sitemap_license(p))
            ld.append({"@context": "https://schema.org", "@type": "ImageObject", "contentUrl": p["url"], "name": title, "copyrightNotice": credit,
                       "creditText": p.get("artist") or "Wikimedia Commons contributor", **({"license": lic.group(0)} if lic else {}),
                       **({"creator": {"@type": "Person", "name": p["artist"]}} if p.get("artist") else {}), **({"acquireLicensePage": p["page"]} if p.get("page") else {})})
        parts.append(f"<h2>Photos of {escape(b['name'])}</h2><div class=g>{''.join(figs)}</div>")
    if near:
        parts.append("<h2>Beaches nearby</h2><ul>" + "".join(f'<li><a href="{HTML_BASE}/beach/{escape(d["slug"])}">{escape(d["name"])}</a> · {km_between(here, (d["lat"], d["lon"])):.1f} km</li>' for d in near) + "</ul>")
    parts.append(f"<p><small>Location {b['lat']:.4f}, {b['lon']:.4f}</small></p>")
    return html_doc(f"{b['name']}, {country} · beach guide · Tide", desc, f"{SITE}/beach/{b.get('duplicate_of') or slug}", "".join(parts), ld)


@api.get("/html/beaches/{country}")
async def html_country(country: str):
    docs = await db.beaches.find({"country_slug": country, "naturist": {"$ne": True}}, {"_id": 0, "slug": 1, "name": 1, "area": 1}).sort("name", 1).to_list(40000)
    if not docs:
        raise HTTPException(404, "We couldn't find that country")
    name = docs[0]["area"].split(",")[-1].strip()
    items = "".join(f'<li><a href="{HTML_BASE}/beach/{escape(d["slug"])}">{escape(d["name"])}</a> · {escape(", ".join(d["area"].split(",")[:-1]).strip())}</li>' for d in docs)
    return html_doc(f"Beaches in {name} · Tide", f"All {len(docs):,} beaches in {name} on Tide, with tide times, sea temperature, water quality and photos.",
                    f"{SITE}/beaches/{country}", f'<nav><a href="{HTML_BASE}">all beaches</a></nav><h1>Beaches in {escape(name)}</h1><p>{len(docs):,} beaches. '
                    f'<a href="{SITE}/beaches/{escape(country)}">Open the live list</a>.</p><ul>{items}</ul>')


@api.get("/html")
async def html_index():
    rows = await db.beaches.aggregate([{"$match": {"naturist": {"$ne": True}}}, {"$group": {"_id": "$country_slug", "n": {"$sum": 1}, "area": {"$first": "$area"}}}, {"$sort": {"_id": 1}}]).to_list(400)
    items = "".join(f'<li><a href="{HTML_BASE}/beaches/{escape(r["_id"])}">{escape((r.get("area") or "").split(",")[-1].strip())}</a> · {r["n"]:,} beaches</li>' for r in rows if r["_id"])
    return html_doc("Every beach in the world · Tide", "Tide's guide to beaches worldwide: tide times, sea temperature, water quality, stories and photos for every beach.",
                    f"{SITE}/beaches", f'<h1>Beaches of the world</h1><p><a href="{SITE}/">Open Tide</a></p><ul>{items}</ul>')


@api.get("/html/lakes")
async def html_lakes():
    items = "".join(f'<li><a href="{HTML_BASE}/lakes/{slug}">{escape(name)}</a> · {km2:,} km²</li>' for name, slug, *_, km2 in BIG_LAKES)
    return html_doc("Great lakes and their beaches · Tide", "The world's great lakes on Tide, each with a list of every beach on its shores.",
                    f"{SITE}/lakes", f"<h1>Great lakes</h1><ul>{items}</ul><p>Every other lake and river beach is listed in its country: <a href=\"{HTML_BASE}\">all beaches</a>.</p>")


@api.get("/html/lakes/{slug}")
async def html_lake(slug: str):
    d = await lake_beaches(slug)
    items = "".join(f'<li><a href="{HTML_BASE}/beach/{escape(x["slug"])}">{escape(x["name"])}</a> · {escape(x.get("area") or "")}</li>' for x in d["items"])
    return html_doc(f"Beaches on {d['name']} · Tide", f"All {len(d['items']):,} beaches on {d['name']} ({d['km2']:,} km²), with water temperature, weather and photos.",
                    f"{SITE}/lakes/{slug}", f"<h1>Beaches on {escape(d['name'])}</h1><p>{len(d['items']):,} beaches · {d['km2']:,} km². "
                    f"<a href=\"{SITE}/lakes/{escape(slug)}\">Open the live page</a>.</p><ul>{items}</ul>")


@api.get("/html/webcams")
async def html_webcams():
    rows = (await db.cache.find_one({"_id": "cam-sitemap"}) or {}).get("rows") or []
    items = "".join(f'<li><a href="{HTML_BASE}/beach/{escape(r["slug"])}">{escape(r["beach"])}</a> · live webcam: {escape(r["title"])} ({escape(r["place"])})</li>' for r in rows)
    return html_doc("Live beach webcams · Tide", f"{len(rows):,} beaches around the world with a live webcam, plus sunrise and sunset cams.",
                    f"{SITE}/cams", f'<h1>Live beach webcams</h1><p><a href="{SITE}/cams">Watch the live cams</a> · <a href="{SITE}/sunrise-cams">sunrise cams</a> · '
                    f'<a href="{SITE}/sunset-cams">sunset cams</a></p><ul>{items}</ul><p><small>Webcams provided by windy.com</small></p>')


@api.get("/html/map")
async def html_map():
    rows = await db.beaches.aggregate([{"$match": {"naturist": {"$ne": True}, "country_slug": {"$nin": [None, ""]}}},
                                       {"$group": {"_id": "$country_slug", "lat": {"$avg": "$lat"}, "lon": {"$avg": "$lon"}, "n": {"$sum": 1}, "area": {"$first": "$area"}}}, {"$sort": {"_id": 1}}]).to_list(500)
    items = "".join(f'<li>{escape((r.get("area") or "").split(",")[-1].strip())}: <a href="{SITE}/map?lat={r["lat"]:.3f}&amp;lon={r["lon"]:.3f}&amp;z=6">map of {r["n"]:,} beaches</a> · '
                    f'<a href="{HTML_BASE}/beaches/{escape(r["_id"])}">list</a></li>' for r in rows)
    return html_doc("World map of beaches · Tide", "Tide's world map of every beach, with photo, webcam, shipwreck, wildlife, swell and sea-temperature layers, zoomed to each country.",
                    f"{SITE}/map", f'<h1>World map of beaches</h1><p><a href="{SITE}/map">Open the world map</a></p><ul>{items}</ul>')


@api.get("/sitemap-html.xml")
async def html_sitemap(page: int = Query(default=1, ge=1, le=200)):
    docs = await db.beaches.find({"naturist": {"$ne": True}}, {"_id": 0, "slug": 1}).sort("slug", 1).skip((page - 1) * SITEMAP_PAGE).limit(SITEMAP_PAGE).to_list(SITEMAP_PAGE)
    urls = []
    if page == 1:
        urls.append(f"<url><loc>{HTML_BASE}</loc><changefreq>weekly</changefreq></url>")
        urls += [f"<url><loc>{HTML_BASE}/{p}</loc><changefreq>weekly</changefreq></url>" for p in ("lakes", "webcams", "map")]
        urls += [f"<url><loc>{HTML_BASE}/lakes/{slug}</loc><changefreq>weekly</changefreq></url>" for _, slug, *_ in BIG_LAKES]
        urls += [f"<url><loc>{HTML_BASE}/beaches/{c}</loc><changefreq>weekly</changefreq></url>" for c in sorted(x for x in await db.beaches.distinct("country_slug") if x)]
    urls += [f"<url><loc>{HTML_BASE}/beach/{xml_escape(d['slug'])}</loc><changefreq>weekly</changefreq></url>" for d in docs]
    return Response(content='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + "".join(urls) + "</urlset>", media_type="application/xml")




def sitemap_title(x: dict, d: dict) -> str:
    t = re.sub(r"^File:|\.(jpe?g|png|webp|tiff?)$", "", x.get("title") or "", flags=re.I).replace("_", " ").strip()
    return (t or d.get("name") or "beach photo")[:150]


def sitemap_credit(x: dict) -> str:
    lic = x.get("license") or ""
    who = x.get("artist") or "Wikimedia Commons contributor"
    return (f"Public domain, by {who}" if re.search(r"public domain|^pd|cc0", lic, re.I) else f"© {who}{', ' + lic if lic else ''}, via Wikimedia Commons")[:200]


def sitemap_license(x: dict) -> str:
    m = re.match(r"CC[ -](BY(?:-SA|-ND|-NC|-NC-SA|-NC-ND)?)[ -]?(\d\.\d)?", x.get("license") or "", re.I)
    return f"<image:license>https://creativecommons.org/licenses/{m.group(1).lower()}/{m.group(2) or '4.0'}/</image:license>" if m else ""


SITEMAP_NS = ('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
              'xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">')


def xml_comment(t: str) -> str:
    return "<!-- " + re.sub(r"-{2,}", "-", t).strip("-") + " -->"


def xml_resp(body: str) -> Response:
    return Response(content=body, media_type="application/xml", headers={"Cache-Control": "public, max-age=21600"})


async def beach_entries(docs: list, html: bool = False) -> list:
    pics: dict = {}
    if docs and not html:
        async for p in db.beach_photos.find({"slug": {"$in": [d["slug"] for d in docs]}, "photos.0": {"$exists": True}},
                                            {"_id": 0, "slug": 1, "photos.url": 1, "photos.lat": 1, "photos.lon": 1, "photos.title": 1, "photos.artist": 1, "photos.license": 1}):
            pics[p["slug"]] = p["photos"]
    curated: dict = {}
    for x in LOCATED:
        curated.setdefault((int(x["lat"] * 20), int(x["lon"] * 20)), []).append(x)
    out = []
    for d in docs:
        place = f"{d['name']}, {d.get('area') or ''}".strip(", ")
        kind = "lake or river beach" if d.get("inland") else "beach"
        if html:
            out.append(f"{xml_comment(f'{place} ({kind}): plain HTML guide')}<url><loc>{HTML_BASE}/beach/{xml_escape(d['slug'])}</loc><changefreq>weekly</changefreq></url>")
            continue
        imgs = [x for x in pics.get(d["slug"], []) if x.get("url", "").startswith("http") and
                (x.get("lat") is None or km_between((d["lat"], d["lon"]), (x["lat"], x["lon"])) <= 5)]
        have = {x["url"] for x in imgs}
        ci, cj = int(d["lat"] * 20), int(d["lon"] * 20)
        imgs += [x for di in (-1, 0, 1) for dj in (-2, -1, 0, 1, 2) for x in curated.get((ci + di, cj + dj), [])
                 if x["url"] not in have and km_between((d["lat"], d["lon"]), (x["lat"], x["lon"])) <= 5]
        tags = "".join(f"<image:image><image:loc>{xml_escape(x['url'])}</image:loc><image:title>{xml_escape((sitemap_title(x, d) + ' at ' + place)[:200])}</image:title>"
                       f"<image:caption>{xml_escape(f'Photo of {place}. {sitemap_credit(x)}'[:300])}</image:caption>{sitemap_license(x)}</image:image>" for x in imgs[:1000])
        note = f"{place} ({kind}, {d['lat']:.4f}, {d['lon']:.4f}): tide times, sea temperature, water quality, wildlife, stories" + (f", {len(imgs[:1000])} photo{'' if len(imgs) == 1 else 's'}" if imgs else "")
        out.append(f"{xml_comment(note)}<url><loc>{SITE}/beach/{xml_escape(d['slug'])}</loc><changefreq>daily</changefreq><priority>0.7</priority>{tags}</url>")
    return out


async def sitemap_countries() -> list:
    return await db.beaches.aggregate([{"$match": {"naturist": {"$ne": True}, "country_slug": {"$nin": [None, ""]}}},
                                       {"$group": {"_id": "$country_slug", "n": {"$sum": 1}, "area": {"$first": "$area"}}}, {"$sort": {"_id": 1}}]).to_list(500)


def html_note(c: dict) -> str:
    return f"{(c.get('area') or '').split(',')[-1].strip()}: plain HTML pages for {c['n']:,} beaches"


@api.get("/sitemaps/html.xml")
async def html_pages_sitemap():
    def u(path: str, what: str) -> str:
        return f"{xml_comment(what)}<url><loc>{HTML_BASE}{path}</loc><changefreq>weekly</changefreq></url>"
    urls = [u("", "every beach in the world by country"), u("/lakes", "great lakes"), u("/webcams", "live beach webcams"), u("/map", "world map by country")]
    urls += [u(f"/lakes/{slug}", f"beaches on {name}") for name, slug, *_ in BIG_LAKES]
    urls += [u(f"/beaches/{c['_id']}", f"beaches in {(c.get('area') or '').split(',')[-1].strip()}") for c in await sitemap_countries()]
    return xml_resp(SITEMAP_NS + xml_comment("plain HTML versions of Tide pages, readable without JavaScript") + "".join(urls) + "</urlset>")


@api.get("/sitemaps/html-beaches-{country}.xml")
async def html_beaches_sitemap(country: str):
    docs = await db.beaches.find({"country_slug": country, "naturist": {"$ne": True}}, {"_id": 0, "slug": 1, "name": 1, "area": 1}).sort("slug", 1).to_list(50000)
    if not docs:
        raise HTTPException(404, "No beaches for that country")
    urls = [f"{xml_comment(d['name'] + ', ' + (d.get('area') or ''))}<url><loc>{HTML_BASE}/beach/{xml_escape(d['slug'])}</loc><changefreq>weekly</changefreq></url>" for d in docs]
    return xml_resp(SITEMAP_NS + xml_comment(f"plain HTML beach pages in {docs[0]['area'].split(',')[-1].strip()}") + "".join(urls) + "</urlset>")


def lc_note(c: dict) -> str:
    return f"{(c.get('area') or '').split(',')[-1].strip()}: {c['n']:,} lake and river beaches"


@api.get("/sitemap-index.xml")
async def sitemap_index():
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    countries = await sitemap_countries()
    items = [xml_comment("Tide sitemap index: every beach on tide.cool, grouped by country, with photos"),
             f"{xml_comment('every public page: home, map, lists, webcams, collections, stories')}<sitemap><loc>{SITE}/api/sitemaps/site.xml</loc><lastmod>{today}</lastmod></sitemap>",
             f"{xml_comment('countries and regions')}<sitemap><loc>{SITE}/api/sitemaps/places.xml</loc><lastmod>{today}</lastmod></sitemap>",
             f"{xml_comment('great lakes, each with a page of its beaches')}<sitemap><loc>{SITE}/api/sitemaps/lakes.xml</loc><lastmod>{today}</lastmod></sitemap>",
             *(f"{xml_comment(lc_note(c))}<sitemap><loc>{SITE}/api/sitemaps/lake-beaches-{c['_id']}.xml</loc><lastmod>{today}</lastmod></sitemap>" for c in await lake_countries()),
             f"{xml_comment('live webcams and the beach pages that show them')}<sitemap><loc>{SITE}/api/sitemaps/webcams.xml</loc><lastmod>{today}</lastmod></sitemap>",
             f"{xml_comment('world map and the map of each country')}<sitemap><loc>{SITE}/api/sitemaps/maps.xml</loc><lastmod>{today}</lastmod></sitemap>",
             ]
    for c in await sitemap_countries():
        name = (c.get("area") or "").split(",")[-1].strip()
        note = xml_comment(f"{name}: {c['n']:,} beach pages with photos")
        items.append(f"{note}<sitemap><loc>{SITE}/api/sitemaps/beaches-{c['_id']}.xml</loc><lastmod>{today}</lastmod></sitemap>")
    return xml_resp('<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + "".join(items) + "</sitemapindex>")


SITE_PAGES = (
    ("/", "daily", "1.0", "Tide home: beach of the day, live tide times, sea temperatures, leagues of the warmest, cleanest, most polluted and most beautiful beaches"),
    ("/map", "daily", "0.9", "coastal map of every beach worldwide with photos, webcams, dog-friendly, accessible, lifeguard, shipwreck, shark, sewage and sea-temperature layers"),
    ("/beaches", "daily", "0.8", "beach list: every country and region with beaches on Tide"),
    ("/sitemap", "weekly", "0.5", "site map: a readable list of every country, region and beach on Tide"),
    ("/stories", "daily", "0.6", "story of the day archive: true beach stories and history from around the world"),
    ("/species", "weekly", "0.6", "species search: find which beaches an animal or plant has been seen at"),
    *((f"/lakes/{l[1]}", "weekly", "0.5", f"beaches on {l[0]}") for l in BIG_LAKES),
    ("/tidal-walks", "weekly", "0.6", "tidal walks: walks to islands and causeways you can only reach at low tide"),
    ("/cams", "hourly", "0.6", "live beach webcams from around the world"),
    ("/sunset-cams", "hourly", "0.5", "live webcams on beaches where the sun is setting right now"),
    ("/surf-schools", "daily", "0.5", "surf schools by country, with lesson times, prices and board hire"),
    ("/sunrise-cams", "hourly", "0.5", "live webcams on beaches where the sun is rising right now"),
    ("/privacy", "yearly", "0.2", "privacy policy for Tide"),
    ("/data-deletion", "yearly", "0.2", "how to delete your Tide account and data"),
)


@api.get("/sitemaps/lakes.xml")
async def lakes_sitemap():
    urls = [f"{xml_comment(f'{name}: lake page listing every beach on its shores')}<url><loc>{SITE}/lakes/{slug}</loc><changefreq>weekly</changefreq><priority>0.6</priority></url>"
            for name, slug, *_ in BIG_LAKES]
    return xml_resp(SITEMAP_NS + xml_comment(f"{len(BIG_LAKES)} great lakes on Tide, each with a page of its beaches") + "".join(urls) + "</urlset>")


async def lake_countries() -> list:
    return await db.beaches.aggregate([{"$match": {"inland": True, "naturist": {"$ne": True}, "country_slug": {"$nin": [None, ""]}}},
                                       {"$group": {"_id": "$country_slug", "n": {"$sum": 1}, "area": {"$first": "$area"}}}, {"$sort": {"_id": 1}}]).to_list(500)


@api.get("/sitemaps/lake-beaches-{country}.xml")
async def lake_beaches_sitemap(country: str):
    docs = await db.beaches.find({"inland": True, "country_slug": country, "naturist": {"$ne": True}, "duplicate_of": {"$exists": False}}, {"_id": 0, "slug": 1, "name": 1, "area": 1, "lat": 1, "lon": 1, "inland": 1}).sort("slug", 1).to_list(50000)
    if not docs:
        raise HTTPException(404, "No lake beaches for that country")
    name = docs[0]["area"].split(",")[-1].strip()
    return xml_resp(SITEMAP_NS + xml_comment(f"{len(docs):,} lake and river beaches in {name} on Tide") + "".join(await beach_entries(docs)) + "</urlset>")


@api.get("/sitemaps/webcams.xml")
async def webcams_sitemap():
    saved = await db.cache.find_one({"_id": "cam-sitemap"})
    if not saved or saved.get("at", 0) < time.time() - 86400:
        pages = []
        for off in range(0, 1000, 50):
            try:
                pages.append(await windy({"categories": "beach,coast", "sortKey": "popularity", "sortDirection": "desc", "limit": 50, "offset": off,
                                          "include": "images,location,player,urls,categories"}))
            except HTTPException:
                break
        rows, seen = [], set()
        for c in (cam_row(x) for page in pages for x in page):
            if not c or c["lat"] is None or c["id"] in seen:
                continue
            seen.add(c["id"])
            d = 0.05
            near = await db.beaches.find({"lat": {"$gte": c["lat"] - d, "$lte": c["lat"] + d}, "lon": {"$gte": c["lon"] - d * 2, "$lte": c["lon"] + d * 2}, "naturist": {"$ne": True}},
                                         {"_id": 0, "slug": 1, "name": 1, "lat": 1, "lon": 1}).to_list(200)
            if near:
                b = min(near, key=lambda n: km_between((c["lat"], c["lon"]), (n["lat"], n["lon"])))
                rows.append({"slug": b["slug"], "beach": b["name"], "title": c["title"], "place": c.get("place") or "", "preview": c["preview"]})
        if rows:
            saved = {"rows": rows, "at": time.time()}
            await db.cache.update_one({"_id": "cam-sitemap"}, {"$set": saved}, upsert=True)
        saved = saved or {"rows": []}
    by_beach: dict = {}
    for r in saved["rows"]:
        by_beach.setdefault(r["slug"], []).append(r)
    urls = [f"{xml_comment(f'{path}: {what}')}<url><loc>{SITE}{path}</loc><changefreq>hourly</changefreq><priority>0.6</priority></url>"
            for path, _, _, what in SITE_PAGES if "cams" in path]
    for slug, cams in by_beach.items():
        note = xml_comment(f"{cams[0]['beach']}: live webcam{'s' if len(cams) > 1 else ''} " + "; ".join(f"{c['title']} ({c['place']})" for c in cams[:3]))
        imgs = "".join(f"<image:image><image:loc>{html.escape(c['preview'])}</image:loc><image:title>{html.escape('live webcam: ' + c['title'])}</image:title></image:image>" for c in cams[:3] if c.get("preview"))
        urls.append(f"{note}<url><loc>{SITE}/beach/{slug}</loc><changefreq>hourly</changefreq><priority>0.6</priority>{imgs}</url>")
    return xml_resp(SITEMAP_NS + xml_comment(f"live webcams on Tide: {len(by_beach):,} beach pages with a live webcam") + "".join(urls) + "</urlset>")


@api.get("/sitemaps/maps.xml")
async def maps_sitemap():
    urls = [f"{xml_comment('world map of every beach with photo, webcam, shipwreck, wildlife, swell and sea-temperature layers')}<url><loc>{SITE}/map</loc><changefreq>daily</changefreq><priority>0.9</priority></url>"]
    for c in await db.beaches.aggregate([{"$match": {"naturist": {"$ne": True}, "country_slug": {"$nin": [None, ""]}}},
                                         {"$group": {"_id": "$country_slug", "lat": {"$avg": "$lat"}, "lon": {"$avg": "$lon"}, "n": {"$sum": 1}, "area": {"$first": "$area"}}},
                                         {"$sort": {"_id": 1}}]).to_list(500):
        name = (c.get("area") or "").split(",")[-1].strip()
        z = 5 if c["n"] > 2000 else 6
        loc = html.escape(f"{SITE}/map?lat={c['lat']:.3f}&lon={c['lon']:.3f}&z={z}")
        what = f"map of {c['n']:,} beaches in {name}"
        urls.append(f"{xml_comment(what)}<url><loc>{loc}</loc><changefreq>weekly</changefreq><priority>0.4</priority></url>")
    return xml_resp(SITEMAP_NS + xml_comment("Tide world map, and the map zoomed to each country's beaches") + "".join(urls) + "</urlset>")


@api.get("/sitemaps/site.xml")
async def site_sitemap():
    urls = [f"{xml_comment(f'{path}: {what}')}<url><loc>{SITE}{path}</loc><changefreq>{freq}</changefreq><priority>{pri}</priority></url>" for path, freq, pri, what in SITE_PAGES]
    for k, c in COLLECTIONS.items():
        note = xml_comment(f"collection {k}: {c['title']}, {c.get('blurb') or ''}")
        urls.append(f"{note}<url><loc>{SITE}/collections/{k}</loc><changefreq>daily</changefreq><priority>0.6</priority></url>")
    urls.append(f"{xml_comment('tide times by town: the towns people search for most')}<url><loc>{SITE}/tides</loc><changefreq>daily</changefreq><priority>0.7</priority></url>")
    for t in await top_towns():
        urls.append(f"{xml_comment(t['name'] + ', ' + t['country'] + ': tide times today for every beach in town')}<url><loc>{SITE}/tides/{xml_escape(t['slug'])}</loc><changefreq>daily</changefreq><priority>0.7</priority></url>")
    return xml_resp(SITEMAP_NS + xml_comment("every public page on tide.cool; beach, country and region pages are in the per-country sitemaps") + "".join(urls) + "</urlset>")


@api.get("/sitemaps/places.xml")
async def places_sitemap():
    rows = await db.beaches.aggregate([{"$match": {"naturist": {"$ne": True}}}, {"$group": {"_id": {"c": "$country_slug", "r": "$region_slug"}, "n": {"$sum": 1}, "area": {"$first": "$area"}}}]).to_list(20000)
    urls, done = [], set()
    for g in sorted(rows, key=lambda g: (g["_id"].get("c") or "", g["_id"].get("r") or "")):
        c, r = g["_id"].get("c"), g["_id"].get("r")
        if not c:
            continue
        parts = [x.strip() for x in (g.get("area") or "").split(",")]
        if c not in done:
            done.add(c)
            urls.append(f"{xml_comment(f'beaches in {parts[-1]}')}<url><loc>{SITE}/beaches/{c}</loc><changefreq>daily</changefreq><priority>0.6</priority></url>")
            urls.append(f"{xml_comment(f'beaches in {parts[-1]}, plain HTML list')}<url><loc>{HTML_BASE}/beaches/{c}</loc><changefreq>weekly</changefreq></url>")
        if r:
            note = xml_comment(f"beaches in {parts[-2] if len(parts) > 1 else r}, {parts[-1]}: {g['n']:,} beaches")
            urls.append(f"{note}<url><loc>{SITE}/beaches/{c}/{r}</loc><changefreq>daily</changefreq><priority>0.5</priority></url>")
    urls.insert(0, f"{xml_comment('every country with beaches, plain HTML')}<url><loc>{HTML_BASE}</loc><changefreq>weekly</changefreq></url>")
    return xml_resp(SITEMAP_NS + "".join(urls) + "</urlset>")


@api.get("/sitemaps/beaches-{country}.xml")
async def country_beach_sitemap(country: str):
    docs = await db.beaches.find({"country_slug": country, "naturist": {"$ne": True}, "duplicate_of": {"$exists": False}}, {"_id": 0, "slug": 1, "name": 1, "area": 1, "lat": 1, "lon": 1, "inland": 1}).sort("slug", 1).to_list(50000)
    if not docs:
        raise HTTPException(404, "No beaches for that country")
    name = docs[0]["area"].split(",")[-1].strip()
    return xml_resp(SITEMAP_NS + xml_comment(f"{len(docs):,} beaches in {name} on Tide, each with its photos") + "".join(await beach_entries(docs)) + "</urlset>")


@api.get("/sitemaps/html-{country}.xml")
async def country_html_sitemap(country: str):
    docs = await db.beaches.find({"country_slug": country, "naturist": {"$ne": True}}, {"_id": 0, "slug": 1, "name": 1, "area": 1, "inland": 1}).sort("slug", 1).to_list(50000)
    if not docs:
        raise HTTPException(404, "No beaches for that country")
    name = docs[0]["area"].split(",")[-1].strip()
    return xml_resp(SITEMAP_NS + xml_comment(f"plain HTML guides to {len(docs):,} beaches in {name}") + "".join(await beach_entries(docs, html=True)) + "</urlset>")


@api.get("/sitemap-beaches.xml")
async def beach_sitemap(page: int = Query(default=1, ge=1, le=200)):
    docs = await db.beaches.find({"naturist": {"$ne": True}, "duplicate_of": {"$exists": False}}, {"_id": 0, "slug": 1, "name": 1, "area": 1, "lat": 1, "lon": 1, "inland": 1}).sort("slug", 1).skip((page - 1) * SITEMAP_PAGE).limit(SITEMAP_PAGE).to_list(SITEMAP_PAGE)
    return xml_resp(SITEMAP_NS + "".join(await beach_entries(docs)) + "</urlset>")


CONDITIONS_CACHE: dict = {}


def sea_cell(lat: float, lon: float) -> tuple:
    return round(lat * 20) / 20, round(lon * 20) / 20


def slot() -> str:
    now = datetime.now(timezone.utc)
    return f"{now:%Y-%m-%d}T{now.hour}"


async def cached_conditions(client: httpx.AsyncClient, lat: float, lon: float) -> Optional[dict]:
    key = (*sea_cell(lat, lon), slot())
    if key not in CONDITIONS_CACHE:
        found = await once(("cond", *key), lambda: sea_conditions(client, key[0], key[1]))
        if found is None or "saved_at" in found:
            return found
        if len(CONDITIONS_CACHE) > 5000:
            CONDITIONS_CACHE.clear()
        CONDITIONS_CACHE[key] = found
    return CONDITIONS_CACHE[key]


@api.get("/calmest")
async def calmest_beach(slugs: str = Query(min_length=1, max_length=6000)):
    wanted = [x for x in dict.fromkeys(slugs.split(",")) if x][:60]
    docs = await db.beaches.find({"slug": {"$in": wanted}}, {"_id": 0, "slug": 1, "name": 1, "area": 1, "lat": 1, "lon": 1}).to_list(60)
    sem = asyncio.Semaphore(8)
    async with httpx.AsyncClient(timeout=8) as client:
        async def one(d):
            async with sem:
                return d, await cached_conditions(client, d["lat"], d["lon"])
        rows = await asyncio.gather(*(one(d) for d in docs))
    rated = [(d, c) for d, c in rows if c and c.get("wave_height") is not None]
    if not rated:
        return {"beach": None, "checked": len(docs)}
    d, c = min(rated, key=lambda r: r[1]["wave_height"])
    return {"beach": {**d, "wave_height": c["wave_height"], "water_temp": c.get("water_temp"), "rating": swim_rating(c["wave_height"])}, "checked": len(docs)}


TEMPS_CACHE: dict = {}


GRID = 0.5
GRID_PER_RUN = 40
GRID_STALE = timedelta(hours=3)


def grid_key(lat: float, lon: float) -> str:
    return f"{math.floor(lat / GRID) * GRID:.1f},{math.floor(lon / GRID) * GRID:.1f}"


async def refresh_sea_grid() -> None:
    # One marine reading per 0.5° sea area, at most GRID_PER_RUN areas every 10 minutes, to stay within the free forecast quota.
    await asyncio.sleep(60)
    while True:
        try:
            rows = await db.beaches.aggregate([{"$group": {"_id": {"a": {"$floor": {"$divide": ["$lat", GRID]}}, "o": {"$floor": {"$divide": ["$lon", GRID]}}},
                                                           "lat": {"$first": "$lat"}, "lon": {"$first": "$lon"}}}], allowDiskUse=True).to_list(50000)
            have = {d["cell"]: d.get("at", "") async for d in db.sea_grid.find({}, {"_id": 0, "cell": 1, "at": 1})}
            cutoff = (datetime.now(timezone.utc) - GRID_STALE).isoformat()
            todo = sorted((r for r in rows if have.get(grid_key(r["lat"], r["lon"]), "") < cutoff), key=lambda r: have.get(grid_key(r["lat"], r["lon"]), ""))[:GRID_PER_RUN if len(have) >= 300 else 150]
            async with httpx.AsyncClient(timeout=8) as client:
                for r in todo:
                    if time.time() < METEO_PAUSE["until"]:
                        break
                    c = await cached_conditions(client, r["lat"], r["lon"])
                    if c is None:
                        await db.sea_grid.update_one({"cell": grid_key(r["lat"], r["lon"])}, {"$set": {"cell": grid_key(r["lat"], r["lon"]), "lat": r["lat"], "lon": r["lon"], "at": now_iso()}}, upsert=True)
                        continue
                    await db.sea_grid.update_one({"cell": grid_key(r["lat"], r["lon"])}, {"$set": {
                        "cell": grid_key(r["lat"], r["lon"]), "lat": r["lat"], "lon": r["lon"], "at": now_iso(),
                        "temp": (c or {}).get("water_temp"), "wave": (c or {}).get("wave_height"), "period": (c or {}).get("wave_period")}}, upsert=True)
                    await asyncio.sleep(0.3)
        except Exception as exc:
            logger.info("sea grid: %s", exc)
        await asyncio.sleep(1200)


async def sea_grid() -> list[dict]:
    hour = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M")[:15]
    if hour not in TEMPS_CACHE:
        TEMPS_CACHE.clear()
        TEMPS_CACHE[hour] = await db.sea_grid.find({}, {"_id": 0}).to_list(50000)
    return TEMPS_CACHE[hour]


@api.get("/beach-temps")
async def beach_temps():
    return {"grid": GRID, "temps": {g["cell"]: round(g["temp"], 1) for g in await sea_grid() if g.get("temp") is not None}}


def daylight_hours(lat: float, day: datetime) -> float:
    decl = math.radians(23.44) * math.sin(2 * math.pi * (284 + day.timetuple().tm_yday) / 365)
    x = -math.tan(math.radians(lat)) * math.tan(decl)
    return 24.0 if x <= -1 else 0.0 if x >= 1 else 2 * math.degrees(math.acos(x)) / 15


def scale(v: float, lo: float, hi: float) -> float:
    return max(0.0, min(1.0, (v - lo) / (hi - lo)))


def swim_score(temp: float, wave: float, light: float) -> dict:
    score = round(100 * (0.4 * scale(temp, 10, 26) + 0.4 * (1 - scale(wave, 0.3, 2.5)) + 0.2 * scale(light, 8, 14)))
    return {"score": score, "water_temp": round(temp, 1), "wave_height": round(wave, 2), "daylight": round(light, 1)}


@api.get("/recent-conditions")
async def recent_conditions(slugs: str = Query(max_length=600)):
    names = [x for x in slugs.split(",") if re.fullmatch(r"[a-z0-9-]{1,120}", x)][:5]
    cells = {g["cell"]: g for g in await sea_grid()}
    now = datetime.now(timezone.utc)
    out = {}
    async for b in db.beaches.find({"slug": {"$in": names}}, {"_id": 0, "slug": 1, "lat": 1, "lon": 1, "inland": 1}):
        g = None if b.get("inland") else cells.get(grid_key(b["lat"], b["lon"]))
        if g and g.get("temp") is not None and g.get("wave") is not None:
            sc = swim_score(g["temp"], g["wave"], daylight_hours(g["lat"], now))
            out[b["slug"]] = {"water_temp": round(g["temp"]), "score": sc["score"]}
        elif b.get("inland"):
            out[b["slug"]] = {"water_temp": None, "score": None, "lake": True}
        if not b.get("inland"):
            try:
                surf = (await beach_warnings_for(b))["surf"]
            except (httpx.HTTPError, HTTPException):
                surf = None
            if surf:
                out.setdefault(b["slug"], {})["surf"] = {"level": surf["level"], "label": surf["label"]}
        try:
            ws = await beach_watersports(b["slug"])
            top = max(ws["ratings"].items(), key=lambda kv: kv[1], default=None)
            if top and top[1] >= 3:
                out.setdefault(b["slug"], {})["sport"] = {"name": top[0], "rating": top[1]}
        except (httpx.HTTPError, HTTPException):
            pass
    return {"items": out}


@api.get("/swim-scores")
async def swim_scores():
    now = datetime.now(timezone.utc)
    return {"grid": GRID, "scores": {g["cell"]: swim_score(g["temp"], g["wave"], daylight_hours(g["lat"], now))
                                     for g in await sea_grid() if g.get("temp") is not None and g.get("wave") is not None}}


SWIM_LEAGUE: dict = {}


@api.get("/swim-league")
async def swim_league():
    if SWIM_LEAGUE.get("at", 0) > time.time() - 1800:
        return SWIM_LEAGUE["data"]
    now = datetime.now(timezone.utc)
    scores = {g["cell"]: swim_score(g["temp"], g["wave"], daylight_hours(g["lat"], now))["score"]
              for g in await sea_grid() if g.get("temp") is not None and g.get("wave") is not None}
    groups: dict = {}
    async for b in db.beaches.find({"country_slug": {"$exists": True}, "region_slug": {"$exists": True}, "naturist": {"$ne": True}}, {"_id": 0, "area": 1, "lat": 1, "lon": 1, "country_slug": 1, "region_slug": 1}):
        sc = scores.get(grid_key(b["lat"], b["lon"]))
        parts = [x.strip() for x in (b.get("area") or "").split(",")]
        if sc is None or len(parts) < 2 or not b.get("region_slug"):
            continue
        g = groups.setdefault((b["country_slug"], b["region_slug"]), {"name": f"{parts[-2]}, {parts[-1]}", "sum": 0, "n": 0})
        g["sum"] += sc
        g["n"] += 1
    rows = [{"name": g["name"], "slug": f"{c}--{r}", "to": f"/beaches/{c}/{r}", "count": round(g["sum"] / g["n"]), "beaches": g["n"]}
            for (c, r), g in groups.items() if g["n"] >= 5]
    rows.sort(key=lambda x: (-x["count"], -x["beaches"]))
    data = {"items": rows[:60], "regions": len(rows), "updated_at": now.isoformat()}
    ranks = {x["slug"]: i + 1 for i, x in enumerate(rows)}
    today = now.strftime("%Y-%m-%d")
    await db.swim_league_days.update_one({"date": today}, {"$set": {"date": today, "ranks": ranks, "at": now_iso()}}, upsert=True)
    prev = await db.swim_league_days.find_one({"date": {"$lt": today}}, {"_id": 0, "ranks": 1}, sort=[("date", -1)])
    SWIM_LEAGUE.update(at=time.time(), data=data, rank={x["slug"]: (i + 1, x["count"]) for i, x in enumerate(rows)}, total=len(rows), prev=(prev or {}).get("ranks"))
    return data


@api.get("/swim-league/rank")
async def swim_league_rank(country: str, region: str):
    await swim_league()
    hit = SWIM_LEAGUE["rank"].get(f"{country}--{region}")
    if not hit:
        return {"rank": None}
    before = (SWIM_LEAGUE.get("prev") or {}).get(f"{country}--{region}")
    return {"rank": hit[0], "score": hit[1], "of": SWIM_LEAGUE["total"], "yesterday": before}


@api.get("/beach-highlights")
async def beach_highlights():
    now = datetime.now(timezone.utc)
    cells = [g for g in await sea_grid() if g.get("temp") is not None]
    async def beach_in(g: dict, extra: dict) -> Optional[dict]:
        la, lo = map(float, g["cell"].split(","))
        b = await db.beaches.find_one({"lat": {"$gte": la, "$lt": la + GRID}, "lon": {"$gte": lo, "$lt": lo + GRID}}, BEACH_FIELDS, sort=[("views", -1)])
        return {**b, **extra} if b else None
    warm = [x for g in sorted(cells, key=lambda g: -g["temp"])[:6] if (x := await beach_in(g, {"water_temp": round(g["temp"], 1)}))]
    scored = sorted((g for g in cells if g.get("wave") is not None), key=lambda g: -swim_score(g["temp"], g["wave"], daylight_hours(g["lat"], now))["score"])
    top: list = []
    for g in scored[:12]:
        if len(top) >= 6:
            break
        x = await beach_in(g, {"score": swim_score(g["temp"], g["wave"], daylight_hours(g["lat"], now))})
        if x and sum(1 for t in top if t["area"].split(",")[-2:] == x["area"].split(",")[-2:]) < 2:
            top.append(x)
    return {"warmest": warm, "top_scores": top}


def sea_hazard(lat: float, lon: float, month: int) -> Optional[str]:
    if -26 < lat < -9 and 112 < lon < 154 and (month >= 10 or month <= 5):
        return "box jellyfish season and saltwater crocodiles: swim only inside stinger nets at patrolled beaches"
    return None


async def photo_beach_in(g: dict) -> Optional[dict]:
    la, lo = map(float, g["cell"].split(","))
    b = await db.beaches.find_one({"lat": {"$gte": la, "$lt": la + GRID}, "lon": {"$gte": lo, "$lt": lo + GRID}, "photo_count": {"$gt": 0}, "naturist": {"$ne": True}},
                                  {"_id": 0, "slug": 1, "name": 1, "area": 1, "lat": 1, "lon": 1}, sort=[("views", -1)])
    if not b:
        return None
    photo = ((await db.beach_photos.find_one({"slug": b["slug"]}, {"_id": 0, "photos": 1}) or {}).get("photos") or [None])[0]
    return {**b, "photo": re.sub(r"/\d+px-", "/960px-", photo["url"]), "artist": photo.get("artist")} if photo else None


REEF_ZONES = [  # (south, north, west, east, name)
    (12.0, 30.0, 32.0, 44.0, "Red Sea"), (-1.0, 7.5, 72.0, 74.0, "Maldives"), (-5.0, -3.5, 55.0, 56.0, "Seychelles"), (-20.6, -19.9, 57.2, 57.9, "Mauritius"),
    (-6.6, -5.6, 39.0, 39.7, "Zanzibar"), (10.0, 27.0, -88.0, -60.0, "Caribbean"), (24.3, 25.3, -81.9, -80.2, "Florida Keys"), (20.5, 27.0, -79.5, -72.5, "Bahamas"),
    (18.8, 22.3, -160.5, -154.7, "Hawaii"), (8.5, 12.5, 117.0, 126.5, "Visayas and Palawan"), (-11.0, -5.0, 114.0, 125.0, "Bali and Nusa Tenggara"), (-2.5, 0.5, 129.5, 131.5, "Raja Ampat"),
    (6.0, 10.0, 97.5, 100.5, "Andaman Sea"), (9.3, 10.2, 99.8, 100.2, "Ko Tao"), (5.5, 6.0, 102.6, 102.8, "Perhentian"), (2.6, 3.0, 104.0, 104.3, "Tioman"),
    (4.0, 7.5, 115.5, 119.5, "Sabah"), (24.0, 27.0, 123.5, 128.5, "Okinawa"), (-19.5, -15.5, 176.5, 180.0, "Fiji"), (-18.0, -16.0, -152.5, -149.0, "French Polynesia"),
    (-23.5, -15.0, 145.0, 153.0, "Great Barrier Reef"), (-22.8, -21.5, 113.5, 114.3, "Ningaloo"), (9.5, 12.0, -86.0, -83.5, "Pacific Costa Rica"), (22.8, 24.5, -110.5, -109.3, "Baja California Sur"),
]


def reef_zone(lat: float, lon: float) -> Optional[str]:
    return next((z[4] for z in REEF_ZONES if z[0] <= lat <= z[1] and z[2] <= lon <= z[3]), None)


SURF_CLASSICS = ["banzai-pipeline-haleiwa", "supertubes-jeffreys-bay", "uluwatu-pecatu", "teahupo-o", "supertubos-peniche", "nazare-beach",
                 "hossegor-central-beach-soorts-hossegor", "mundaka", "bells-beach-surf-coast-shire", "snapper-rocks-beach-tweed-heads-west", "trestles-san-clemente",
                 "playa-zicatela-san-pedro-mixtepec-distrito-22-municipality", "plage-de-taghazout", "cloud-9-general-luna", "fistral-beach-newquay",
                 "thurso-east", "ngarunui-beach-new-zealand", "the-pass-byron-shire-council", "praia-de-ribeira-d-ilhas-ericeira", "arugam-bay-beach-wattegama"]
SURF_CACHE: dict = {}


def surf_call(c: Optional[dict]) -> tuple[int, str]:
    if not c or c.get("wave_height") is None:
        return 0, "no reading"
    h, per = c["wave_height"], c.get("wave_period") or 0
    if h < 0.5:
        return 1, "flat today"
    if h > 3.5:
        return 3, "huge, experts only"
    if h >= 1 and per >= 9:
        return 5, "firing"
    if h >= 0.8:
        return 4, "good"
    return 2, "small"


SECRET_NAME = r"(?i)\b(secret|hidden|escondid[ao]|secret[ao]|cach[ée]e?|nascost[ao]|segreta|geheim|verborgen|oculta|tajna|skjult|dolda)\b"
NOT_SECRET = re.compile(r"(?i)puerto escondido|secret harbour|frisbee|parking")
SECRET_CACHE: dict = {}


SECRET_JOBS: set = set()
STORY_SEM = asyncio.Semaphore(2)


async def secret_story(d: dict) -> None:
    from emergentintegrations.llm.chat import LlmChat, StreamDone, TextDelta, UserMessage
    try:
        async with STORY_SEM:
            chat = LlmChat(api_key=os.environ["EMERGENT_LLM_KEY"], session_id=f"secret-{d['slug']}",
                           system_message="You research beaches on the web and answer with strict JSON only.").with_model("anthropic", "claude-sonnet-5-5") \
                .with_tools([{"type": "web_search_20250305", "name": "web_search", "max_uses": 3}])
            text = ""
            why = "why it is called secret or hidden" if re.search(SECRET_NAME, d["name"]) else "where its name comes from"
            prompt = (f"Beach: {d['name']}, {d['area']} (lat {d['lat']:.4f}, lon {d['lon']:.4f}). Search the web. Write ONE plain sentence of at most 30 words "
                      f"saying {why} and how people reach it (path, car park, boat, steps, tunnel, low tide...). Only state what a source says. "
                      "Prefer Wikipedia, official tourism, council or national park pages that name this beach. "
                      'Reply {"story": "...", "url": "source url"}. If no source mentions this beach, reply {"story": null, "url": null}.')
            async for ev in chat.stream_message(UserMessage(text=prompt)):
                if isinstance(ev, TextDelta):
                    text += ev.content
                elif isinstance(ev, StreamDone):
                    break
        m = re.search(r"\{[\s\S]*\}", text)
        raw = json.loads(m.group(0)) if m else {}
        ok = isinstance(raw.get("story"), str) and str(raw.get("url", "")).startswith("http") and await source_mentions(raw["url"], d)
        await db.secret_stories.update_one({"slug": d["slug"]}, {"$set": {"slug": d["slug"], "story": raw["story"][:240] if ok else None, "checked": True,
                                                                        "url": raw["url"][:300] if ok else None, "at": now_iso()}}, upsert=True)
    except Exception as exc:
        logger.info("secret story %s failed: %s", d["slug"], exc)
    finally:
        SECRET_JOBS.discard(d["slug"])


STORY_GENERIC = {"beach", "beaches", "plage", "playa", "praia", "spiaggia", "strand", "the", "de", "la", "le", "les", "del", "do", "da", "das", "dos",
                 "of", "and", "di", "der", "den", "near", "lido", "sands", "sand", "plaża", "παραλία"}


def fold(t: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFKD", t.lower()) if not unicodedata.combining(c))


async def source_mentions(url: str, d: dict) -> bool:
    try:
        async with httpx.AsyncClient(timeout=12, follow_redirects=True, headers={"User-Agent": "Mozilla/5.0 (compatible; tide.cool/1.0; +https://tide.cool)"}) as client:
            r = await client.get(url)
        if r.status_code != 200 or "html" not in r.headers.get("content-type", "") and "text" not in r.headers.get("content-type", ""):
            return False
        page = fold(re.sub(r"<[^>]+>", " ", re.sub(r"(?is)<(script|style)[^>]*>.*?</\1>", " ", r.text[:600000])))
    except (httpx.HTTPError, ValueError):
        return False
    name = fold(re.sub(r"\(.*?\)", " ", d["name"]))
    words = [w for w in re.findall(r"[\w'’-]{3,}", name) if w not in STORY_GENERIC]
    if words:
        return all(w in page for w in words)
    town = fold((d.get("area") or "").split(",")[0].strip())
    return name.strip() in page and (not town or town in page)


async def recheck_stories() -> None:
    await asyncio.sleep(90)
    async for x in db.secret_stories.find({"story": {"$ne": None}, "checked": {"$ne": True}}, {"_id": 0, "slug": 1, "url": 1}):
        d = await db.beaches.find_one({"slug": x["slug"]}, {"_id": 0, "name": 1, "area": 1})
        ok = bool(d) and await source_mentions(x["url"], d)
        await db.secret_stories.update_one({"slug": x["slug"]}, {"$set": {"checked": True, **({} if ok else {"story": None, "rejected": "source does not mention the beach"})}})


async def secret_story_sweep() -> None:
    await asyncio.sleep(60)
    for d in await secret_docs():
        if "photo_count" not in d:
            try:
                await fetch_photos_for(d["slug"])
            except Exception as exc:
                logger.info("secret photos %s: %s", d["slug"], exc)
        if not await db.secret_stories.find_one({"slug": d["slug"]}, {"_id": 1}) and d["slug"] not in SECRET_JOBS:
            SECRET_JOBS.add(d["slug"])
            await secret_story(d)


async def secret_docs() -> list:
    docs = await db.beaches.find({"name": {"$regex": SECRET_NAME}, "naturist": {"$ne": True}, "unnamed": {"$ne": True}, "inland": {"$ne": True}},
                                 {"_id": 0, "slug": 1, "name": 1, "area": 1, "lat": 1, "lon": 1, "photo_count": 1}).to_list(500)
    return [d for d in await on_sea(docs) if not NOT_SECRET.search(d["name"])]


@api.get("/beach-pages/{slug}/story-line")
async def beach_story_line(slug: str):
    hit = await db.secret_stories.find_one({"slug": slug}, {"_id": 0})
    if hit:
        return {"status": "ready", "story": hit.get("story"), "url": hit.get("url")}
    d = await db.beaches.find_one({"slug": slug}, {"_id": 0, "slug": 1, "name": 1, "area": 1, "lat": 1, "lon": 1})
    if not d:
        raise HTTPException(404, "We couldn't find that beach")
    if slug not in SECRET_JOBS and len(SECRET_JOBS) < 6:
        SECRET_JOBS.add(slug)
        spawn(secret_story(d))
    return {"status": "searching"}


@api.get("/limits")
async def feed_limits():
    now = time.time()
    if WIKIMEDIA_PAUSE["until"] > now:
        FEED_LIMITS["beach photos"] = max(FEED_LIMITS.get("beach photos", 0), WIKIMEDIA_PAUSE["until"])
    return {"items": [{"feed": f, "minutes": max(1, round((u - now) / 60))} for f, u in sorted(FEED_LIMITS.items()) if u > now]}


@api.get("/random-beach")
async def random_beach(naturist: bool = False):
    match = {"naturist": True} if naturist else {"photo_count": {"$gt": 0}, "naturist": {"$ne": True}, "unnamed": {"$ne": True}}
    rows = await db.beaches.aggregate([{"$match": match},
                                       {"$sample": {"size": 1}}, {"$project": {"_id": 0, "slug": 1, "name": 1}}]).to_list(1)
    if not rows:
        raise HTTPException(404, "No beaches yet")
    return rows[0]


VISIT_CACHE: dict = {}


@api.get("/most-visited")
async def most_visited():
    if VISIT_CACHE.get("at", 0) > time.time() - 600:
        return VISIT_CACHE["data"]
    rows = await db.beaches.find({"views": {"$gt": 0}, "naturist": {"$ne": True}}, {"_id": 0, "slug": 1, "name": 1, "area": 1, "views": 1}).sort("views", -1).limit(20).to_list(20)
    data = {"items": [{"slug": r["slug"], "name": r["name"], "area": r.get("area") or "", "count": r["views"]} for r in rows],
            "total": sum([r["views"] for r in rows])}
    VISIT_CACHE.update(at=time.time(), data=data)
    return data


@api.get("/secret-beaches")
async def secret_beaches(all: bool = False):
    today = datetime.now(timezone.utc).date().isoformat()
    key = f"{today}-{all}"
    if key not in SECRET_CACHE:
        docs = await secret_docs()
        random.Random(today).shuffle(docs)
        docs.sort(key=lambda d: -min(d.get("photo_count") or 0, 1))
        rows = []
        for d in docs if all else docs[:12]:
            cover = await beach_cover(d)
            rows.append({"slug": d["slug"], "name": d["name"], "area": d["area"], "lat": d["lat"], "lon": d["lon"], "photo": cover["url"] if cover else None})
        SECRET_CACHE.clear() if len(SECRET_CACHE) > 4 else None
        SECRET_CACHE[key] = {"rows": rows, "total": len(docs)}
    rows = [dict(r) for r in SECRET_CACHE[key]["rows"]]
    stories = {x["slug"]: x async for x in db.secret_stories.find({"slug": {"$in": [r["slug"] for r in rows]}}, {"_id": 0})}
    for r in rows:
        if stories.get(r["slug"], {}).get("story"):
            r.update(story=stories[r["slug"]]["story"], story_url=stories[r["slug"]]["url"])
    return {"items": rows, "total": SECRET_CACHE[key]["total"]}


@api.get("/surf-classics")
async def surf_classics():
    if SURF_CACHE.get("at", 0) > time.time() - 1800:
        return SURF_CACHE["data"]
    docs = {d["slug"]: d async for d in db.beaches.find({"slug": {"$in": SURF_CLASSICS}}, {"_id": 0, "slug": 1, "name": 1, "area": 1, "lat": 1, "lon": 1})}
    if len(docs) < len(SURF_CLASSICS):
        for slug in SURF_CLASSICS:
            if slug not in docs:
                logger.info("surf classic missing: %s", slug)
    sem = asyncio.Semaphore(3)
    async with httpx.AsyncClient(timeout=10) as client:
        async def one(d):
            async with sem:
                return await cached_conditions(client, d["lat"], d["lon"])
        conds = await asyncio.gather(*(one(d) for d in docs.values()), return_exceptions=True)
    grid = {g["cell"]: g for g in await sea_grid()}
    rows = []
    for (slug, d), c in zip(docs.items(), conds):
        c = c if isinstance(c, dict) and c.get("wave_height") is not None else None
        if not c:
            g = grid.get(f"{float(math.floor(d['lat'] / GRID) * GRID)},{float(math.floor(d['lon'] / GRID) * GRID)}")
            c = {"wave_height": g["wave"], "wave_period": None} if g and g.get("wave") is not None else None
        score, call = surf_call(c)
        photo = ((await db.beach_photos.find_one({"slug": slug}, {"_id": 0, "photos": 1}) or {}).get("photos") or [None])[0]
        rows.append({**d, "wave_height": c.get("wave_height") if c else None, "wave_period": c.get("wave_period") if c else None, "score": score, "call": call,
                     "photo": re.sub(r"/\d+px-", "/960px-", photo["url"]) if photo else None, "rank": SURF_CLASSICS.index(slug)})
    rows.sort(key=lambda r: (-r["score"], r["rank"]))
    data = {"items": rows}
    if sum(r["score"] > 0 for r in rows) >= len(rows) // 2:
        SURF_CACHE.update(at=time.time(), data=data)
    return data


@api.get("/snorkel-picks")
async def snorkel_picks():
    month = datetime.now(timezone.utc).month
    cells = sorted((g for g in await sea_grid() if g.get("temp") is not None and g.get("wave") is not None and g["temp"] >= 24 and g["wave"] < 0.6),
                   key=lambda g: (round(g["wave"], 1), -g["temp"]))
    picks, countries = [], set()
    for g in cells:
        la, lo = map(float, g["cell"].split(","))
        zone = reef_zone(la + GRID / 2, lo + GRID / 2)
        if not zone or zone in countries or sea_hazard(la + GRID / 2, lo + GRID / 2, month):
            continue
        b = await photo_beach_in(g)
        if not b:
            continue
        countries.add(zone)
        picks.append({**b, "water_temp": round(g["temp"], 1), "wave_height": round(g["wave"], 2), "reef": zone})
        if len(picks) >= 4:
            break
    return {"items": picks}


BEACH_COUNT: dict = {}


@api.get("/beach-count")
async def beach_count():
    if BEACH_COUNT.get("at", 0) < time.time() - 300:
        places = (await beach_pages(country="", region=""))["countries"]
        BEACH_COUNT.update(at=time.time(), n=await db.beaches.estimated_document_count(),
                           countries=sum(1 for c in places if c["status"] in ("un", "observer")), territories=sum(1 for c in places if c["status"] == "territory" and c["slug"]))
    return {"beaches": BEACH_COUNT["n"], "countries": BEACH_COUNT["countries"], "territories": BEACH_COUNT["territories"]}


COASTLINES = (("Canada", 202080), ("Indonesia", 54716), ("Greenland", 44087), ("Russia", 37653), ("Philippines", 36289), ("Japan", 29751), ("Australia", 25760),
              ("Norway", 25148), ("United States", 19924), ("New Zealand", 15134), ("China", 14500), ("Greece", 13676), ("United Kingdom", 12429), ("Mexico", 9330),
              ("Italy", 7600), ("Brazil", 7491), ("Denmark", 7314), ("Turkey", 7200), ("Chile", 6435), ("Croatia", 5835))
COAST_CACHE: dict = {}


@api.get("/coastline-league")
async def coastline_league():
    if COAST_CACHE.get("at", 0) > time.time() - 6 * 3600:
        return COAST_CACHE["data"]
    counts = {g["_id"]: g["n"] async for g in db.beaches.aggregate([{"$match": {"naturist": {"$ne": True}}}, {"$group": {"_id": "$country_slug", "n": {"$sum": 1}}}])}
    alias = {"turkey": ("turkey", "turkiye", "türkiye"), "united-states": ("united-states", "united-states-of-america")}
    items = []
    for name, km in COASTLINES:
        slug = slugify(name)
        found = next((a for a in alias.get(slug, (slug,)) if counts.get(a)), None)
        items.append({"country": name, "km": km, "slug": found, "beaches": counts.get(found, 0) if found else 0})
    data = {"items": items, "source": "CIA World Factbook", "source_url": "https://www.cia.gov/the-world-factbook/field/coastline/country-comparison/", "license": "Public domain"}
    COAST_CACHE.update(at=time.time(), data=data)
    return data


class CreditsIn(BaseModel):
    urls: list[str] = Field(max_length=80)


COMMONS_FILE = re.compile(r"(?:upload|thumb)\.wikimedia\.org/wikipedia/commons/(?:thumb/)?[0-9a-f]/[0-9a-f]{2}/([^/?#]+)")


def strip_html(t: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", unescape(t or ""))).strip()


def fixed_credit(u: str) -> Optional[dict]:
    if re.search(r"windy\.com|webcams\.travel", u):
        return {"credit": "Windy.com webcam", "copyright": "© webcam owner, via Windy.com", "page": "https://www.windy.com/webcams"}
    if "inaturalist" in u:
        return {"credit": "iNaturalist observer", "copyright": "© iNaturalist observer, some rights reserved", "page": "https://www.inaturalist.org/"}
    if "images.unsplash.com" in u:
        return {"credit": "Unsplash", "copyright": "Photo via Unsplash, Unsplash License", "license": "Unsplash License", "license_url": "https://unsplash.com/license", "page": "https://unsplash.com/"}
    if "images.pexels.com" in u:
        return {"credit": "Pexels", "copyright": "Photo via Pexels, Pexels License", "license": "Pexels License", "license_url": "https://www.pexels.com/license/", "page": "https://www.pexels.com/"}
    if "/api/" in u and ("tide" in u or "/files/" in u or "/media/" in u):
        return {"credit": "Tide member", "copyright": "© the Tide member who shared it", "page": "https://tide.cool/"}
    return None


@api.post("/image-credits")
async def image_credits(body: CreditsIn):
    out, files = {}, {}
    for u in body.urls[:80]:
        if (f := fixed_credit(u)):
            out[u] = f
        elif (m := COMMONS_FILE.search(u)):
            files.setdefault(unquote(m.group(1)).replace("_", " "), []).append(u)
    if files:
        saved = {d["_id"]: d async for d in db.image_credits.find({"_id": {"$in": list(files)}})}
        missing = [f for f in files if f not in saved]
        if missing and WIKIMEDIA_PAUSE["until"] < time.time():
            try:
                async with httpx.AsyncClient(timeout=15, headers=OSM_HEADERS) as client:
                    for i in range(0, len(missing), 40):
                        r = await client.get("https://commons.wikimedia.org/w/api.php", params={"action": "query", "format": "json", "prop": "imageinfo", "iiprop": "extmetadata",
                                                                                              "titles": "|".join(f"File:{f}" for f in missing[i:i + 40])})
                        if r.status_code == 429:
                            WIKIMEDIA_PAUSE["until"] = time.time() + 300
                            break
                        q = r.json().get("query") or {}
                        norm = {n["to"]: n["from"] for n in q.get("normalized") or []}
                        for pg in (q.get("pages") or {}).values():
                            meta = ((pg.get("imageinfo") or [{}])[0]).get("extmetadata") or {}
                            title = pg.get("title", "")
                            name = norm.get(title, title).removeprefix("File:").replace("_", " ")
                            v = lambda k: strip_html((meta.get(k) or {}).get("value", ""))[:200]
                            doc = {"_id": name, "artist": v("Artist") or None, "credit": v("Credit") or None, "license": v("LicenseShortName") or None,
                                   "license_url": v("LicenseUrl") or None, "title": v("ObjectName") or name.rsplit(".", 1)[0], "at": time.time(),
                                   "page": f"https://commons.wikimedia.org/wiki/{quote(('File:' + name).replace(' ', '_'))}"}
                            saved[name] = doc
                            await db.image_credits.update_one({"_id": name}, {"$set": doc}, upsert=True)
            except (httpx.HTTPError, ValueError) as exc:
                logger.info("image credits: %s", exc)
        for f, urls in files.items():
            d = saved.get(f)
            if not d:
                continue
            pd = re.search(r"public domain|^pd|cc0", d.get("license") or "", re.I)
            info = {"title": d.get("title"), "artist": d.get("artist"), "license": d.get("license"), "license_url": d.get("license_url"), "page": d["page"],
                    "credit": d.get("artist") or "Wikimedia Commons contributor",
                    "copyright": f"Public domain{', by ' + d['artist'] if d.get('artist') else ''}" if pd else f"© {d.get('artist') or 'Wikimedia Commons contributor'}{', ' + d['license'] if d.get('license') else ''}"}
            for u in urls:
                out[u] = info
    return {"credits": out}


@api.get("/coldest-beach")
async def coldest_beach():
    cells = sorted((g for g in await sea_grid() if g.get("temp") is not None), key=lambda g: g["temp"])[:40]
    for g in cells:
        b = await photo_beach_in(g)
        if b:
            t = g["temp"]
            note = "sea ice and freezing water: cold shock can kill within minutes" if t <= 2 else "very cold water: cold shock risk, wear a wetsuit and get out quickly" if t <= 8 else None
            return {**b, "water_temp": round(t, 1), "wave_height": g.get("wave"), "hazard": note}
    return {"slug": None}


NUDIST_CACHE: dict = {}


PEOPLE_CATS = re.compile(r"(?i)nud|naked|nackt|desnud|topless|naturis|nudis|fkk|people|persons|women|men\b|girls?\b|boys?\b|children|bathers|sunbath|portrait|bikini|swimwear|buttock|breast", re.I)


async def safe_photo_pages(pages: list) -> dict:
    """Commons file page -> True when its categories show no people or nudity."""
    titles = {p: unquote(p.split("/wiki/", 1)[1]).replace("_", " ") for p in set(pages) if "/wiki/File:" in p}
    known = {d["page"]: d["safe"] async for d in db.photo_safety.find({"page": {"$in": list(titles)}, "safe": {"$exists": True}}, {"_id": 0})}
    todo = [p for p in titles if p not in known]
    async with httpx.AsyncClient(timeout=20, headers={"User-Agent": "tide.cool/1.0 (https://tide.cool)"}) as client:
        for i in range(0, len(todo), 40):
            chunk = todo[i:i + 40]
            try:
                r = await client.get("https://commons.wikimedia.org/w/api.php", params={"action": "query", "format": "json", "prop": "categories", "cllimit": "max",
                                                                                      "titles": "|".join(titles[p] for p in chunk)})
                pages_ = (r.json().get("query") or {}).get("pages") or {}
            except (httpx.HTTPError, ValueError):
                break
            by_title = {pg.get("title"): [c["title"] for c in pg.get("categories") or []] for pg in pages_.values()}
            for p in chunk:
                cats = by_title.get(titles[p])
                if cats is None:
                    continue
                ok = not any(PEOPLE_CATS.search(c) for c in cats) and not PEOPLE_CATS.search(titles[p])
                known[p] = ok
                await db.photo_safety.update_one({"page": p}, {"$set": {"page": p, "safe": ok}}, upsert=True)
    return known


def nude_key(lat: float, lon: float) -> str:
    return f"{lat:.4f},{lon:.4f}"


NUDE_PHOTO_JOBS: set = set()
NUDE_KNOWN: set = set()
SHORE_TITLE = re.compile(r"(?i)beach|plage|strand|playa|praia|spiaggia|plaża|paralia|sea\b|coast|shore|dune|bay\b|baie|bahia|cala|calanque|cove|mer\b|mar\b|meer|côte|costa|küste|ocean|sand")
NOT_SHORE = re.compile(r"(?i)gare|station|railway|church|église|kirche|map|carte|plan\b|logo|sign|panneau|hotel|street|rue\b|interior")


async def naturist_commons(r: dict) -> None:
    k = nude_key(r["lat"], r["lon"])
    try:
        while WIKIMEDIA_PAUSE["until"] > time.time():
            await asyncio.sleep(30)
        async with httpx.AsyncClient(timeout=20) as client:
            found = [f for f in await commons_photos_near(client, r["lat"], r["lon"], r["name"])
                     if SHORE_TITLE.search(f.get("title") or "") and not NOT_SHORE.search(f.get("title") or "")][:12]
        await db.naturist_photos.update_one({"key": k}, {"$set": {"key": k, "photos": found, "at": now_iso()}}, upsert=True)
    except Exception as exc:
        logger.info("naturist photos %s: %s", k, exc)
    finally:
        NUDE_PHOTO_JOBS.discard(k)


async def naturist_extras(rows: list) -> list:
    cands, jobs = {}, 0
    for r in rows:
        k = nude_key(r["lat"], r["lon"])
        b = await beach_at(r["lat"], r["lon"])
        own = []
        if not b and nude_key(r["lat"], r["lon"]) in {nude_key(w["lat"], w["lon"]) for w in NUDE_WORLD.get("rows") or []} | NUDE_KNOWN:
            made = await remember_beaches([{"name": r["name"] if r["name"] != "naturist beach" else "Naturist beach", "lat": r["lat"], "lon": r["lon"], "naturist": True}], fetch=False)
            b = {"slug": made[0]["slug"]} if made else None
        if b:
            r["slug"] = b["slug"]
            own = ((await db.beach_photos.find_one({"slug": b["slug"]}, {"_id": 0, "photos": 1}) or {}).get("photos") or [])[:6]
        extra = await db.naturist_photos.find_one({"key": k}, {"_id": 0, "photos": 1})
        cands[k] = own + ((extra or {}).get("photos") or [])
        if extra is None and k not in NUDE_PHOTO_JOBS and jobs < 6:
            jobs += 1
            NUDE_PHOTO_JOBS.add(k)
            spawn(naturist_commons(r))
    pages = [p.get("page") or "" for ps in cands.values() for p in ps]
    safe = await safe_photo_pages(pages)
    nat = await naturist_people_pages([p for p in pages if not safe.get(p)])
    rated = {d["_id"]: d async for d in db.naturist_ratings.aggregate([{"$match": {"key": {"$in": list(cands)}}},
                                                                       {"$group": {"_id": "$key", "quiet": {"$avg": "$quiet"}, "respect": {"$avg": "$respect"}, "n": {"$sum": 1}}}])}
    for r in rows:
        k = nude_key(r["lat"], r["lon"])
        r["key"] = k
        photo = next((p for p in cands[k] if safe.get(p.get("page") or "")), None) or next((p for p in cands[k] if nat.get(p.get("page") or "")), None)
        if photo:
            r.update(photo=re.sub(r"/\d+px-", "/500px-", photo["url"]), artist=photo.get("artist"), license=photo.get("license"))
        if k in rated:
            g = rated[k]
            r["rating"] = {"quiet": round(g["quiet"], 1), "respect": round(g["respect"], 1), "n": g["n"]}
    tags = await lgbtq_tags(rows)
    for r in rows:
        r["lgbtq"] = tags.get(r["key"])
    rows.sort(key=lambda r: not r["lgbtq"])
    return rows


NUDE_CATS = re.compile(r"(?i)nud|naked|nackt|desnud|naturis|nudis|fkk|textile-free|clothing-optional")
NOT_ADULT_SAFE = re.compile(r"(?i)child|kid|girl|boy|teen|minor|baby|infant|toddler|youth|juvenile|school|erotic|sex|porn|explicit|genital|penis|vulva|vagina|masturb|fetish|bdsm|arous|intercourse")


async def naturist_people_pages(pages: list) -> dict:
    titles = {p: unquote(p.split("/wiki/", 1)[1]).replace("_", " ") for p in set(pages) if "/wiki/File:" in p}
    known = {d["page"]: d["nat"] async for d in db.photo_safety.find({"page": {"$in": list(titles)}, "nat": {"$exists": True}}, {"_id": 0})}
    todo = [p for p in titles if p not in known]
    async with httpx.AsyncClient(timeout=20, headers={"User-Agent": "tide.cool/1.0 (https://tide.cool)"}) as client:
        for i in range(0, len(todo), 40):
            chunk = todo[i:i + 40]
            try:
                r = await client.get("https://commons.wikimedia.org/w/api.php", params={"action": "query", "format": "json", "prop": "categories", "cllimit": "max",
                                                                                      "titles": "|".join(titles[p] for p in chunk)})
                by_title = {pg.get("title"): [c["title"] for c in pg.get("categories") or []] for pg in ((r.json().get("query") or {}).get("pages") or {}).values()}
            except (httpx.HTTPError, ValueError):
                break
            for p in chunk:
                cats = by_title.get(titles[p])
                if cats is None:
                    continue
                text = " ".join(cats + [titles[p]])
                ok = bool(NUDE_CATS.search(text)) and not NOT_ADULT_SAFE.search(text)
                known[p] = ok
                await db.photo_safety.update_one({"page": p}, {"$set": {"page": p, "nat": ok}}, upsert=True)
    return known


OPENVERSE = {"token": None, "exp": 0.0, "until": 0.0}
OPENVERSE_EMAIL = "noisyboiler@googlemail.com"
OPENVERSE_LOCK = asyncio.Lock()


async def openverse_creds(client: httpx.AsyncClient) -> dict:
    async with OPENVERSE_LOCK:
        saved = await db.cache.find_one({"_id": "openverse_creds"}) or {}
        if saved.get("client_id") or saved.get("tried", 0) > time.time() - 86400:
            return saved
        r = await client.post("https://api.openverse.org/v1/auth_tokens/register/", json={
            "name": f"tide.cool beach photos {secrets.token_hex(3)}", "description": "Tide (tide.cool) finds openly licensed photos of beaches for its beach pages", "email": OPENVERSE_EMAIL})
        d = r.json() if r.status_code in (200, 201) else {}
        doc = {"client_id": d.get("client_id"), "client_secret": d.get("client_secret"), "tried": time.time()}
        await db.cache.update_one({"_id": "openverse_creds"}, {"$set": doc}, upsert=True)
        logger.info("openverse registration: %s", "ok" if d.get("client_id") else r.status_code)
        return doc


async def openverse_nude(client: httpx.AsyncClient, places: list) -> list:
    if OPENVERSE["until"] > time.time() or not places:
        return []
    headers = {}
    creds = await openverse_creds(client)
    cid, sec = creds.get("client_id"), creds.get("client_secret")
    if cid and sec:
        if OPENVERSE["exp"] < time.time():
            t = (await client.post("https://api.openverse.org/v1/auth_tokens/token/", data={"grant_type": "client_credentials", "client_id": cid, "client_secret": sec})).json()
            OPENVERSE.update(token=t.get("access_token"), exp=time.time() + int(t.get("expires_in") or 3600) - 60)
        if OPENVERSE["token"]:
            headers["Authorization"] = f"Bearer {OPENVERSE['token']}"
    out, seen = [], set()
    for place in places[:2]:
        words = [w for w in re.findall(r"[a-z]{3,}", fold(place)) if w not in ("the", "des", "del", "les", "and")]
        for term in ("nude", "naturist", "nudist", "naked", "fkk", "skinny dipping", "clothing optional"):
            r = await client.get("https://api.openverse.org/v1/images/", params={"q": f"{place} {term}", "mature": "true", "page_size": 40}, headers=headers)
            if r.status_code in (401, 403, 429):
                OPENVERSE["until"] = time.time() + 3600
                return out
            for x in (r.json().get("results") or []) if r.status_code == 200 else []:
                text = " ".join([x.get("title") or ""] + [t.get("name") or "" for t in x.get("tags") or []])
                if x["id"] in seen or not NUDE_CATS.search(text) or NOT_ADULT_SAFE.search(text) or not words or not all(w in fold(text) for w in words):
                    continue
                seen.add(x["id"])
                lic = f"CC {(x.get('license') or '').upper()} {x.get('license_version') or ''}".strip().replace("CC PDM", "Public domain").replace("CC CC0", "CC0")
                out.append({"url": x.get("thumbnail") or x.get("url"), "title": x.get("title") or place, "artist": (x.get("creator") or "")[:120] or None,
                            "license": lic, "page": x.get("foreign_landing_url") or x.get("url"), "source": x.get("source")})
    return out


@api.get("/naturist-people")
async def naturist_people(lat: float = Query(ge=-90, le=90), lon: float = Query(ge=-180, le=180), name: str = Query(default="", max_length=200), town: str = Query(default="", max_length=200)):
    k = nude_key(lat, lon)
    saved = await db.naturist_people.find_one({"key": k}, {"_id": 0})
    if saved and saved.get("v") == 6 and saved.get("at", 0) > time.time() - (14 if saved.get("photos") else 1) * 86400:
        return saved
    places = list(dict.fromkeys(x for x in (re.sub(r"(?i)\b(fkk|naturista?|nudista?|nudyst\w*|nudistick\w*|nude|beach|strand|plage|playa|praia|plaża|pláž|spiaggia)\b", " ", name).strip(" -,"), town.strip()) if len(x) > 2))
    API_ = "https://commons.wikimedia.org/w/api.php"
    photos, titles = [], {}
    if WIKIMEDIA_PAUSE["until"] > time.time():
        try:
            async with httpx.AsyncClient(timeout=25) as client:
                photos = await openverse_nude(client, places)
        except (httpx.HTTPError, ValueError) as exc:
            logger.info("openverse %s: %s", k, exc)
        if not photos:
            return saved or {"photos": [], "error": True}
        data = {"key": k, "photos": unique_photos(photos)[:24], "at": time.time(), "v": 6}
        await db.naturist_people.update_one({"key": k}, {"$set": data}, upsert=True)
        return data
    try:
        async with httpx.AsyncClient(timeout=25, headers={"User-Agent": "tide.cool/1.0 (https://tide.cool)"}) as client:
            r = await client.get(API_, params={"action": "query", "format": "json", "list": "geosearch", "gscoord": f"{lat}|{lon}", "gsradius": 3000, "gslimit": 500, "gsnamespace": 6})
            for g in (r.json().get("query") or {}).get("geosearch") or []:
                titles[g["title"]] = None
            for place in places[:2]:
                r = await client.get(API_, params={"action": "query", "format": "json", "list": "search", "srnamespace": 6, "srlimit": 50,
                                                   "srsearch": f'"{place}" (naturism OR naturist OR naturisme OR naturismo OR nudism OR nudist OR nudismo OR nudisme OR nudyst OR FKK OR nude OR naked OR nackt OR desnudo OR "skinny dipping" OR "clothing optional")'})
                for g in (r.json().get("query") or {}).get("search") or []:
                    titles.setdefault(g["title"], place)
            pages = {"https://commons.wikimedia.org/wiki/" + t.replace(" ", "_"): t for t in titles if re.search(r"(?i)\.(jpe?g|png|webp)$", t)}
            nat = await naturist_people_pages(list(pages))
            keep = [t for p, t in pages.items() if nat.get(p)]
            for t in list(keep):
                place = titles[t]
                if place:
                    words = [w for w in re.findall(r"[a-z]{3,}", fold(place)) if w not in ("the", "des", "del", "les", "and")]
                    if not words or not all(w in fold(t) for w in words):
                        keep.remove(t)
            for i in range(0, min(len(keep), 24), 12):
                r = await client.get(API_, params={"action": "query", "format": "json", "titles": "|".join(keep[i:i + 12]), "prop": "imageinfo", "iiprop": "url|extmetadata|mime", "iiurlwidth": 800})
                for pg in ((r.json().get("query") or {}).get("pages") or {}).values():
                    info = (pg.get("imageinfo") or [{}])[0]
                    meta = info.get("extmetadata") or {}
                    if info.get("mime") not in ("image/jpeg", "image/png", "image/webp"):
                        continue
                    photos.append({"url": info.get("thumburl") or info.get("url"), "title": pg["title"].removeprefix("File:").rsplit(".", 1)[0],
                                   "artist": strip_html((meta.get("Artist") or {}).get("value", ""))[:120] or None, "license": (meta.get("LicenseShortName") or {}).get("value"),
                                   "page": info.get("descriptionurl")})
            try:
                photos += await openverse_nude(client, places)
            except (httpx.HTTPError, ValueError) as exc:
                logger.info("openverse %s: %s", k, exc)
    except (httpx.HTTPError, ValueError) as exc:
        logger.info("naturist people %s: %s", k, exc)
        return saved or {"photos": [], "error": True}
    data = {"key": k, "photos": unique_photos(photos)[:24], "at": time.time(), "v": 6}
    await db.naturist_people.update_one({"key": k}, {"$set": data}, upsert=True)
    return data

def photo_key(url: str) -> str:
    u = (url or "").split("?")[0]
    m = re.search(r"(?:upload|thumb)\.wikimedia\.org/wikipedia/[^/]+/(?:thumb/)?[0-9a-f]/[0-9a-f]{2}/([^/]+)", u)
    if m:
        return "wm:" + unquote(m.group(1)).lower()
    m = re.search(r"staticflickr\.com/(?:\d+/)*(\d+)_", u)
    return f"fl:{m.group(1)}" if m else re.sub(r"/\d+px-", "/", u).lower()


def unique_photos(photos: list) -> list:
    seen, out = set(), []
    for p in photos:
        t = (p.get("title") or "").strip().lower()
        keys = {photo_key(p.get("url", ""))} | ({f"t:{t}"} if len(t) > 12 else set())
        if keys & seen:
            continue
        seen |= keys
        out.append(p)
    return out


BONUS_CHECK = ("You review photos for a fun, non-sexual 18+ naturist gallery. Reply with only JSON: {\"ok\": true|false, \"level\": \"cheeky\"|\"full\", \"dip\": true|false, \"reason\": \"<8 words\"}. "
               "dip=true when the people are skinny-dipping, i.e. swimming, wading or splashing naked in the sea, a lake or a river. "
               "level=cheeky when nudity is mild (bare bottoms, topless, seen from behind or far away, skinny-dipping), full when full frontal nudity is clearly visible. "
               "ok=true only if ALL hold: a real photo of nude or topless people sunbathing, swimming or relaxing outdoors at a beach, lake or naturist place, "
               "or taking part in a public, good-humoured nude event (naked bike ride, naked charity run, nude volleyball, skinny-dipping); "
               "every person is clearly an adult; every person looks slim or athletic, nobody is overweight; nothing sexual (no sexual acts, arousal or sexual posing); not a close-up of genitals; "
               "it looks like an open public naturist setting, not a private or hidden-camera shot. Same-sex couples and groups are welcome. If you are unsure about any of these, ok=false.")
BONUS_TERMS = ('"nude sunbathing"', '"naturist beach"', '"nudist beach"', 'FKK Strand', '"naked sunbathing"', '"clothing optional beach"', 'plage naturiste', 'playa nudista',
               '"gay nude beach"', '"gay naturist"', 'gay nudist beach', '"lesbian naturist"', 'lesbian nude beach', 'gay beach nude', 'lesbian beach nude',
               'incategory:"Nude men at beaches"', 'incategory:"Nude women at beaches"', '"World Naked Bike Ride"', '"naked bike ride"', '"skinny dipping"',
               '"nude volleyball"', '"Bay to Breakers" nude', '"naked run"', '"nude swim"', 'incategory:"Skinny dipping"')
BONUS_OPENVERSE = ("gay nude beach", "gay naturist", "lesbian naturist beach", "gay nudist", "naturist beach sunbathing")


async def bonus_ok(url: str) -> Optional[bool]:
    hit = await db.naturist_bonus_check.find_one({"url": url, "v": 2}, {"_id": 0, "ok": 1})
    if hit:
        return hit["ok"]
    day = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    if (await db.cache.find_one_and_update({"_id": f"bonus-quota-{day}"}, {"$inc": {"n": 1}}, upsert=True, return_document=True))["n"] > 300:
        return None
    try:
        from emergentintegrations.llm.chat import ImageContent as _Img, LlmChat as _Chat, UserMessage as _Msg
        async with httpx.AsyncClient(timeout=30, follow_redirects=True, headers={"User-Agent": "tide.cool/1.0 (https://tide.cool)"}) as client:
            r = await client.get(url)
            r.raise_for_status()
        img = Image.open(io.BytesIO(r.content))
        img.thumbnail((768, 768))
        buf = io.BytesIO()
        img.convert("RGB").save(buf, "JPEG", quality=80)
        async with VISIT_AI_LOCK:
            chat = _Chat(api_key=os.environ["EMERGENT_LLM_KEY"], session_id=f"bonus-{secrets.token_hex(4)}", system_message=BONUS_CHECK).with_model("anthropic", "claude-sonnet-5-5")
            reply = await chat.send_message(_Msg(text="Candidate photo.", file_contents=[_Img(image_base64=base64.b64encode(buf.getvalue()).decode())]))
        verdict = json.loads(re.search(r"\{.*\}", str(reply), re.S).group(0))
    except Exception as exc:
        logger.info("bonus check failed %s: %s", url[-60:], exc)
        return None
    ok = verdict.get("ok") is True
    await db.naturist_bonus_check.update_one({"url": url}, {"$set": {"url": url, "ok": ok, "v": 2, "dip": verdict.get("dip") is True, "level": "cheeky" if verdict.get("level") == "cheeky" else "full", "reason": str(verdict.get("reason", ""))[:120], "at": now_iso()}}, upsert=True)
    return ok


class OwnerHideIn(BaseModel):
    token: str = Field(min_length=10, max_length=100)
    url: str = Field(min_length=8, max_length=1000)


async def bonus_hidden() -> set:
    return set((await db.cache.find_one({"_id": "naturist-bonus-hidden"}) or {}).get("keys", []))


@api.post("/owner/send-link")
async def owner_send_link():
    day = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    if (await db.cache.find_one_and_update({"_id": f"owner-link-{day}"}, {"$inc": {"n": 1}}, upsert=True, return_document=True))["n"] > 3:
        raise HTTPException(429, "An owner link was already sent today")
    link = f"{SITE}/owner?token={await owner_token()}"
    await send_email(to=[OWNER_EMAIL], subject="Your Tide owner link", idempotency_key=f"owner-link-{day}-{secrets.token_hex(3)}",
                     html=f"<p>Open this link on any device to switch on owner controls (like hiding bonus gallery photos):</p><p><a href='{link}'>{link}</a></p><p>Keep it private.</p>")
    return {"status": "sent"}


@api.get("/owner/check")
async def owner_check(token: str = Query(min_length=10, max_length=100)):
    return {"ok": secrets.compare_digest(token, await owner_token())}


@api.get("/owner/api-status")
async def owner_api_status(token: str = Query(min_length=10, max_length=100), fresh: bool = False):
    if not secrets.compare_digest(token, await owner_token()):
        raise HTTPException(403, "Not allowed")
    import api_status
    cfg = {"edm": EDM_FEEDS, "dcww": DCWW_FEED, "scottish": SCOTTISH_FEED, "eea": EEA_BW.format(year=datetime.now(timezone.utc).year - 1),
           "sepa_now": SEPA_NOW, "ireland": IRELAND_BW, "daera": DAERA_BW, "overpass": OVERPASS_URLS, "windy": WINDY_URL,
           "openverse_until": OPENVERSE["until"]}
    return await api_status.api_status(db, cfg, fresh)


@api.post("/naturist-bonus/hide")
async def hide_bonus_photo(body: OwnerHideIn):
    if not secrets.compare_digest(body.token, await owner_token()):
        raise HTTPException(403, "Not allowed")
    key = photo_key(body.url)
    await db.cache.update_one({"_id": "naturist-bonus-hidden"}, {"$addToSet": {"keys": key}}, upsert=True)
    await db.cache.update_one({"_id": "naturist-bonus-2"}, {"$pull": {"photos": {"url": body.url}}})
    return {"hidden": key}


class OwnerHideManyIn(BaseModel):
    token: str = Field(min_length=10, max_length=100)
    urls: list[str] = Field(min_length=1, max_length=200)


@api.post("/naturist-bonus/hide-many")
async def hide_bonus_photos(body: OwnerHideManyIn):
    if not secrets.compare_digest(body.token, await owner_token()):
        raise HTTPException(403, "Not allowed")
    keys = [photo_key(u) for u in body.urls if 8 <= len(u) <= 1000]
    await db.cache.update_one({"_id": "naturist-bonus-hidden"}, {"$addToSet": {"keys": {"$each": keys}}}, upsert=True)
    for cid in ("naturist-bonus-2", "skinny-dips"):
        await db.cache.update_one({"_id": cid}, {"$pull": {"photos": {"url": {"$in": body.urls}}}})
    return {"hidden": len(keys)}


SKINNY_TERMS = ('"skinny dipping"', 'skinny dipping lake', 'skinny dipping sea', 'incategory:"Skinny dipping"', '"nude swimming"', '"naked swimming"',
                'incategory:"Nude swimming"', '"nude bathing" lake', 'naturist swimming', 'FKK baden see', 'nackt baden', '"bain naturiste"', '"nude swim"')
SKINNY_REFRESH = {"busy": False}


async def refresh_skinny():
    SKINNY_REFRESH["busy"] = True
    try:
        hidden = await bonus_hidden()
        saved = await db.cache.find_one({"_id": "skinny-dips"}) or {}
        keep = [p for p in saved.get("photos", []) if photo_key(p["url"]) not in hidden]
        found = []
        async with httpx.AsyncClient(timeout=25, headers={"User-Agent": "tide.cool/1.0 (https://tide.cool; noisyboiler@googlemail.com)"}) as client:
            for term in SKINNY_TERMS:
                for attempt in range(3):
                    try:
                        d = (await client.get("https://commons.wikimedia.org/w/api.php", params={"action": "query", "format": "json", "generator": "search", "gsrnamespace": 6, "gsrlimit": 40,
                                                                                                "gsrsearch": f"{term} filetype:bitmap", "prop": "imageinfo", "iiprop": "url|extmetadata|mime", "iiurlwidth": 800})).json()
                    except (httpx.HTTPError, ValueError):
                        break
                    if "too-busy" in str((d.get("error") or {}).get("code", "")):
                        await asyncio.sleep(2 + attempt * 3)
                        continue
                    for pg in ((d.get("query") or {}).get("pages") or {}).values():
                        info = (pg.get("imageinfo") or [{}])[0]
                        meta = info.get("extmetadata") or {}
                        url = info.get("thumburl") or info.get("url")
                        lic = (meta.get("LicenseShortName") or {}).get("value") or ""
                        title = pg["title"].removeprefix("File:").rsplit(".", 1)[0]
                        if url and info.get("mime") in ("image/jpeg", "image/png", "image/webp") and re.search(r"(?i)cc|public domain|pd", lic) and not NOT_ADULT_SAFE.search(title):
                            found.append({"url": url, "title": title, "license": lic, "page": info.get("descriptionurl"),
                                          "artist": strip_html((meta.get("Artist") or {}).get("value", ""))[:120] or None, "source": "Wikimedia Commons"})
                    break
        random.shuffle(found)
        for p in unique_photos(found):
            if len(keep) >= 50:
                break
            if photo_key(p["url"]) in hidden or len(unique_photos(keep + [p])) == len(keep):
                continue
            ok = await bonus_ok(p["url"])
            if ok is None:
                break
            hit = await db.naturist_bonus_check.find_one({"url": p["url"]}, {"_id": 0, "dip": 1, "level": 1})
            if ok and (hit or {}).get("dip"):
                keep.append({**p, "level": hit.get("level")})
                await db.cache.update_one({"_id": "skinny-dips"}, {"$set": {"photos": keep}}, upsert=True)
        await db.cache.update_one({"_id": "skinny-dips"}, {"$set": {"photos": keep, "at": time.time()}}, upsert=True)
        return keep
    finally:
        SKINNY_REFRESH["busy"] = False


@api.get("/skinny-dips")
async def skinny_dips():
    saved = await db.cache.find_one({"_id": "skinny-dips"})
    photos = (saved or {}).get("photos") or []
    if (len(photos) < 50 and (saved or {}).get("at", 0) < time.time() - 1800 or not saved) and not SKINNY_REFRESH["busy"]:
        spawn(refresh_skinny())
    hidden = await bonus_hidden()
    photos = [p for p in unique_photos(photos) if photo_key(p["url"]) not in hidden]
    return {"photos": random.sample(photos, len(photos))}


@api.get("/naturist-bonus")
async def naturist_bonus():
    hidden = await bonus_hidden()
    saved = await db.cache.find_one({"_id": "naturist-bonus-2"})
    if saved and saved.get("photos"):
        fresh = saved.get("at", 0) > time.time() - (7 * 86400 if len(saved["photos"]) >= 20 and any(p.get("lgbt") for p in saved["photos"]) else 3600)
        if not fresh and not BONUS_REFRESH["busy"]:
            asyncio.create_task(refresh_bonus())
        uniq = [p for p in unique_photos(saved["photos"]) if photo_key(p["url"]) not in hidden]
        return {"photos": random.sample(uniq, len(uniq))}
    return await refresh_bonus()


BONUS_REFRESH = {"busy": False}


async def refresh_bonus():
    BONUS_REFRESH["busy"] = True
    try:
        return await _refresh_bonus()
    finally:
        BONUS_REFRESH["busy"] = False


async def _refresh_bonus():
    hidden = await bonus_hidden()
    saved = await db.cache.find_one({"_id": "naturist-bonus-2"})
    found, seen = [], set()
    api_ = "https://commons.wikimedia.org/w/api.php"
    async with httpx.AsyncClient(timeout=25, headers={"User-Agent": "tide.cool/1.0 (https://tide.cool; noisyboiler@googlemail.com)"}) as client:
        for term in BONUS_TERMS:
            pages_ = []
            for attempt in range(3):
                try:
                    r = await client.get(api_, params={"action": "query", "format": "json", "generator": "search", "gsrnamespace": 6, "gsrlimit": 20,
                                                       "gsrsearch": f"{term} filetype:bitmap", "prop": "imageinfo", "iiprop": "url|extmetadata|mime", "iiurlwidth": 800})
                    d = r.json()
                except (httpx.HTTPError, ValueError):
                    break
                if "too-busy" not in str((d.get("error") or {}).get("code", "")):
                    pages_ = ((d.get("query") or {}).get("pages") or {}).values()
                    break
                await asyncio.sleep(2 + attempt * 3)
            for pg in pages_:
                info = (pg.get("imageinfo") or [{}])[0]
                meta = info.get("extmetadata") or {}
                url = info.get("thumburl") or info.get("url")
                lic = (meta.get("LicenseShortName") or {}).get("value") or ""
                if not url or url in seen or info.get("mime") not in ("image/jpeg", "image/png", "image/webp") or not re.search(r"(?i)cc|public domain|pd", lic):
                    continue
                seen.add(url)
                found.append({"url": url, "title": pg["title"].removeprefix("File:").rsplit(".", 1)[0], "license": lic, "page": info.get("descriptionurl"),
                              "artist": strip_html((meta.get("Artist") or {}).get("value", ""))[:120] or None, "source": "Wikimedia Commons", "lgbt": bool(re.search(r"(?i)gay|lesbian", term))})
        if OPENVERSE["until"] < time.time():
            for term in BONUS_OPENVERSE:
                try:
                    r = await client.get("https://api.openverse.org/v1/images/", params={"q": term, "mature": "true", "page_size": 20})
                    rows = (r.json().get("results") or []) if r.status_code == 200 else []
                except (httpx.HTTPError, ValueError):
                    break
                for x in rows:
                    text = " ".join([x.get("title") or ""] + [t.get("name") or "" for t in x.get("tags") or []])
                    url = x.get("thumbnail") or x.get("url")
                    if not url or url in seen or NOT_ADULT_SAFE.search(text):
                        continue
                    seen.add(url)
                    lic = f"CC {(x.get('license') or '').upper()} {x.get('license_version') or ''}".strip().replace("CC PDM", "Public domain").replace("CC CC0", "CC0")
                    found.append({"url": url, "title": x.get("title") or term, "artist": (x.get("creator") or "")[:120] or None, "license": lic,
                                  "page": x.get("foreign_landing_url") or x.get("url"), "source": x.get("source"), "lgbt": bool(re.search(r"(?i)gay|lesbian", term))})
    random.shuffle(found)
    found.sort(key=lambda p: not p["lgbt"])
    keep = [p for p in unique_photos(list((saved or {}).get("photos", []))) if photo_key(p["url"]) not in hidden and await bonus_ok(p["url"]) is not False]
    for p in [p for p in unique_photos(found) if photo_key(p["url"]) not in hidden]:
        if len(keep) >= 80:
            break
        if len(unique_photos(keep + [p])) > len(keep) and await bonus_ok(p["url"]):
            keep.append(p)
    levels = {d["url"]: d.get("level") async for d in db.naturist_bonus_check.find({"url": {"$in": [p["url"] for p in keep]}}, {"_id": 0, "url": 1, "level": 1})}
    for p in keep:
        p["level"] = levels.get(p["url"]) or p.get("level")
    await db.cache.update_one({"_id": "naturist-bonus-2"}, {"$set": {"photos": keep, "at": time.time()}}, upsert=True)
    return {"photos": random.sample(keep, len(keep))}


class NudeRatingIn(BaseModel):
    key: str = Field(pattern=r"^-?\d{1,2}\.\d{4},-?\d{1,3}\.\d{4}$")
    device: str = Field(min_length=8, max_length=64, pattern=r"^[A-Za-z0-9-]+$")
    quiet: int = Field(ge=1, le=5)
    respect: int = Field(ge=1, le=5)
    lgbtq: Optional[bool] = None


async def lgbtq_osm() -> list:
    saved = await db.cache.find_one({"_id": "lgbtq-osm"})
    if saved and saved.get("at", 0) > time.time() - 30 * 86400:
        return saved["rows"]
    els = await overpass_json('[out:json][timeout:120];(nwr["natural"="beach"]["lgbtq"~"^(primary|welcome|friendly|yes|only)$"];nwr["natural"="beach"]["gay"~"^(yes|welcome|primary|only)$"];'
                              'nwr["nudism"]["lgbtq"~"^(primary|welcome|friendly|yes|only)$"];nwr["nudism"]["gay"~"^(yes|welcome|primary|only)$"];);out tags center 2000;')
    if els is None:
        await db.cache.update_one({"_id": "lgbtq-osm"}, {"$set": {"rows": (saved or {}).get("rows", []), "at": time.time() - 30 * 86400 + 3600}}, upsert=True)
        return (saved or {}).get("rows", [])
    rows = []
    for e in els:
        la, lo = (e.get("lat"), e.get("lon")) if e["type"] == "node" else ((e.get("center") or {}).get("lat"), (e.get("center") or {}).get("lon"))
        if la is not None:
            rows.append({"lat": la, "lon": lo, "name": e.get("tags", {}).get("name", "")})
    await db.cache.update_one({"_id": "lgbtq-osm"}, {"$set": {"rows": rows, "at": time.time()}}, upsert=True)
    return rows


LGBTQ_WIKI = ("Es Cavallet", "Elia Beach", "Herring Cove Beach", "Lady Bay Beach", "Hanlan's Point Beach", "Gunnison Beach", "Haulover Beach Park",
              "Black's Beach", "Little Beach (Maui)", "Maspalomas Dunes", "Praia 19", "Wreck Beach", "Fire Island Pines, New York", "Cherry Grove, New York",
              "Playa del Inglés", "Bakers Beach", "Baker Beach", "Mykonos", "Sitges", "Costa da Caparica", "Kiosk 7", "Spiaggia di Capocotta", "Playa de Torremolinos")


async def lgbtq_wiki() -> list:
    saved = await db.cache.find_one({"_id": "lgbtq-wiki"})
    if saved and saved.get("at", 0) > time.time() - 30 * 86400:
        return saved["rows"]
    rows = []
    try:
        async with httpx.AsyncClient(timeout=20, headers={"User-Agent": "tide.cool/1.0 (https://tide.cool; noisyboiler@googlemail.com)"}) as client:
            for title in LGBTQ_WIKI:
                r = await client.get(WIKI_API, params={"action": "query", "format": "json", "titles": title, "redirects": 1,
                                                       "prop": "coordinates|extracts|info", "explaintext": 1, "inprop": "url", "exlimit": "max"})
                for pg in ((r.json().get("query") or {}).get("pages") or {}).values():
                    text, co = pg.get("extract") or "", (pg.get("coordinates") or [{}])[0]
                    m = re.search(r"[^.]*\b(gay|LGBT\w*|lesbian|queer)\b[^.]*\.", text)
                    if m and co.get("lat") is not None:
                        rows.append({"lat": co["lat"], "lon": co["lon"], "name": pg["title"], "url": pg.get("fullurl"), "quote": re.sub(r"=+[^=]+=+", "", m.group(0)).strip()[:240]})
    except (httpx.HTTPError, ValueError) as exc:
        logger.info("lgbtq wiki: %s", exc)
        return (saved or {}).get("rows", [])
    await db.cache.update_one({"_id": "lgbtq-wiki"}, {"$set": {"rows": rows, "at": time.time()}}, upsert=True)
    return rows


async def lgbtq_tags(rows: list) -> dict:
    wiki = await lgbtq_wiki()
    osm = await lgbtq_osm()
    keys = [nude_key(r["lat"], r["lon"]) for r in rows]
    votes = {d["_id"]: d async for d in db.naturist_ratings.aggregate([{"$match": {"key": {"$in": keys}, "lgbtq": {"$in": [True, False]}}},
                                                                       {"$group": {"_id": "$key", "yes": {"$sum": {"$cond": ["$lgbtq", 1, 0]}}, "n": {"$sum": 1}}}])}
    out = {}
    for r, k in zip(rows, keys):
        w = next((o for o in wiki if km_between((o["lat"], o["lon"]), (r["lat"], r["lon"])) <= 3), None)
        if w:
            out[k] = f"Wikipedia: {w['name']}"
        elif any(abs(o["lat"] - r["lat"]) < 0.02 and abs(o["lon"] - r["lon"]) < 0.03 and km_between((o["lat"], o["lon"]), (r["lat"], r["lon"])) <= 1.5 for o in osm):
            out[k] = "OpenStreetMap"
        elif k in votes and votes[k]["yes"] >= 2 and votes[k]["yes"] * 2 > votes[k]["n"]:
            out[k] = f"{votes[k]['yes']} visitors"
    return out


@api.get("/naturist-league")
async def naturist_league(sort: str = Query(default="overall", pattern="^(overall|quiet|respect)$"), lgbtq: bool = False):
    score = {"overall": {"$add": ["$quiet", "$respect"]}, "quiet": "$quiet", "respect": "$respect"}[sort]
    rows = await db.naturist_ratings.aggregate([{"$group": {"_id": "$key", "quiet": {"$avg": "$quiet"}, "respect": {"$avg": "$respect"}, "n": {"$sum": 1}}},
                                                {"$addFields": {"score": score}}, {"$sort": {"score": -1, "n": -1}}, {"$limit": 300}]).to_list(300)
    world = {nude_key(r["lat"], r["lon"]): r for r in await naturist_world_rows()}
    out = [{**world[g["_id"]], "key": g["_id"], "rating": {"quiet": round(g["quiet"], 1), "respect": round(g["respect"], 1), "n": g["n"]}} for g in rows if g["_id"] in world]
    tags = await lgbtq_tags(out)
    for r in out:
        r["lgbtq"] = tags.get(r["key"])
    if lgbtq:
        out = [r for r in out if r["lgbtq"]]
    out.sort(key=lambda r: not r["lgbtq"])
    return {"items": out[:25], "sort": sort}


@api.get("/naturist-lgbtq")
async def naturist_lgbtq(lat: float = Query(ge=-90, le=90), lon: float = Query(ge=-180, le=180)):
    return {"lgbtq": (await lgbtq_tags([{"lat": lat, "lon": lon}])).get(nude_key(lat, lon))}


@api.post("/naturist-ratings")
async def rate_naturist(body: NudeRatingIn):
    await db.naturist_ratings.update_one({"key": body.key, "device": body.device},
                                         {"$set": {"key": body.key, "device": body.device, "quiet": body.quiet, "respect": body.respect, "at": now_iso(),
                                                   **({"lgbtq": body.lgbtq} if body.lgbtq is not None else {})}}, upsert=True)
    rows = await db.naturist_ratings.aggregate([{"$match": {"key": body.key}}, {"$group": {"_id": None, "quiet": {"$avg": "$quiet"}, "respect": {"$avg": "$respect"}, "n": {"$sum": 1}}}]).to_list(1)
    g = rows[0]
    return {"quiet": round(g["quiet"], 1), "respect": round(g["respect"], 1), "n": g["n"]}


NUDE_WORLD: dict = {}


async def naturist_world_rows() -> list:
    if NUDE_WORLD.get("at", 0) > time.time() - 7 * 86400:
        return NUDE_WORLD["rows"]
    saved = await db.naturist_world.find_one({"_id": "world"})
    if saved and saved.get("at", 0) > time.time() - 7 * 86400:
        if any(not r.get("slug") for r in saved["rows"]):
            await naturist_slugs(saved["rows"])
            await db.naturist_world.update_one({"_id": "world"}, {"$set": {"rows": saved["rows"]}})
        NUDE_WORLD.update(at=saved["at"], rows=saved["rows"])
        return saved["rows"]
    els = None
    async with httpx.AsyncClient(timeout=200, headers={"User-Agent": "tide.cool/1.0 (https://tide.cool)"}) as client:
        for url in BULK_OVERPASS:
            try:
                r = await client.post(url, data={"data": '[out:json][timeout:180];nwr["natural"="beach"]["nudism"~"^(yes|designated|customary|permissive)$"];out tags center;'})
                r.raise_for_status()
                els = r.json().get("elements")
                if els:
                    break
            except (httpx.HTTPError, ValueError):
                continue
    if not els:
        if saved:
            return saved["rows"]
        raise HTTPException(503, "Naturist beaches are out of reach right now")
    rows = []
    for e in els:
        t = e.get("tags", {})
        c = (e.get("lat"), e.get("lon")) if e["type"] == "node" else ((e.get("center") or {}).get("lat"), (e.get("center") or {}).get("lon"))
        if c[0] is not None:
            rows.append({"name": t.get("name:en") or t.get("name") or "naturist beach", "lat": round(c[0], 5), "lon": round(c[1], 5), "nudism": t.get("nudism")})
    seen = {(round(r["lat"], 2), round(r["lon"], 2)) for r in rows}
    async for b in db.beaches.find({"naturist": True}, {"_id": 0, "name": 1, "lat": 1, "lon": 1}):
        if (round(b["lat"], 2), round(b["lon"], 2)) not in seen:
            rows.append({"name": b["name"], "lat": b["lat"], "lon": b["lon"], "nudism": "yes"})
    await naturist_slugs(rows)
    now = time.time()
    await db.naturist_world.update_one({"_id": "world"}, {"$set": {"rows": rows, "at": now}}, upsert=True)
    NUDE_WORLD.update(at=now, rows=rows)
    return rows


async def on_sea(rows: list) -> list:
    sea = {g["cell"] for g in await sea_grid() if g.get("temp") is not None}
    cell = lambda a, o: f"{math.floor(a / GRID) * GRID},{math.floor(o / GRID) * GRID}"
    return [r for r in rows if any(cell(r["lat"] + da, r["lon"] + do) in sea for da in (-GRID, 0, GRID) for do in (-GRID, 0, GRID))]


async def beach_at(lat: float, lon: float, km: float = 0.6) -> Optional[dict]:
    d = km / 111
    near = await db.beaches.find({"lat": {"$gte": lat - d, "$lte": lat + d}, "lon": {"$gte": lon - d * 2, "$lte": lon + d * 2}},
                                 {"_id": 0, "slug": 1, "lat": 1, "lon": 1, "photo_count": 1}).to_list(50)
    near = [(km_between((lat, lon), (b["lat"], b["lon"])), b) for b in near]
    near = [t for t in near if t[0] <= km]
    return min(near, key=lambda t: t[0])[1] if near else None


async def naturist_slugs(rows: list) -> None:
    for r in rows:
        if r.get("slug"):
            continue
        b = await beach_at(r["lat"], r["lon"])
        if not b:
            made = await remember_beaches([{"name": r["name"] if r["name"] != "naturist beach" else "Naturist beach", "lat": r["lat"], "lon": r["lon"], "naturist": True}], fetch=False)
            b = made[0] if made else None
        if b:
            r["slug"] = b["slug"]


@api.get("/naturist-world")
async def naturist_world():
    rows = await on_sea(await naturist_world_rows())
    tags = await lgbtq_tags(rows)
    return {"items": [{**r, "lgbtq": tags.get(nude_key(r["lat"], r["lon"]))} for r in rows]}


@api.get("/naturist-spot")
async def naturist_spot(lat: float = Query(ge=-90, le=90), lon: float = Query(ge=-180, le=180), name: str = Query(max_length=200), nudism: str = Query(default="yes", max_length=20)):
    return (await naturist_extras([{"name": name, "lat": lat, "lon": lon, "nudism": nudism, "km": None}]))[0]


async def no_people(photos: list) -> list:
    """Drops Commons photos whose categories show people; unchecked ones stay if Commons is slow."""
    try:
        safe = await asyncio.wait_for(safe_photo_pages([p.get("page") or "" for p in photos]), 6)
    except asyncio.TimeoutError:
        safe = {d["page"]: d["safe"] async for d in db.photo_safety.find({"page": {"$in": [p.get("page") for p in photos if p.get("page")]}, "safe": {"$exists": True}}, {"_id": 0})}
    return [p for p in photos if safe.get(p.get("page") or "") is not False]


@api.get("/naturist-top")
async def naturist_top():
    rows = await db.naturist_ratings.aggregate([{"$group": {"_id": "$key", "quiet": {"$avg": "$quiet"}, "respect": {"$avg": "$respect"}, "n": {"$sum": 1}}},
                                                {"$addFields": {"score": {"$add": ["$quiet", "$respect"]}}}, {"$sort": {"score": -1, "n": -1}}, {"$limit": 40}]).to_list(40)
    world = {nude_key(r["lat"], r["lon"]): r for r in await on_sea(await naturist_world_rows())}
    out = [{**world[g["_id"]], "key": g["_id"], "rating": {"quiet": round(g["quiet"], 1), "respect": round(g["respect"], 1), "n": g["n"]}} for g in rows if g["_id"] in world]
    return {"items": out[:5]}


@api.get("/naturist-beaches")
async def naturist_beaches(lat: Optional[float] = Query(None, ge=-90, le=90), lon: Optional[float] = Query(None, ge=-180, le=180)):
    key = (round(lat), round(lon)) if lat is not None and lon is not None else None
    hit = NUDIST_CACHE.get(key)
    if hit and hit[0] > time.time() - 86400:
        return {"items": await naturist_extras([dict(r) for r in hit[1]]), "near": bool(key)}
    els = None
    if key:
        els = await overpass_json(f'[out:json][timeout:40];nwr["natural"="beach"]["nudism"~"^(yes|designated|customary)$"](around:150000,{lat},{lon});out tags center 60;')
        if els is not None and len(els) < 5:
            els = await overpass_json(f'[out:json][timeout:60];nwr["natural"="beach"]["nudism"~"^(yes|designated)$"]["name"](around:700000,{lat},{lon});out tags center 80;') or els
    if not els:
        els = await overpass_json('[out:json][timeout:90];nwr["natural"="beach"]["nudism"="designated"]["name"](35,-10,60,30);out tags center 40;')
    if els is None:
        old = await db.cache.find_one({"_id": f"nudist:{key}"})
        if not old:
            raise HTTPException(503, "Naturist beaches are out of reach right now")
        return {"items": await naturist_extras([dict(r) for r in old["rows"]]), "near": bool(key), "saved_at": old["saved"]}
    rows = []
    for e in els:
        t = e.get("tags", {})
        c = (e.get("lat"), e.get("lon")) if e["type"] == "node" else ((e.get("center") or {}).get("lat"), (e.get("center") or {}).get("lon"))
        if c[0] is None:
            continue
        rows.append({"name": t.get("name:en") or t.get("name") or "naturist beach", "lat": c[0], "lon": c[1], "nudism": t.get("nudism"),
                     "km": round(km_between((lat, lon), c), 1) if key else None})
    rows = await on_sea(rows)
    rows.sort(key=lambda r: (r["km"] if r["km"] is not None else 0, r["name"]))
    rows = rows[:40]
    NUDE_KNOWN.update(nude_key(r["lat"], r["lon"]) for r in rows)
    NUDIST_CACHE[key] = (time.time(), rows)
    await db.cache.update_one({"_id": f"nudist:{key}"}, {"$set": {"rows": rows, "saved": now_iso()}}, upsert=True)
    return {"items": await naturist_extras([dict(r) for r in rows]), "near": bool(key)}


@api.get("/warmest-beach")
async def warmest_beach():
    cells = sorted((g for g in await sea_grid() if g.get("temp") is not None), key=lambda g: -g["temp"])[:40]
    for g in cells:
        b = await photo_beach_in(g)
        if b:
            return {**b, "water_temp": round(g["temp"], 1), "wave_height": g.get("wave"), "warmest_anywhere": round(cells[0]["temp"], 1),
                    "hazard": sea_hazard(b["lat"], b["lon"], datetime.now(timezone.utc).month)}
    return {"slug": None}


WARM_LEAGUE: dict = {}


@api.get("/warmest-league")
async def warmest_league():
    if WARM_LEAGUE.get("at", 0) > time.time() - 1800:
        return WARM_LEAGUE["data"]
    cells = sorted((g for g in await sea_grid() if g.get("temp") is not None), key=lambda g: -g["temp"])[:500]
    items, per = [], {}
    for g in cells:
        b = await photo_beach_in(g)
        if not b:
            continue
        country = (b.get("area") or "").split(",")[-1].strip()
        if per.get(country, 0) >= 2:
            continue
        per[country] = per.get(country, 0) + 1
        items.append({"slug": b["slug"], "name": b["name"], "area": b.get("area") or "", "photo": b["photo"], "water_temp": round(g["temp"], 1), "wave_height": g.get("wave")})
        if len(items) == 20:
            break
    data = {"items": items}
    if items:
        WARM_LEAGUE.update(at=time.time(), data=data)
    return data


DRIVE_KM = 60
NEAR_ME_CACHE: dict = {}


@api.get("/calmest-near")
async def calmest_near(lat: float = Query(ge=-90, le=90), lon: float = Query(ge=-180, le=180)):
    here = (round(lat, 1), round(lon, 1))
    key = (*here, datetime.now(timezone.utc).strftime("%Y-%m-%dT%H"))
    if key in NEAR_ME_CACHE:
        return NEAR_ME_CACHE[key]
    lon_span = min(DRIVE_KM / (111 * max(math.cos(math.radians(here[0])), 0.2)), 3)
    try:
        found = await nominatim_beaches("beach", near=here, span=(DRIVE_KM / 111, lon_span), limit=40)
    except (httpx.HTTPError, ValueError):
        found = []
    known = await db.beaches.find({"lat": {"$gt": here[0] - 0.6, "$lt": here[0] + 0.6}, "lon": {"$gt": here[1] - lon_span, "$lt": here[1] + lon_span}, "naturist": {"$ne": True}},
                                  {"_id": 0, "slug": 1, "name": 1, "area": 1, "lat": 1, "lon": 1}).to_list(400)
    picks: dict = {}
    for row in found + known:
        d = km_between(here, (row["lat"], row["lon"]))
        if row["name"].strip().lower() in GENERIC_BEACH or d > DRIVE_KM or re.search(NUDE_NAME, row["name"]):
            continue
        k = (row["name"].strip().lower(), round(row["lat"], 2))
        if k not in picks:
            picks[k] = {**row, "km": round(d, 1)}
    cands = sorted(picks.values(), key=lambda r: r["km"])[:30]
    sem = asyncio.Semaphore(8)
    async with httpx.AsyncClient(timeout=8) as client:
        async def one(r):
            async with sem:
                return r, await cached_conditions(client, r["lat"], r["lon"])
        rows = await asyncio.gather(*(one(r) for r in cands))
    rated = [(r, c) for r, c in rows if c and c.get("wave_height") is not None]
    best = None
    if rated:
        r, c = min(rated, key=lambda x: (x[1]["wave_height"], x[0]["km"]))
        if not r.get("slug"):
            r = ((await remember_beaches([r])) or [None])[0]
        best = r and {k: r[k] for k in ("slug", "name", "area", "km", "lat", "lon")} | {"wave_height": c["wave_height"], "water_temp": c.get("water_temp"),
                                                                       "rating": swim_rating(c["wave_height"]), "safety": swim_safety(c)}
    calm = sorted([(r, c) for r, c in rated if swim_safety(c, r["lat"])["level"] in ("ok", "warn") and c["wave_height"] < 0.5 and c.get("water_temp") is not None], key=lambda x: x[0]["km"])
    rest = sorted([x for x in rated if x not in calm], key=lambda x: (x[1]["wave_height"], x[0]["km"]))
    trio = []
    for r, c in (calm + rest)[:3]:
        is_calm = (r, c) in calm
        if not r.get("slug"):
            r = ((await remember_beaches([r])) or [None])[0]
            if not r:
                continue
        trio.append({k: r[k] for k in ("slug", "name", "area", "km", "lat", "lon")} | {"wave_height": c["wave_height"], "water_temp": c.get("water_temp"),
                    "rating": swim_rating(c["wave_height"]), "safety": swim_safety(c, r["lat"]), "calm": is_calm})
    result = {"beach": best, "beaches": trio, "checked": len(rated), "radius_km": DRIVE_KM}
    if len(NEAR_ME_CACHE) > 2000:
        NEAR_ME_CACHE.clear()
    NEAR_ME_CACHE[key] = result
    return result


WEEKEND_CACHE: dict = {}


def daytime_means(h: dict, field: str) -> dict:
    days: dict = {}
    for t, v in zip(h.get("time") or [], h.get(field) or []):
        if v is not None and 9 <= int(t[11:13]) <= 18:
            days.setdefault(t[:10], []).append(v)
    return {d: round(sum(v) / len(v), 2) for d, v in days.items()}


async def week_forecast(client: httpx.AsyncClient, lat: float, lon: float) -> dict:
    key = (*sea_cell(lat, lon), slot())
    if key in WEEKEND_CACHE:
        return WEEKEND_CACHE[key]

    async def fetch():
        r = await client.get("https://marine-api.open-meteo.com/v1/marine", params={
            "latitude": key[0], "longitude": key[1], "hourly": "wave_height,sea_surface_temperature", "forecast_days": 7, "timezone": "auto"})
        r.raise_for_status()
        h = r.json().get("hourly") or {}
        return {"waves": daytime_means(h, "wave_height"), "temps": daytime_means(h, "sea_surface_temperature")}
    try:
        week = await once(("week", *key), fetch)
    except (httpx.HTTPError, ValueError):
        return {"waves": {}, "temps": {}}
    if len(WEEKEND_CACHE) > 5000:
        WEEKEND_CACHE.clear()
    WEEKEND_CACHE[key] = week
    return week


async def weekend_waves(client: httpx.AsyncClient, lat: float, lon: float) -> dict:
    return (await week_forecast(client, lat, lon))["waves"]


@api.get("/beach-pages/{slug}/swim")
async def beach_swim(slug: str):
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "lat": 1, "lon": 1})
    if not b:
        raise HTTPException(404, "Beach not found")
    async with httpx.AsyncClient(timeout=10) as client:
        now_c, week = await asyncio.gather(cached_conditions(client, b["lat"], b["lon"]), week_forecast(client, b["lat"], b["lon"]))
    today = datetime.now(timezone.utc)
    current = None
    if now_c and now_c.get("wave_height") is not None and now_c.get("water_temp") is not None:
        current = swim_score(now_c["water_temp"], now_c["wave_height"], daylight_hours(b["lat"], today))
    days = []
    for iso in sorted(set(week["waves"]) & set(week["temps"])):
        light = daylight_hours(b["lat"], datetime.fromisoformat(iso))
        days.append({"date": iso, "label": datetime.fromisoformat(iso).strftime("%a"), **swim_score(week["temps"][iso], week["waves"][iso], light)})
    return {"current": current, "days": days}


@api.get("/weekend")
async def weekend_forecast(slugs: str = Query(min_length=1, max_length=6000)):
    wanted = [x for x in dict.fromkeys(slugs.split(",")) if x][:40]
    docs = await db.beaches.find({"slug": {"$in": wanted}}, {"_id": 0, "slug": 1, "name": 1, "lat": 1, "lon": 1}).to_list(40)
    sem = asyncio.Semaphore(8)
    async with httpx.AsyncClient(timeout=10) as client:
        async def one(d):
            async with sem:
                return d, await weekend_waves(client, d["lat"], d["lon"])
        rows = await asyncio.gather(*(one(d) for d in docs))
    today = datetime.now(timezone.utc).date()
    weekend = [today + timedelta(days=i) for i in range(7) if (today + timedelta(days=i)).weekday() in (5, 6)][:2]
    out = []
    for day in sorted(weekend):
        iso = day.isoformat()
        ranked = sorted(((d, w[iso]) for d, w in rows if iso in w), key=lambda x: x[1])[:3]
        out.append({"date": iso, "label": day.strftime("%A"), "beaches": [{"slug": d["slug"], "name": d["name"], "wave_height": w, "rating": swim_rating(w)} for d, w in ranked]})
    return {"days": out, "checked": len(docs)}


NEARBY_CACHE: dict = {}
GENERIC_BEACH = ("beach", "strand", "plage", "playa", "spiaggia", "praia")


@api.get("/beach-pages/{slug}/nearby")
async def nearby_beaches(slug: str):
    day = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H")
    if (slug, day) in NEARBY_CACHE:
        return NEARBY_CACHE[(slug, day)]
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "slug": 1, "name": 1, "lat": 1, "lon": 1})
    if not b:
        raise HTTPException(404, "Beach not found")
    here = (b["lat"], b["lon"])
    try:
        found = await find_beaches("beach", near=(round(here[0], 2), round(here[1], 2)))
    except HTTPException:
        found = []
    known = await db.beaches.find({"slug": {"$ne": slug}, "lat": {"$gt": here[0] - 0.5, "$lt": here[0] + 0.5}, "lon": {"$gt": here[1] - 0.8, "$lt": here[1] + 0.8}},
                                  {"_id": 0, "slug": 1, "name": 1, "area": 1, "lat": 1, "lon": 1, "unnamed": 1}).to_list(500)
    picks: dict = {}
    for row in found + known:
        name = row["name"].strip()
        d = km_between(here, (row["lat"], row["lon"]))
        if name.lower() in GENERIC_BEACH or name.lower() == b["name"].lower() or d < 0.3 or d > 40:
            continue
        if name.lower() not in picks or d < picks[name.lower()]["km"]:
            picks[name.lower()] = {**row, "km": round(d, 1)}
    nearest = sorted(picks.values(), key=lambda r: r["km"] + (15 if r.pop("unnamed", False) else 0))[:6]
    rows = await remember_beaches([r for r in nearest if not r.get("slug")])
    slugs = {(r["lat"], r["lon"]): r["slug"] for r in rows}
    async with httpx.AsyncClient(timeout=8) as client:
        conds = await asyncio.gather(*(sea_conditions(client, round(r["lat"], 3), round(r["lon"], 3)) for r in nearest))
    items = []
    for r, c in zip(nearest, conds):
        wave = (c or {}).get("wave_height")
        items.append({"slug": r.get("slug") or slugs[(r["lat"], r["lon"])], "name": r["name"], "area": r.get("area", ""), "km": r["km"],
                      "wave_height": wave, "rating": swim_rating(wave) if wave is not None else None})
    result = {"items": items}
    if len(NEARBY_CACHE) > 2000:
        NEARBY_CACHE.clear()
    NEARBY_CACHE[(slug, day)] = result
    return result


CALMER_CACHE: dict = {}


@api.get("/beach-pages/{slug}/calmer")
async def calmer_nearby(slug: str):
    key = (slug, slot())
    if key in CALMER_CACHE:
        return CALMER_CACHE[key]
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "slug": 1, "lat": 1, "lon": 1})
    if not b:
        raise HTTPException(404, "Beach not found")
    here = (b["lat"], b["lon"])
    span = 0.36 / max(math.cos(math.radians(here[0])), 0.2)
    known = await db.beaches.find({"slug": {"$ne": slug}, "lat": {"$gt": here[0] - 0.36, "$lt": here[0] + 0.36}, "lon": {"$gt": here[1] - span, "$lt": here[1] + span}},
                                  {"_id": 0, "slug": 1, "name": 1, "area": 1, "lat": 1, "lon": 1}).to_list(800)
    by_cell: dict = {}
    for d in sorted(known, key=lambda d: km_between(here, (d["lat"], d["lon"]))):
        km = km_between(here, (d["lat"], d["lon"]))
        if km <= 40 and d["name"].strip().lower() not in GENERIC_BEACH:
            by_cell.setdefault(sea_cell(d["lat"], d["lon"]), {**d, "km": round(km, 1)})
    cands = list(by_cell.values())[:30]
    async with httpx.AsyncClient(timeout=8) as client:
        mine = await cached_conditions(client, here[0], here[1])
        conds = await asyncio.gather(*(cached_conditions(client, d["lat"], d["lon"]) for d in cands), return_exceptions=True)
    limit = min(1.25, (mine or {}).get("wave_height") or 1.25)
    ok = [(d, c) for d, c in zip(cands, conds) if isinstance(c, dict) and c.get("wave_height") is not None and c["wave_height"] < limit]
    best = min(ok, key=lambda x: (x[1]["wave_height"], x[0]["km"]), default=None)
    failed = sum(1 for c in conds if not isinstance(c, dict))
    if not best and cands and failed == len(cands):
        raise HTTPException(503, "Sea conditions are out of reach right now")
    result = {"beach": {**best[0], "wave_height": best[1]["wave_height"], "water_temp": best[1].get("water_temp"), "rating": swim_rating(best[1]["wave_height"]),
                        "safety": swim_safety(best[1])} if best else None, "checked": len(cands)}
    if len(CALMER_CACHE) > 2000:
        CALMER_CACHE.clear()
    if not failed:
        CALMER_CACHE[key] = result
    return result


PLACE_TAGS = ["place:city", "place:town", "place:village", "place:hamlet", "place:island", "place:suburb"]
MAP_SEARCH_CACHE: dict = {}


async def photon_places(q: str) -> list[dict]:
    async with httpx.AsyncClient(timeout=6, headers=OSM_HEADERS) as client:
        r = await client.get("https://photon.komoot.io/api/", params=[("q", q), ("limit", "6"), ("lang", "en"), *(("osm_tag", t) for t in PLACE_TAGS)])
    r.raise_for_status()
    out = []
    for f in r.json().get("features") or []:
        p, c = f.get("properties") or {}, (f.get("geometry") or {}).get("coordinates")
        if p.get("name") and c:
            out.append({"kind": "place", "name": p["name"], "area": osm_area(None, p.get("county") or p.get("state"), p.get("country")), "lat": c[1], "lon": c[0],
                        "zoom": {"city": 11, "island": 10}.get(p.get("osm_value"), 13)})
    return out


@api.get("/map-search")
async def map_search(q: str = Query(min_length=2, max_length=80)):
    key = q.strip().lower()
    if key in MAP_SEARCH_CACHE:
        return MAP_SEARCH_CACHE[key]
    words = [re.escape(w) for w in q.strip().split() if w]
    beaches = await db.beaches.find({"$and": [{"name": {"$regex": w, "$options": "i"}} for w in words]},
                                    {"_id": 0, "slug": 1, "name": 1, "area": 1, "lat": 1, "lon": 1}).sort("views", -1).limit(6).to_list(6)
    if not beaches and len(words) > 1:
        beaches = await db.beaches.find({"$and": [{"$or": [{"name": {"$regex": w, "$options": "i"}}, {"area": {"$regex": w, "$options": "i"}}]} for w in words],
                                         "name": {"$regex": words[0], "$options": "i"}},
                                        {"_id": 0, "slug": 1, "name": 1, "area": 1, "lat": 1, "lon": 1}).sort("views", -1).limit(6).to_list(6)
    if not beaches:
        beaches = await db.beaches.find({"$and": [{"area": {"$regex": w, "$options": "i"}} for w in words]},
                                        {"_id": 0, "slug": 1, "name": 1, "area": 1, "lat": 1, "lon": 1}).sort("views", -1).limit(4).to_list(4)
    try:
        places = await photon_places(q.strip())
    except (httpx.HTTPError, ValueError):
        try:
            places = [{"kind": "place", "zoom": 12, **r} for r in await nominatim_beaches(q.strip(), limit=8, types=("city", "town", "village", "hamlet", "island", "suburb", "administrative"))][:6]
        except (httpx.HTTPError, ValueError):
            places = []
    items = [{"kind": "beach", "zoom": 14, **b} for b in beaches] + places
    items.sort(key=lambda x: x["name"].lower() != key)
    result = {"items": items}
    if places or beaches:
        if len(MAP_SEARCH_CACHE) > 3000:
            MAP_SEARCH_CACHE.clear()
        MAP_SEARCH_CACHE[key] = result
    return result


COVE_RE = re.compile(r"\b(cove|cala|calanque|caleta|enseada|prainha|calita|crique|anse|porthole|zawn)\b", re.I)
COLLECTIONS = {
    "surf": {"title": "surf today", "blurb": "rideable waves of 1 to 2.5 m from today's sea readings. for surfers, not swimmers: check local conditions"},
    "family": {"title": "calm for families", "blurb": "flat water under half a metre and the warmest seas right now"},
    "coves": {"title": "hidden coves", "blurb": "small coves, calas and calanques tucked into the coast"},
    "baltic": {"title": "Baltic summer", "blurb": "long sandy Baltic shores where the water warms up most in summer: Polish dunes, the Curonian Spit, Jūrmala, Pärnu and the German islands"},
    "accessible": {"title": "accessible beaches", "blurb": "beaches mapped with step-free access, beach wheelchairs, accessible toilets or disabled parking. from OpenStreetMap, growing as more beaches are checked"},
    "dogs": {"title": "dog-friendly beaches", "blurb": "beaches where OpenStreetMap says dogs are welcome, on a lead or at certain times of year. always check the signs on the day"},
    "polar": {"title": "ice and penguins", "blurb": "the wildest beaches at the ends of the earth, from Antarctic penguin shores to Arctic ice coasts, with live cams from the polar stations. look, don't swim"},
}
COLLECTION_CACHE: dict = {}
BEACH_ROW = {"_id": 0, "slug": 1, "name": 1, "area": 1, "lat": 1, "lon": 1, "views": 1}


async def polar_cams() -> list[dict]:
    hit = WEBCAM_CACHE.get("polar")
    if hit and hit[0] > time.time() - 480:
        return hit[1]
    cams: list[dict] = []
    for bbox in ("-50,180,-90,-180", "90,180,63,-180"):
        try:
            rows = await windy({"bbox": bbox, "zoom": 3, "limit": 50, "include": "images,location,player,urls,categories"})
        except HTTPException:
            rows = []
        cams += [c for c in (cam_row(x) for x in rows) if c and c["lat"] is not None]
    WEBCAM_CACHE["polar"] = (time.time(), cams)
    return cams


async def polar_collection() -> list[dict]:
    rows = await db.beaches.find({"$or": [{"lat": {"$lte": -50}}, {"lat": {"$gte": 63}}]}, {**BEACH_ROW, "photo_count": 1}).to_list(3000)
    cams = await polar_cams()
    for b in rows:
        near = min(((km_between((b["lat"], b["lon"]), (c["lat"], c["lon"])), c) for c in cams), key=lambda x: x[0], default=None)
        b["cam"] = {k: near[1][k] for k in ("id", "title", "preview", "link", "live")} if near and near[0] <= 40 else None
    rows.sort(key=lambda b: (not b["cam"], b["lat"] > -60, not b.get("photo_count"), -abs(b["lat"])))
    return rows[:120]


BALTIC_SAND = re.compile(r"(?i)sand|plaż|plaz|pludmal|paplūd|paplud|rand\b|strand|hiekka|düne|dune|kopos|kopa|smiltyn|nida|jūrmal|jurmal|pärnu|parnu|sopot|łeba|leba|hel\b|usedom|rügen|ruegen|warnem|ahlbeck|heringsdorf|binz|palanga|liepāj|liepaj|ventspil|saulkrast|pirita|narva|yyteri|hanko|åhus|ystad|falsterbo|tylösand|böda|tofta|sudersand")
BALTIC_SKIP = re.compile(r"(?i)nudy|naturis|nudist|fkk|psów|psow|dog|hunde|koer|suņ|šun|\d")
BALTIC_WARM = re.compile(r"(?i)poland|lithuania|latvia|pärnu|parnu|gulf of riga|riga|mecklenburg|kaliningrad|jūrmala|jurmala|saulkrasti")


async def baltic_collection() -> list[dict]:
    rows = await db.beaches.find({"lat": {"$gte": 53.8, "$lte": 66.0}, "lon": {"$gte": 10.3, "$lte": 30.5}, "area": {"$not": re.compile("Norway")}},
                                 {**BEACH_ROW, "photo_count": 1}).to_list(5000)
    cells = {g["cell"]: g for g in await sea_grid()}
    def score(b: dict) -> float:
        t = (cells.get(grid_key(b["lat"], b["lon"])) or {}).get("temp")
        b["temp"] = t
        return (3 if BALTIC_SAND.search(f"{b['name']} {b['area']}") else 0) + (2 if BALTIC_WARM.search(b["area"]) else 0) \
            + (1.5 if b.get("photo_count") else 0) - max(0, b["lat"] - 56) * 0.4 + (t or 0) * 0.1 + min(b.get("views") or 0, 50) / 50
    rows = [b for b in rows if not BALTIC_SKIP.search(b["name"])]
    rows.sort(key=score, reverse=True)
    out, per_town = [], {}
    for b in rows:
        town = b["area"].split(",")[0].strip().lower()
        if per_town.get(town, 0) >= 2:
            continue
        per_town[town] = per_town.get(town, 0) + 1
        out.append(b)
    return out[:120]


async def checked_collection(q: dict, sort: list) -> list[dict]:
    docs = await db.beach_access.find({"v": 3, **q}, {"_id": 0, "slug": 1, "access_score": 1, "dogs": 1, "accessibility": 1}).sort(sort).limit(200).to_list(200)
    rows = {b["slug"]: b for b in await db.beaches.find({"slug": {"$in": [d["slug"] for d in docs]}}, BEACH_ROW).to_list(200)}
    return [{**rows[d["slug"]], "note": access_note(d)} for d in docs if d["slug"] in rows][:120]


DOG_TEXT = {"yes": "dogs welcome", "leashed": "dogs on a lead", "designated": "dog beach", "unleashed": "dogs off the lead", "no": "no dogs"}


def access_note(d: dict) -> str:
    a, g = d.get("accessibility") or {}, d.get("dogs") or {}
    bits = [a.get("step_free") and ("partly step-free" if a["step_free"] == "limited" else "step-free"), a.get("beach_wheelchair") and "beach wheelchairs",
            a.get("accessible_toilets") and "accessible toilets", a.get("accessible_parking") and "disabled parking",
            DOG_TEXT.get(g.get("rule") or ""), g.get("when") and f"dogs: {g['when']}"]
    return " · ".join(x for x in bits if x)


async def collection_rows(key: str) -> list[dict]:
    if key == "accessible":
        return await checked_collection({"access_score": {"$gt": 0}}, [("access_score", -1)])
    if key == "dogs":
        return await checked_collection({"$or": [{"dogs.rule": {"$in": ["yes", "leashed", "designated", "unleashed"]}}, {"dogs.when": {"$nin": [None, ""]}}]}, [("dogs.rule", 1)])
    if key == "baltic":
        return await baltic_collection()
    if key == "polar":
        return await polar_collection()
    if key == "coves":
        rows = await db.beaches.find({"name": COVE_RE, "photo_count": {"$gt": 0}}, BEACH_ROW).sort([("photo_count", -1), ("views", -1)]).limit(120).to_list(120)
        return rows
    cells = await sea_grid()
    if key == "surf":
        good = {g["cell"]: g for g in cells if g.get("wave") is not None and 0.6 <= g["wave"] <= 3.2}
        rank = lambda g: abs(g["wave"] - 1.5) - 0.15 * (g.get("period") or 8)
    else:
        good = {g["cell"]: g for g in cells if g.get("wave") is not None and g["wave"] < 0.9 and g.get("temp") is not None and g["temp"] >= 15}
        rank = lambda g: -g["temp"] + g["wave"]
    picked: list[dict] = []
    for cell in sorted(good, key=lambda c: rank(good[c]))[:150]:
        g = good[cell]
        la, lo = (float(x) for x in cell.split(","))
        near = await db.beaches.find({"lat": {"$gte": la, "$lt": la + GRID}, "lon": {"$gte": lo, "$lt": lo + GRID}}, BEACH_ROW).sort("views", -1).limit(2).to_list(2)
        picked += [{**b, "wave": g["wave"], "temp": g.get("temp"), "period": g.get("period")} for b in near]
        if len(picked) >= 120:
            break
    return picked


READ_SEM = asyncio.Semaphore(6)


async def own_reading(client: httpx.AsyncClient, b: dict) -> Optional[dict]:
    async with READ_SEM:
        try:
            c = await cached_conditions(client, b["lat"], b["lon"])
        except Exception:
            return None
    return c if isinstance(c, dict) and (c.get("wave_height") is not None or c.get("water_temp") is not None) else None


class ReadingsIn(BaseModel):
    slugs: list[str] = Field(max_length=80)


@api.post("/beach-readings")
async def beach_readings(body: ReadingsIn):
    rows = await db.beaches.find({"slug": {"$in": body.slugs}}, {"_id": 0, "slug": 1, "lat": 1, "lon": 1}).to_list(80)
    async with httpx.AsyncClient(timeout=8) as client:
        reads = await asyncio.gather(*(own_reading(client, b) for b in rows))
    return {"items": {b["slug"]: {"temp": c.get("water_temp"), "wave": c.get("wave_height"), "period": c.get("wave_period")} for b, c in zip(rows, reads) if c}}


@api.get("/collections")
async def collections_index():
    return {"items": [{"key": k, **v} for k, v in COLLECTIONS.items()]}


@api.get("/collections/{key}")
async def collection(key: str):
    if key not in COLLECTIONS:
        raise HTTPException(404, "No such collection")
    hit = COLLECTION_CACHE.get(key)
    if hit and hit[0] > time.time() - (480 if key == "polar" else 1200):
        return hit[1]
    rows = await collection_rows(key)
    if key not in ("coves", "polar", "baltic", "accessible", "dogs"):
        async with httpx.AsyncClient(timeout=8) as client:
            reads = await asyncio.gather(*(own_reading(client, b) for b in rows[:90]))
        fits = (lambda c: c.get("wave_height") is not None and 1.0 <= c["wave_height"] <= 2.5) if key == "surf" else (
            lambda c: c.get("wave_height") is not None and c["wave_height"] < 0.5 and (c.get("water_temp") or 0) >= 17)
        rows = [{**b, "wave": c["wave_height"], "temp": c.get("water_temp"), "period": c.get("wave_period")} for b, c in zip(rows, reads) if c and fits(c)]
    covers = await asyncio.gather(*(beach_cover(b) for b in rows[:60]), return_exceptions=True)
    items = [{**{k: v for k, v in b.items() if k not in ("views", "photo_count")}, "photo": (c or {}).get("url") if isinstance(c, dict) else None} for b, c in zip(rows, covers)]
    if key == "polar":
        items = [{**x, "photo": x["photo"] or (x.get("cam") or {}).get("preview")} for x in items]
    items = [x for x in items if x["photo"]] + [x for x in items if not x["photo"]]
    result = {"key": key, **COLLECTIONS[key], "items": items[:48]}
    if key == "polar":
        cams = await polar_cams()
        result["cams"] = sorted(cams, key=lambda c: c["lat"])[:12]
    if items:
        COLLECTION_CACHE[key] = (time.time(), result)
    return result


WINDY_URL = "https://api.windy.com/webcams/api/v3/webcams"
WEBCAM_CACHE: dict = {}


def first_str(*vals):
    return next((v for v in vals if isinstance(v, str) and v), None)


def cam_row(w: dict, here: Optional[tuple] = None) -> Optional[dict]:
    loc, cur, player, urls = w.get("location") or {}, (w.get("images") or {}).get("current") or {}, w.get("player") or {}, w.get("urls") or {}
    preview = first_str(cur.get("preview"), cur.get("thumbnail"))
    link = first_str(player.get("live"), player.get("day"), urls.get("detail"))
    if not preview or not link or not player.get("live") or w.get("status") not in (None, "active"):
        return None
    lat, lon = loc.get("latitude"), loc.get("longitude")
    return {"id": w.get("webcamId"), "title": w.get("title") or "webcam", "preview": preview, "link": link, "detail": first_str(urls.get("detail")),
            "live": bool(player.get("live")), "lat": lat, "lon": lon, "place": ", ".join(x for x in (loc.get("city"), loc.get("country")) if x),
            "km": round(km_between(here, (lat or here[0], lon or here[1])), 1) if here else None,
            "beach": any((c.get("id") if isinstance(c, dict) else c) in ("beach", "coast") for c in w.get("categories") or []), "updated": w.get("lastUpdatedOn")}


async def windy(params: dict) -> list[dict]:
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            r = await client.get(WINDY_URL, headers={"x-windy-api-key": os.environ["WINDY_API_KEY"]}, params={"lang": "en", **params})
        r.raise_for_status()
        return r.json().get("webcams") or []
    except httpx.HTTPStatusError as exc:
        logger.info("windy webcams: HTTP %s", exc.response.status_code)
        raise HTTPException(502, "Webcams are out of reach right now")
    except (httpx.HTTPError, ValueError):
        raise HTTPException(502, "Webcams are out of reach right now")


NUDE_CAMS: dict = {}


@api.get("/naturist-cams")
async def naturist_cams(lat: float = Query(ge=-90, le=90), lon: float = Query(ge=-180, le=180)):
    key = (round(lat, 2), round(lon, 2))
    hit = NUDE_CAMS.get(key)
    if hit and hit[0] > time.time() - 21600:
        return hit[1]
    cams = []
    for radius in (15, 40):
        rows = await windy({"nearby": f"{lat:.4f},{lon:.4f},{radius}", "limit": 30, "include": "images,location,player,urls,categories"})
        cams = sorted((c for c in (cam_row(x, (lat, lon)) for x in rows) if c), key=lambda c: (not c["beach"], c["km"]))
        if cams:
            break
    data = {"items": cams[:2]}
    if len(NUDE_CAMS) > 3000:
        NUDE_CAMS.clear()
    NUDE_CAMS[key] = (time.time(), data)
    return data


SCENIC_CHECK = ("You pick the daily 'photo of the day' for a beach website. Reply with only JSON: "
                '{"beautiful": true/false, "reason": "one short sentence"}. beautiful = an attractive, scenic photo where the beach, sand, sea, lake or coast is the clear subject. '
                "false if it mainly shows construction or building sites, fences, barriers, cranes, roadworks, car parks, roads, signs, rubbish, industrial or harbour structures, "
                "close-ups of buildings, people as the main subject, a dull grey blurry or dark shot, a map, a document or a screenshot.")
PHOTO_DAY_SKIP = re.compile(r"(?i)\.svg|\b(map|logo|signs?|panneau|schild|construction|building site|works|fences?|fencing|cranes?|demolition|parking|car ?park|roads?|street|harbou?r|factory|sewage|outfall|pipes?|bunker|memorial|plaque|church|hotel|apartments?)\b")


async def scenic_photo(url: str) -> Optional[bool]:
    hit = await db.photo_scenic.find_one({"url": url}, {"_id": 0, "ok": 1})
    if hit:
        return hit["ok"]
    try:
        from emergentintegrations.llm.chat import ImageContent as _Img, LlmChat as _Chat, UserMessage as _Msg
        async with httpx.AsyncClient(timeout=30, follow_redirects=True, headers={"User-Agent": "tide.cool/1.0 (https://tide.cool)"}) as client:
            r = await client.get(re.sub(r"/\d+px-", "/500px-", url))
            r.raise_for_status()
        img = Image.open(io.BytesIO(r.content))
        img.thumbnail((768, 768))
        buf = io.BytesIO()
        img.convert("RGB").save(buf, "JPEG", quality=80)
        async with VISIT_AI_LOCK:
            chat = _Chat(api_key=os.environ["EMERGENT_LLM_KEY"], session_id=f"scenic-{secrets.token_hex(4)}", system_message=SCENIC_CHECK).with_model("anthropic", "claude-sonnet-5-5")
            reply = await chat.send_message(_Msg(text="Candidate photo of the day.", file_contents=[_Img(image_base64=base64.b64encode(buf.getvalue()).decode())]))
        verdict = json.loads(re.search(r"\{.*\}", str(reply), re.S).group(0))
    except Exception as exc:
        logger.info("scenic check failed %s: %s", url[-60:], exc)
        return None
    ok = bool(verdict.get("beautiful"))
    await db.photo_scenic.update_one({"url": url}, {"$set": {"url": url, "ok": ok, "reason": str(verdict.get("reason", ""))[:200], "at": now_iso()}}, upsert=True)
    return ok


SCENIC_BUSY: set = set()


async def pick_scenic_best(slug: str, urls: list) -> None:
    if slug in SCENIC_BUSY or not urls:
        return
    SCENIC_BUSY.add(slug)
    try:
        day = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        best = ""
        for u in urls:
            if not await db.photo_scenic.find_one({"url": u}, {"_id": 1}):
                n = (await db.cache.find_one_and_update({"_id": f"scenic-quota-{day}"}, {"$inc": {"n": 1}}, upsert=True, return_document=True))["n"]
                if n > 400:
                    return
            ok = await scenic_photo(u)
            if ok is None:
                return
            if ok:
                best = u
                break
        await db.beaches.update_one({"slug": slug}, {"$set": {"scenic_best": best}})
    finally:
        SCENIC_BUSY.discard(slug)


@api.get("/photo-of-the-day")
async def photo_of_the_day():
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    hit = await db.photo_of_day.find_one({"date": today}, {"_id": 0})
    if hit and (await safe_photo_pages([hit.get("page") or ""])).get(hit.get("page") or "") is not False and await scenic_photo(hit["url"]) is not False:
        return hit
    if hit:
        await db.photo_of_day.delete_one({"date": today})
    recent = [d["slug"] async for d in db.photo_of_day.find({}, {"_id": 0, "slug": 1}).sort("date", -1).limit(120)]
    pool = await db.beaches.aggregate([{"$match": {"photo_count": {"$gte": 5}, "naturist": {"$ne": True}, "unnamed": {"$ne": True}, "slug": {"$nin": recent}}},
                                       {"$sample": {"size": 12}}, {"$project": {"_id": 0, "slug": 1, "name": 1, "area": 1}}]).to_list(12)
    checks, fallback = 0, None
    for b in pool:
        photos = (await db.beach_photos.find_one({"slug": b["slug"]}, {"_id": 0, "photos": 1}) or {}).get("photos") or []
        safe = await safe_photo_pages([x.get("page") or "" for x in photos[:15]])
        p = None
        for x in photos[:15]:
            if not (safe.get(x.get("page") or "") and x.get("artist") and x.get("url")) or PHOTO_DAY_SKIP.search(f"{x.get('title', '')} {x['url']}"):
                continue
            if checks >= 8:
                break
            checks += 1
            ok = await scenic_photo(x["url"])
            if ok:
                p = x
                break
            if ok is None and not fallback:
                fallback = (b, x)
            if ok is False:
                continue
        if not p and checks >= 8 and fallback:
            b, p = fallback
        if not p:
            continue
        doc = {"date": today, **b, "url": re.sub(r"/\d+px-", "/960px-", p["url"]), "title": p.get("title") or "", "artist": p["artist"],
               "license": p.get("license") or "", "page": p.get("page") or ""}
        await db.photo_of_day.update_one({"date": today}, {"$setOnInsert": doc}, upsert=True)
        return await db.photo_of_day.find_one({"date": today}, {"_id": 0})
    return {"slug": None}


@api.get("/webcams-map")
async def webcams_map(s: float = Query(ge=-90, le=90), n: float = Query(ge=-90, le=90), w: float = Query(ge=-180, le=180), e: float = Query(ge=-180, le=180),
                      z: int = Query(default=6, ge=1, le=18), category: Optional[str] = Query(None, pattern="^[a-zA-Z]{2,20}$")):
    key = ("map", round(s, 1), round(n, 1), round(w, 1), round(e, 1), z, category)
    hit = WEBCAM_CACHE.get(key)
    if hit and hit[0] > time.time() - 480:
        return hit[1]
    rows = await windy({"bbox": f"{n:.4f},{e:.4f},{s:.4f},{w:.4f}", "zoom": min(z, 18), "limit": 50,
                        **({"categories": category} if category else {}), "include": "images,location,player,urls,categories"})
    result = {"items": [c for c in (cam_row(x) for x in rows) if c and c["lat"] is not None]}
    WEBCAM_CACHE[key] = (time.time(), result)
    return result



YT_QUERIES = ("beach live cam", "beach webcam live", "playa webcam en vivo", "surf cam live", "praia ao vivo webcam", "strand webcam live", "ocean live cam 24/7")
YT_LOCK = asyncio.Lock()
YT_FAIL = {"until": 0.0}


async def yt_get(client: httpx.AsyncClient, path: str, params: dict, search: bool = False) -> dict:
    key = os.environ.get("YOUTUBE_API_KEY")
    if not key:
        return {}
    if search:
        day = datetime.now(ZoneInfo("America/Los_Angeles")).date().isoformat()
        q = await db.cache.find_one_and_update({"_id": f"yt-quota-{day}"}, {"$inc": {"n": 1}}, upsert=True, return_document=True)
        if q["n"] > 90:
            return {}
    r = await client.get(f"https://www.googleapis.com/youtube/v3/{path}", params={**params, "key": key})
    if r.status_code != 200:
        logger.info("youtube %s: HTTP %s", path, r.status_code)
        return {}
    return r.json()


async def yt_videos(client: httpx.AsyncClient, ids: list) -> list[dict]:
    out = []
    for i in range(0, len(ids), 50):
        d = await yt_get(client, "videos", {"part": "snippet,recordingDetails,liveStreamingDetails,status", "id": ",".join(ids[i:i + 50])})
        for v in d.get("items") or []:
            sn, loc = v.get("snippet") or {}, (v.get("recordingDetails") or {}).get("location") or {}
            if sn.get("liveBroadcastContent") != "live" or not (v.get("status") or {}).get("embeddable", True) or not re.fullmatch(r"[\w-]{6,20}", v["id"]):
                continue
            th = sn.get("thumbnails") or {}
            out.append({"id": f"yt-{v['id']}", "title": sn.get("title") or "live stream", "preview": (th.get("high") or th.get("medium") or th.get("default") or {}).get("url"),
                        "link": f"https://www.youtube-nocookie.com/embed/{v['id']}?autoplay=1&playsinline=1&rel=0", "detail": f"https://www.youtube.com/watch?v={v['id']}",
                        "live": True, "lat": loc.get("latitude"), "lon": loc.get("longitude"), "place": sn.get("channelTitle") or "YouTube", "km": None, "beach": True,
                        "updated": None, "source": "youtube", "viewers": int((v.get("liveStreamingDetails") or {}).get("concurrentViewers") or 0)})
    return [c for c in out if c["preview"]]


async def yt_pool() -> list[dict]:
    saved = await db.cache.find_one({"_id": "yt-pool"})
    if saved and saved.get("at", 0) > time.time() - 6 * 3600 or not os.environ.get("YOUTUBE_API_KEY"):
        return (saved or {}).get("items") or []
    if YT_FAIL["until"] > time.time():
        return (saved or {}).get("items") or []
    async with YT_LOCK:
        saved = await db.cache.find_one({"_id": "yt-pool"})
        if saved and saved.get("at", 0) > time.time() - 6 * 3600 or YT_FAIL["until"] > time.time():
            return (saved or {}).get("items") or []
        ids: list = []
        async with httpx.AsyncClient(timeout=15) as client:
            for q in YT_QUERIES:
                d = await yt_get(client, "search", {"part": "id", "q": q, "type": "video", "eventType": "live", "videoEmbeddable": "true", "maxResults": 50}, search=True)
                ids += [x["id"]["videoId"] for x in d.get("items") or [] if x.get("id", {}).get("videoId") not in ids]
            items = await yt_videos(client, ids)
        items.sort(key=lambda c: -c["viewers"])
        if not items:
            YT_FAIL["until"] = time.time() + 1800
        if items:
            await db.cache.update_one({"_id": "yt-pool"}, {"$set": {"items": items, "at": time.time()}}, upsert=True)
        return items or (saved or {}).get("items") or []


async def yt_near(lat: float, lon: float, search: bool = False) -> list[dict]:
    pool = [c for c in await yt_pool() if c["lat"] is not None]
    found = {c["id"]: c for c in pool}
    if search and os.environ.get("YOUTUBE_API_KEY"):
        cid = f"yt-near:{round(lat * 2) / 2},{round(lon * 2) / 2}"
        saved = await db.cache.find_one({"_id": cid})
        if saved and saved.get("at", 0) > time.time() - 86400:
            near = saved["items"]
        else:
            async with httpx.AsyncClient(timeout=15) as client:
                d = await yt_get(client, "search", {"part": "id", "type": "video", "eventType": "live", "videoEmbeddable": "true", "maxResults": 25,
                                                    "location": f"{lat:.4f},{lon:.4f}", "locationRadius": "100km", "q": "live cam"}, search=True)
                near = await yt_videos(client, [x["id"]["videoId"] for x in d.get("items") or [] if x.get("id", {}).get("videoId")])
            if d:
                await db.cache.update_one({"_id": cid}, {"$set": {"items": near, "at": time.time()}}, upsert=True)
        found.update({c["id"]: c for c in near if c["lat"] is not None})
    out = []
    for c in found.values():
        km = km_between((lat, lon), (c["lat"], c["lon"]))
        if km <= 250:
            out.append({**c, "km": round(km, 1)})
    return sorted(out, key=lambda c: c["km"])


@api.get("/beach-cams")
async def beach_cams(offset: int = Query(0, ge=0, le=950), country: Optional[str] = Query(None, max_length=60), live: bool = False,
                     lat: Optional[float] = Query(None, ge=-90, le=90), lon: Optional[float] = Query(None, ge=-180, le=180),
                     category: Optional[str] = Query(None, pattern="^[a-zA-Z]{2,20}$"), daylight: bool = False):
    here = (round(lat, 2), round(lon, 2)) if lat is not None and lon is not None and not country else None
    cc = None
    if country:
        import pycountry
        try:
            cc = pycountry.countries.search_fuzzy(country)[0].alpha_2
        except LookupError:
            return {"items": [], "more": False}
    key = ("list", offset, cc, live, here, category, daylight and datetime.now(timezone.utc).strftime("%H%M")[:3])
    hit = WEBCAM_CACHE.get(key)
    if hit and hit[0] > time.time() - 600:
        return hit[1]
    params = {**({"categories": category} if category else {}), "sortKey": "popularity", "sortDirection": "desc", "limit": 48, "offset": offset, "include": "images,location,player,urls,categories"}
    if cc:
        params["countries"] = cc
    if here:
        params.pop("sortKey"), params.pop("sortDirection")
        params["nearby"] = f"{here[0]},{here[1]},250"
    rows = await windy(params)
    cams = [c for c in (cam_row(x, here) for x in rows) if c and c["lat"] is not None and (c["live"] or not live)]
    if daylight:
        now = datetime.now(timezone.utc)
        cams = [c for c in cams if c["lon"] is not None and sun_position(c["lat"], c["lon"], now)[0] > 0]
    if offset == 0 and not category:
        if here:
            cams += await yt_near(here[0], here[1], search=True)
        else:
            yt = [c for c in await yt_pool() if not cc or (country or "").lower() in f"{c['title']} {c['place']}".lower()]
            if daylight:
                yt = [c for c in yt if c["lat"] is not None and sun_position(c["lat"], c["lon"], datetime.now(timezone.utc))[0] > 0]
            mixed = []
            for i, c in enumerate(cams):
                mixed.append(c)
                if i % 3 == 2 and yt:
                    mixed.append(yt.pop(0))
            cams = mixed + yt[:12]
    if here:
        cams.sort(key=lambda c: c["km"])
    for c in cams:
        if c["lat"] is None:
            c["beach_link"] = None
            continue
        near = await db.beaches.find({"lat": {"$gt": c["lat"] - 0.03, "$lt": c["lat"] + 0.03}, "lon": {"$gt": c["lon"] - 0.045, "$lt": c["lon"] + 0.045}},
                                     {"_id": 0, "slug": 1, "name": 1, "lat": 1, "lon": 1}).to_list(60)
        best = min(near, key=lambda b: km_between((c["lat"], c["lon"]), (b["lat"], b["lon"])), default=None)
        c["beach_link"] = {"slug": best["slug"], "name": best["name"]} if best and km_between((c["lat"], c["lon"]), (best["lat"], best["lon"])) <= 3 else None
    result = {"items": cams, "more": len(rows) == 48, "near": bool(here)}
    WEBCAM_CACHE[key] = (time.time(), result)
    return result


@api.get("/cam-of-the-day")
async def cam_of_the_day():
    now = datetime.now(timezone.utc)
    key = ("day", now.strftime("%Y-%m-%d"), now.hour)
    hit = WEBCAM_CACHE.get(key)
    if hit and hit[0] > time.time() - 480:
        return hit[1]
    rows = []
    for off in (0, 50):
        rows += await windy({"categories": "beach", "sortKey": "popularity", "sortDirection": "desc", "limit": 50, "offset": off,
                             "include": "images,location,player,urls,categories"})
    cams = [c for c in (cam_row(x) for x in rows) if c and c["lon"] is not None]
    hour = now.hour + now.minute / 60
    sunny = [c for c in cams if 9 <= (hour + c["lon"] / 15) % 24 <= 16 and abs(c["lat"] or 0) < 62] or cams
    pick = sunny[int(hashlib.sha1(key[1].encode()).hexdigest(), 16) % len(sunny)] if sunny else None
    result = {"cam": pick}
    WEBCAM_CACHE[key] = (time.time(), result)
    return result


def sun_position(lat: float, lon: float, when: datetime) -> tuple[float, float]:
    """Return (altitude deg, hour angle deg; positive = afternoon)."""
    d = (when - datetime(2000, 1, 1, 12, tzinfo=timezone.utc)).total_seconds() / 86400
    g = math.radians((357.529 + 0.98560028 * d) % 360)
    q = (280.459 + 0.98564736 * d) % 360
    lam = math.radians(q + 1.915 * math.sin(g) + 0.020 * math.sin(2 * g))
    eps = math.radians(23.439 - 0.00000036 * d)
    dec = math.asin(math.sin(eps) * math.sin(lam))
    ra = math.degrees(math.atan2(math.cos(eps) * math.sin(lam), math.cos(lam))) % 360
    gmst = (280.46061837 + 360.98564736629 * d) % 360
    ha = ((gmst + lon - ra + 180) % 360) - 180
    la = math.radians(lat)
    alt = math.asin(math.sin(la) * math.sin(dec) + math.cos(la) * math.cos(dec) * math.cos(math.radians(ha)))
    return math.degrees(alt), ha


def crossings(lat: float, lon: float, start: datetime, level: float) -> list[tuple[datetime, bool]]:
    out, prev = [], None
    for m in range(0, 1441, 2):
        t = start + timedelta(minutes=m)
        alt = sun_position(lat, lon, t)[0]
        if prev is not None and (prev < level) != (alt < level):
            out.append((t, alt > prev))
        prev = alt
    return out


@api.get("/beach-pages/{slug}/sun")
async def beach_sun(slug: str):
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "lat": 1, "lon": 1})
    if not b:
        raise HTTPException(404, "Beach not found")
    try:
        week = await fetch_week_tides(b["lat"], b["lon"])
        offset = week.get("utc_offset_seconds") or 0
        tz = week.get("timezone") or ""
    except Exception:
        offset, tz = round(b["lon"] / 15) * 3600, ""
    local_now = datetime.now(timezone.utc) + timedelta(seconds=offset)
    start = datetime(local_now.year, local_now.month, local_now.day, tzinfo=timezone.utc) - timedelta(seconds=offset)
    fmt = lambda t: (t + timedelta(seconds=offset)).strftime("%H:%M")
    horizon, golden = crossings(b["lat"], b["lon"], start, -0.833), crossings(b["lat"], b["lon"], start, 6)
    rise = next((t for t, up in horizon if up), None)
    set_ = next((t for t, up in horizon if not up), None)
    g_up = next((t for t, up in golden if up), None)
    g_down = next((t for t, up in golden if not up), None)
    alt = sun_position(b["lat"], b["lon"], datetime.now(timezone.utc))[0]
    nxt = next((t for t, up in crossings(b["lat"], b["lon"], start + timedelta(days=1), -0.833) if up), None)
    return {"timezone": tz, "sunrise": rise and fmt(rise), "sunset": set_ and fmt(set_), "sunset_utc": set_ and set_.isoformat(),
            "sunrise_utc": rise and rise.isoformat(), "next_sunrise": nxt and fmt(nxt), "next_sunrise_utc": nxt and nxt.isoformat(),
            "golden_morning": [fmt(rise), fmt(g_up)] if rise and g_up else None, "golden_evening": [fmt(g_down), fmt(set_)] if g_down and set_ else None,
            "polar": None if rise or set_ else ("day" if alt > 0 else "night"), "sun_now": round(alt, 1),
            "golden_now": -0.833 <= alt <= 6}


SYNODIC = 29.530588853
NEW_MOON = datetime(2000, 1, 6, 18, 14, tzinfo=timezone.utc)
PHASES = [(1.0, "new moon"), (6.4, "waxing crescent"), (8.4, "first quarter"), (13.8, "waxing gibbous"), (15.8, "full moon"),
          (21.1, "waning gibbous"), (23.1, "last quarter"), (28.5, "waning crescent"), (SYNODIC, "new moon")]


def moon_altitude(lat: float, lon: float, when: datetime) -> float:
    d = (when - datetime(2000, 1, 1, 12, tzinfo=timezone.utc)).total_seconds() / 86400
    L, M, F = (math.radians((a + b * d) % 360) for a, b in ((218.316, 13.176396), (134.963, 13.064993), (93.272, 13.229350)))
    elon, elat = L + math.radians(6.289) * math.sin(M), math.radians(5.128) * math.sin(F)
    eps = math.radians(23.439 - 0.00000036 * d)
    ra = math.atan2(math.sin(elon) * math.cos(eps) - math.tan(elat) * math.sin(eps), math.cos(elon))
    dec = math.asin(math.sin(elat) * math.cos(eps) + math.cos(elat) * math.sin(eps) * math.sin(elon))
    ha = math.radians(((280.46061837 + 360.98564736629 * d) + lon - math.degrees(ra)) % 360)
    la = math.radians(lat)
    return math.degrees(math.asin(math.sin(la) * math.sin(dec) + math.cos(la) * math.cos(dec) * math.cos(ha)))


@api.get("/beach-pages/{slug}/moon")
async def beach_moon(slug: str):
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "lat": 1, "lon": 1})
    if not b:
        raise HTTPException(404, "Beach not found")
    try:
        week = await fetch_week_tides(b["lat"], b["lon"])
    except Exception:
        week = {}
    offset = week.get("utc_offset_seconds") or round(b["lon"] / 15) * 3600
    now = datetime.now(timezone.utc)
    age = ((now - NEW_MOON).total_seconds() / 86400) % SYNODIC
    name = next(n for limit, n in PHASES if age < limit)
    local = now + timedelta(seconds=offset)
    start = datetime(local.year, local.month, local.day, tzinfo=timezone.utc) - timedelta(seconds=offset)
    rise = set_ = None
    prev = moon_altitude(b["lat"], b["lon"], start)
    for m in range(4, 1441, 4):
        t = start + timedelta(minutes=m)
        alt = moon_altitude(b["lat"], b["lon"], t)
        if prev < 0.13 <= alt and not rise:
            rise = t
        if prev >= 0.13 > alt and not set_:
            set_ = t
        prev = alt
    fmt = lambda t: t and (t + timedelta(seconds=offset)).strftime("%H:%M")
    lows = []
    for day in week.get("days") or []:
        for e in day.get("events") or []:
            if e.get("type") == "low" and day.get("sunrise") and day.get("sunset") and (e["time"] < day["sunrise"] or e["time"] > day["sunset"]):
                lows.append({"date": day["date"], "time": e["time"], "height": e.get("height")})
    to_spring = min(age, abs(age - SYNODIC / 2), SYNODIC - age)
    return {"phase": name, "age": round(age, 1), "illumination": round((1 - math.cos(2 * math.pi * age / SYNODIC)) / 2 * 100),
            "waxing": age < SYNODIC / 2, "moonrise": fmt(rise), "moonset": fmt(set_), "spring_tides": to_spring <= 2.5,
            "night_lows": lows[:8], "timezone": week.get("timezone") or ""}


@api.get("/sun-cams")
async def sun_cams(phase: str = Query(default="sunset", pattern="^(sunset|sunrise)$")):
    now = datetime.now(timezone.utc)
    hit = WEBCAM_CACHE.get(phase)
    if hit and hit[0] > time.time() - 420:
        return hit[1]
    pages = await asyncio.gather(*(windy({"categories": "beach,coast", "sortKey": "popularity", "sortDirection": "desc", "limit": 50, "offset": off,
                                           "include": "images,location,player,urls,categories"}) for off in range(0, 400, 50)))
    seen, items = set(), []
    for c in (cam_row(x) for rows in pages for x in rows):
        if not c or c["lat"] is None or c["lon"] is None or c["id"] in seen:
            continue
        seen.add(c["id"])
        alt, ha = sun_position(c["lat"], c["lon"], now)
        if (ha > 0) == (phase == "sunset") and -5 <= alt <= 7:
            items.append({**c, "sun": round(alt, 1), "minutes": round(abs(alt) / 0.25)})
    facing = r"\b(west|south-west|north-west|sunset)\b" if phase == "sunset" else r"\b(east|south-east|north-east|sunrise)\b"
    items.sort(key=lambda c: (not re.search(facing, c["title"], re.I), abs(c["sun"] - 1)))
    result = {"items": items[:24], "checked": len(seen), "at": now.isoformat(), "phase": phase}
    WEBCAM_CACHE[phase] = (time.time(), result)
    return result


@api.get("/sunset-cams")
async def sunset_cams():
    return await sun_cams("sunset")


@api.get("/beach-pages/{slug}/webcams")
async def beach_webcams(slug: str, refresh: bool = False):
    hit = WEBCAM_CACHE.get(slug)
    if hit and not refresh and hit[0] > time.time() - 480:
        return hit[1]
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "lat": 1, "lon": 1})
    if not b:
        raise HTTPException(404, "Beach not found")
    rows = await windy({"nearby": f"{b['lat']:.4f},{b['lon']:.4f},40", "limit": 50, "include": "images,location,player,urls,categories"})
    cams = [c for c in (cam_row(x, (b["lat"], b["lon"])) for x in rows) if c]
    cams += [c for c in await yt_near(b["lat"], b["lon"]) if c["km"] <= 40]
    cams.sort(key=lambda c: (not c["beach"], c["km"]))
    result = {"items": cams[:8]}
    if len(WEBCAM_CACHE) > 3000:
        WEBCAM_CACHE.clear()
    WEBCAM_CACHE[slug] = (time.time(), result)
    return result


EVENT_TTL = 86400
EVENT_LOCK = asyncio.Lock()
EVENT_JOBS: set = set()


EVENTS_VERSION = 2


def event_prompt(b: dict, today: str) -> str:
    return (f"Find real upcoming public events held ON or AT a beach, within about 20 km of {b['name']}, {b['area']} (lat {b['lat']:.3f}, lon {b['lon']:.3f}), "
            f"between {today} and the next 60 days. Search local websites: tourist boards, town and council sites, beach and lifeguard groups, harbours, festivals and local news. "
            "Only events that take place on the sand or shore itself or right at the beach's edge (beach cleans, sea and festive swims, beach festivals and markets, "
            "beach sports, regattas or races starting from the beach, bonfires, beach walks and rock pooling). Leave out anything indoors or in town: cinema, theatre, "
            "concerts in halls, pubs, shops, churches and streets. Only include events whose date you found on a web page. "
            'Reply with ONLY a JSON array, no prose: [{"name": str, "date": "YYYY-MM-DD", "end_date": "YYYY-MM-DD" or null, "time": "HH:MM" or null, '
            '"place": "the beach it is held on", "on_beach": true, "kind": str, "url": "the exact page you found it on", "source": "website name"}]. '
            "At most 8 events, soonest first. If you find none, reply [].")


async def search_events(slug: str) -> None:
    from emergentintegrations.llm.chat import LlmChat, StreamDone, TextDelta, UserMessage
    try:
        b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "name": 1, "area": 1, "lat": 1, "lon": 1})
        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        async with EVENT_LOCK:
            chat = LlmChat(api_key=os.environ["EMERGENT_LLM_KEY"], session_id=f"events-{slug}-{today}",
                           system_message="You find local events on the web and answer with strict JSON only.").with_model("anthropic", "claude-sonnet-5-5") \
                .with_tools([{"type": "web_search_20250305", "name": "web_search", "max_uses": 5}])
            text = ""
            async for ev in chat.stream_message(UserMessage(text=event_prompt(b, today))):
                if isinstance(ev, TextDelta):
                    text += ev.content
                elif isinstance(ev, StreamDone):
                    break
        m = re.search(r"\[[\s\S]*\]", text)
        if not m:
            raise ValueError("no JSON list in reply")
        raw = json.loads(m.group(0))
        items = []
        for e in raw if isinstance(raw, list) else []:
            if not isinstance(e, dict) or not str(e.get("url", "")).startswith("http") or not e.get("name") or e.get("on_beach") is not True:
                continue
            last = str(e.get("end_date") or e.get("date") or "")
            if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(e.get("date") or "")) or last < today:
                continue
            items.append({k: (str(e[k])[:200] if e.get(k) else None) for k in ("name", "date", "end_date", "time", "place", "kind", "url", "source")})
        items.sort(key=lambda e: e["date"])
        await db.beach_events.update_one({"slug": slug}, {"$set": {"slug": slug, "items": items[:8], "at": time.time(), "error": None, "v": EVENTS_VERSION, "tz": await beach_tz(b["lat"], b["lon"])}}, upsert=True)
    except Exception as exc:
        logger.info("event search %s failed: %s", slug, exc)
        await db.beach_events.update_one({"slug": slug}, {"$set": {"slug": slug, "error": "search failed", "failed_at": time.time()}}, upsert=True)
    finally:
        EVENT_JOBS.discard(slug)


@api.get("/beach-pages/{slug}/events")
async def beach_events(slug: str):
    saved = await db.beach_events.find_one({"slug": slug}, {"_id": 0})
    fresh = saved and saved.get("at") and saved["at"] > time.time() - EVENT_TTL and saved.get("v") == EVENTS_VERSION
    status = "searching" if slug in EVENT_JOBS else "ready" if fresh else "failed" if saved and saved.get("error") else "none"
    if fresh and "tz" not in saved:
        b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "lat": 1, "lon": 1})
        saved["tz"] = await beach_tz(b["lat"], b["lon"])
        await db.beach_events.update_one({"slug": slug}, {"$set": {"tz": saved["tz"]}})
    items = upcoming_events((saved or {}).get("items")) if fresh else []
    if items:
        items = await with_tides(slug, items)
    return {"status": status, "items": items, "searched_at": (saved or {}).get("at"), "tz": (saved or {}).get("tz")}


async def with_tides(slug: str, items: list) -> list:
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "lat": 1, "lon": 1})
    key = (round(b["lat"], 2), round(b["lon"], 2), datetime.now(timezone.utc).strftime("%Y-%m-%d"))
    try:
        week = await once(("tides", *key), lambda: week_tides_cached(*key))
    except HTTPException:
        return items
    turns = {d["date"]: [{"type": e["type"], "time": e["time"]} for e in d["events"]] for d in week["days"]}
    return [{**e, "tides": turns.get(e["date"]), "tides_by_date": {d: t for d, t in turns.items() if e["date"] <= d <= (e.get("end_date") or e["date"])}} for e in items]


async def beach_tz(lat: float, lon: float) -> Optional[str]:
    try:
        async with httpx.AsyncClient(timeout=8) as client:
            r = await client.get("https://api.open-meteo.com/v1/forecast", params={"latitude": lat, "longitude": lon, "daily": "sunrise", "forecast_days": 1, "timezone": "auto"})
            return r.json().get("timezone") if r.status_code == 200 else None
    except (httpx.HTTPError, ValueError):
        return None


def upcoming_events(items) -> list:
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    return [e for e in items or [] if (e.get("end_date") or e.get("date") or "") >= today]


@api.get("/events-map")
async def events_map(s: float = Query(ge=-90, le=90), n: float = Query(ge=-90, le=90), w: float = Query(ge=-540, le=540), e: float = Query(ge=-540, le=540)):
    saved = await db.beach_events.find({"at": {"$gt": time.time() - EVENT_TTL}, "v": EVENTS_VERSION, "items.0": {"$exists": True}}, {"_id": 0, "slug": 1, "items": 1, "tz": 1}).to_list(3000)
    by_slug = {d["slug"]: upcoming_events(d["items"]) for d in saved}
    tzs = {d["slug"]: d.get("tz") for d in saved}
    wrap = e - w >= 360
    q = {"slug": {"$in": [k for k, v in by_slug.items() if v]}, "lat": {"$gte": s, "$lte": n}}
    if not wrap:
        q["lon"] = {"$gte": ((w + 180) % 360) - 180, "$lte": ((e + 180) % 360) - 180} if -180 <= w and e <= 180 else {"$exists": True}
    rows = await db.beaches.find(q, {"_id": 0, "slug": 1, "name": 1, "area": 1, "lat": 1, "lon": 1}).to_list(500)
    return {"items": [{**r, "events": by_slug[r["slug"]], "tz": tzs[r["slug"]]} for r in rows]}


WEATHER_CACHE: dict = {}


async def get_weather(lat: float, lon: float) -> dict:
    key = (round(lat, 2), round(lon, 2))
    hit = WEATHER_CACHE.get(key)
    if hit and hit[0] > time.time() - 1800:
        return weather_view(hit[1])
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            r = await client.get("https://api.open-meteo.com/v1/forecast", params={
                "latitude": key[0], "longitude": key[1], "timezone": "auto", "forecast_days": 7,
                "current": "temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m,wind_gusts_10m,wind_direction_10m,precipitation",
                "hourly": "temperature_2m,weather_code,precipitation_probability,is_day,wind_gusts_10m,cloud_cover",
                "daily": "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,uv_index_max"})
            r.raise_for_status()
            d = r.json()
    except (httpx.HTTPError, ValueError):
        if hit:
            return {**weather_view(hit[1]), "saved_at": datetime.fromtimestamp(hit[0], timezone.utc).isoformat()}
        old = await db.weather_cache.find_one({"cid": f"{key[0]},{key[1]}"}, {"_id": 0})
        if old and old["at"] > time.time() - 2 * 86400:
            return {**weather_view(old["d"]), "saved_at": datetime.fromtimestamp(old["at"], timezone.utc).isoformat()}
        raise HTTPException(503, "The weather forecast is out of reach right now")
    if not (d.get("hourly") or {}).get("time") or not (d.get("daily") or {}).get("time"):
        raise HTTPException(503, "The weather forecast is out of reach right now")
    if len(WEATHER_CACHE) > 3000:
        WEATHER_CACHE.clear()
    WEATHER_CACHE[key] = (time.time(), d)
    await db.weather_cache.update_one({"cid": f"{key[0]},{key[1]}"}, {"$set": {"cid": f"{key[0]},{key[1]}", "d": d, "at": time.time()}}, upsert=True)
    return weather_view(d)


def weather_view(d: dict) -> dict:
    c, h, dl = d.get("current") or {}, d.get("hourly") or {}, d.get("daily") or {}
    now = (datetime.now(timezone.utc) + timedelta(seconds=d.get("utc_offset_seconds") or 0)).strftime("%Y-%m-%dT%H")
    times = h.get("time") or []
    start = next((i for i, t in enumerate(times) if t[:13] >= now), 0)
    hours = [{"time": times[i][11:16], "temp": h["temperature_2m"][i], "code": h["weather_code"][i], "rain": h["precipitation_probability"][i], "day": h["is_day"][i],
              "cloud": (h.get("cloud_cover") or [None] * len(times))[i]}
             for i in range(start, min(start + 24, len(times)))]
    days = [{"date": t, "code": dl["weather_code"][i], "max": dl["temperature_2m_max"][i], "min": dl["temperature_2m_min"][i], "rain": dl["precipitation_probability_max"][i],
             "wind": dl["wind_speed_10m_max"][i], "gusts": dl["wind_gusts_10m_max"][i], "uv": dl["uv_index_max"][i]} for i, t in enumerate(dl.get("time") or [])]
    rest = [i for i in range(start, len(times)) if times[i][:10] == now[:10]]
    warnings = []
    storms = [times[i][11:16] for i in rest if (h["weather_code"][i] or 0) >= 95]
    if storms:
        warnings.append({"level": "danger", "kind": "thunder", "text": f"thunderstorms forecast today from around {storms[0]}. stay out of the water and off open beaches"})
    gust, at = max(((h["wind_gusts_10m"][i] or 0, times[i][11:16]) for i in rest), default=(0, ""))
    if gust >= 60:
        warnings.append({"level": "danger" if gust >= 80 else "warn", "kind": "gusts",
                         "text": f"{'very strong' if gust >= 80 else 'strong'} gusts up to {round(gust)} km/h today, strongest around {at}"})
    result = {"current": {"temp": c.get("temperature_2m"), "feels": c.get("apparent_temperature"), "code": c.get("weather_code"), "day": c.get("is_day"),
                          "wind": c.get("wind_speed_10m"), "gusts": c.get("wind_gusts_10m"), "wind_dir": c.get("wind_direction_10m"), "rain_mm": c.get("precipitation")},
              "hours": hours, "days": [x for x in days if x["date"] >= now[:10]], "warnings": warnings, "timezone": d.get("timezone"), "utc_offset_seconds": d.get("utc_offset_seconds") or 0}
    return result


@api.get("/weather")
async def weather(lat: float = Query(ge=-90, le=90), lon: float = Query(ge=-180, le=180)):
    return await get_weather(lat, lon)


PLANNER_NEAR_CACHE: dict = {}


@api.get("/beach-pages/{slug}/planner-nearby")
async def planner_nearby(slug: str):
    key = (slug, datetime.now(timezone.utc).strftime("%Y-%m-%dT%H"))
    if key in PLANNER_NEAR_CACHE:
        return PLANNER_NEAR_CACHE[key]
    near = (await nearby_beaches(slug))["items"]
    plans = await asyncio.gather(*(beach_planner(n["slug"]) for n in near), return_exceptions=True)
    items = []
    for n, p in zip(near, plans):
        if isinstance(p, Exception) or not p.get("best"):
            continue
        best = next(d for d in p["days"] if d["date"] == p["best"])
        items.append({"slug": n["slug"], "name": n["name"], "km": n["km"], "date": best["date"], "label": best["label"], "score": best["score"],
                      "weather": best["weather"], "wave_height": best["wave_height"], "water_temp": best["water_temp"], "daylight_lows": best["daylight_lows"]})
    items.sort(key=lambda r: (-r["score"], r["km"]))
    result = {"items": items}
    if len(PLANNER_NEAR_CACHE) > 2000:
        PLANNER_NEAR_CACHE.clear()
    PLANNER_NEAR_CACHE[key] = result
    return result


def weather_points(d: dict) -> Optional[int]:
    if None in (d["code"], d["max"], d["rain"], d["wind"]):
        return None
    code, pts = d["code"], 100.0
    pts -= 50 if code >= 95 else 25 if code >= 61 else 15 if code >= 45 else 10 if code == 3 else 3 if code >= 1 else 0
    pts -= 0.5 * (d["rain"] or 0)
    pts -= max(0, (d["wind"] or 0) - 20) * 1.5
    pts -= min(40, abs((d["max"] if d["max"] is not None else 24) - 24) * 2)
    return max(0, min(100, round(pts)))


@api.get("/beach-pages/{slug}/planner")
async def beach_planner(slug: str):
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "lat": 1, "lon": 1})
    if not b:
        raise HTTPException(404, "Beach not found")
    key = (round(b["lat"], 2), round(b["lon"], 2), datetime.now(timezone.utc).strftime("%Y-%m-%d"))
    wx, swim, tides_week = await asyncio.gather(get_weather(b["lat"], b["lon"]), beach_swim(slug), once(("tides", *key), lambda: week_tides_cached(*key)), return_exceptions=True)
    if isinstance(wx, Exception):
        raise HTTPException(503, "The forecast is out of reach right now")
    sw = {} if isinstance(swim, Exception) else {d["date"]: d for d in swim["days"]}
    td = {} if isinstance(tides_week, Exception) else {d["date"]: d for d in tides_week["days"]}
    out = []
    for w in wx["days"]:
        s, t = sw.get(w["date"]), td.get(w["date"])
        lows = []
        if t and t.get("sunrise") and t.get("sunset"):
            lows = [e["time"] for e in t["events"] if e["type"] == "low" and t["sunrise"] <= e["time"] <= t["sunset"]]
        tide_pts = 100 if lows else 45 if t else None
        wp = weather_points(w)
        parts = [(wp, 0.4) if wp is not None else None, (s["score"], 0.35) if s else None, (tide_pts, 0.25) if tide_pts is not None else None]
        parts = [p for p in parts if p]
        if len(parts) < 3:
            continue
        score = round(sum(v * k for v, k in parts) / sum(k for _, k in parts))
        out.append({"date": w["date"], "label": datetime.fromisoformat(w["date"]).strftime("%a"), "score": score,
                    "weather": {k: w[k] for k in ("code", "max", "rain", "wind")}, "weather_score": wp,
                    "swim_score": s["score"] if s else None, "wave_height": s["wave_height"] if s else None, "water_temp": s["water_temp"] if s else None,
                    "daylight_lows": lows})
    best = max(out, key=lambda d: d["score"], default=None)
    return {"days": out, "best": best["date"] if best else None}


SPACE_CACHE: dict = {}


async def swpc(name: str, url: str):
    hit = SPACE_CACHE.get(name)
    if hit and hit[0] > time.time() - 1200:
        return hit[1]
    try:
        async with httpx.AsyncClient(timeout=15, headers=OSM_HEADERS) as client:
            r = await client.get(url)
        r.raise_for_status()
        data = r.json()
    except (httpx.HTTPError, ValueError):
        if hit:
            return hit[1]
        raise HTTPException(503, "The aurora forecast is out of reach right now")
    SPACE_CACHE[name] = (time.time(), data)
    return data


def sun_elevation(lat: float, lon: float, t: datetime) -> float:
    n = t.timetuple().tm_yday
    g = 2 * math.pi / 365 * (n - 1 + (t.hour - 12) / 24)
    eqt = 229.18 * (0.000075 + 0.001868 * math.cos(g) - 0.032077 * math.sin(g) - 0.014615 * math.cos(2 * g) - 0.040849 * math.sin(2 * g))
    decl = 0.006918 - 0.399912 * math.cos(g) + 0.070257 * math.sin(g) - 0.006758 * math.cos(2 * g) + 0.000907 * math.sin(2 * g)
    ha = math.radians((t.hour * 60 + t.minute + eqt + 4 * lon) / 4 - 180)
    la = math.radians(lat)
    return math.degrees(math.asin(math.sin(la) * math.sin(decl) + math.cos(la) * math.cos(decl) * math.cos(ha)))


def geomag_lat(lat: float, lon: float) -> float:
    pl, pn = math.radians(80.8), math.radians(-72.7)
    la, lo = math.radians(lat), math.radians(lon)
    return math.degrees(math.asin(math.sin(la) * math.sin(pl) + math.cos(la) * math.cos(pl) * math.cos(lo - pn)))


async def sky_cams(lat: float, lon: float) -> list[dict]:
    key = ("sky", round(lat, 1), round(lon, 1))
    hit = WEBCAM_CACHE.get(key)
    if hit and hit[0] > time.time() - 480:
        return hit[1]
    here = (lat, lon)
    try:
        if lat <= -60:
            rows = [{**c, "km": round(km_between(here, (c["lat"], c["lon"])))} for c in await polar_cams() if c["lat"] <= -60]
        else:
            got = await windy({"nearby": f"{lat:.4f},{lon:.4f},250", "limit": 20, "include": "images,location,player,urls,categories"})
            rows = [c for c in (cam_row(x, here) for x in got) if c and c["live"] and not re.search(r"(?i)traffic|road|street|indoor|parking|airport", c["title"])]
    except HTTPException:
        return []
    rows.sort(key=lambda c: (not c["beach"], c.get("km") or 0))
    seen: set = set()
    rows = [c for c in rows if not (c["title"] in seen or seen.add(c["title"]))][:4]
    WEBCAM_CACHE[key] = (time.time(), rows)
    return rows


@api.get("/beach-pages/{slug}/aurora")
async def beach_aurora(slug: str):
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "lat": 1, "lon": 1})
    if not b:
        raise HTTPException(404, "Beach not found")
    if abs(b["lat"]) < 50:
        return {"show": False}
    kp_rows, ovation, wx = await asyncio.gather(
        swpc("kp", "https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json"),
        swpc("ovation", "https://services.swpc.noaa.gov/json/ovation_aurora_latest.json"),
        get_weather(b["lat"], b["lon"]), return_exceptions=True)
    if isinstance(kp_rows, Exception):
        raise HTTPException(503, "The aurora forecast is out of reach right now")
    now = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
    dark = [now + timedelta(hours=i) for i in range(24) if sun_elevation(b["lat"], b["lon"], now + timedelta(hours=i)) < -6]
    mag = geomag_lat(b["lat"], b["lon"])
    base = {"show": True, "hemisphere": "southern" if b["lat"] < 0 else "northern", "mag_lat": round(mag, 1),
            "cams": await sky_cams(b["lat"], b["lon"]) if abs(b["lat"]) >= 55 else []}
    if not dark:
        return {**base, "status": "light", "chance": 0, "text": "too light for auroras tonight: the sun stays up or close to the horizon"}
    slots = []
    for r in kp_rows if isinstance(kp_rows, list) else []:
        try:
            t = datetime.fromisoformat(r["time_tag"]).replace(tzinfo=timezone.utc)
        except (KeyError, TypeError, ValueError):
            continue
        if any(t <= d < t + timedelta(hours=3) for d in dark):
            slots.append(float(r["kp"]))
    kp = max(slots, default=None)
    if kp is None:
        raise HTTPException(503, "The aurora forecast is out of reach right now")
    margin = abs(mag) - (66.5 - 2 * kp)
    chance = max(2, min(90, 45 + margin * 12))
    if abs(mag) >= 78:
        chance *= 0.6
    oval = None
    if not isinstance(ovation, Exception) and dark[0] == now:
        grid = {(c[0], c[1]): c[2] for c in ovation.get("coordinates", [])}
        oval = grid.get((round(b["lon"]) % 360, round(b["lat"])))
        if oval is not None:
            chance = max(chance, min(90, oval * 1.5))
    clouds = None
    if not isinstance(wx, Exception):
        cl = [h.get("cloud") for h in wx["hours"][:24]]
        stamps = [now + timedelta(hours=i) for i in range(len(cl))]
        night = [c for c, t in zip(cl, stamps) if t in dark and c is not None]
        clouds = round(sum(night) / len(night)) if night else None
    seen = chance * (1 - 0.9 * (clouds or 0) / 100)
    level = "high" if seen >= 50 else "fair" if seen >= 25 else "low" if seen >= 8 else "very low"
    offset = (wx.get("utc_offset_seconds") if not isinstance(wx, Exception) else None) or 0
    fmt = lambda d: (d + timedelta(seconds=offset)).strftime("%H:%M")
    return {**base, "status": "dark", "chance": round(seen), "level": level, "activity": round(chance), "kp": round(kp, 1), "clouds": clouds, "oval_now": oval,
            "dark_from": fmt(dark[0]), "dark_to": fmt(dark[-1] + timedelta(hours=1))}


NEWS_TTL = 6 * 3600
NEWS_JOBS: dict = {}
NEWS_TOPICS = {
    "shark": ("Find news reports from the last 30 days (up to {today}) of real shark bites or attacks on people anywhere in the world. "
              "Use reputable news sites. One entry per article, at most 10, newest first. For each give the place it happened as precisely as reported "
              "(beach or town, region, country). "
              'Reply with ONLY a JSON array: [{{"title": str, "url": "exact article url", "source": "site name", "date": "YYYY-MM-DD", "place": str or null, "country": str or null}}]', 30),
    "surf": ("Find the latest surfing news from the last 14 days (up to {today}): pro tour and contest results, big-wave sessions, surf culture and notable swells. "
             "Use reputable surf and news sites (World Surf League, Surfer, Stab, Surfline, The Inertia, national newspapers). At most 10 articles, newest first. "
             'Reply with ONLY a JSON array: [{{"title": str, "url": "exact article url", "source": "site name", "date": "YYYY-MM-DD", "place": str or null, "country": str or null}}]', 14),
}


async def geocode_place(q: str) -> Optional[tuple]:
    try:
        async with httpx.AsyncClient(timeout=10, headers=OSM_HEADERS) as client:
            r = await client.get("https://nominatim.openstreetmap.org/search", params={"q": q, "format": "jsonv2", "limit": 1, "accept-language": "en"})
        r.raise_for_status()
        hit = (r.json() or [None])[0]
        return (float(hit["lat"]), float(hit["lon"])) if hit and int(hit.get("place_rank") or 0) >= 16 else None
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        return None


BAD_PATH = re.compile(r"(?i)/(search|tag|tags|topic|topics|category|categories|author)(/|\?|$)|[?&](q|s|query)=")


async def real_article(client: httpx.AsyncClient, url: str) -> Optional[str]:
    try:
        r = await client.get(url)
    except httpx.HTTPError:
        return None
    final = str(r.url)
    path = httpx.URL(final).path.strip("/")
    if r.status_code in (404, 410) or (r.status_code < 400 and "html" not in r.headers.get("content-type", "")) or len(path) < 8 or BAD_PATH.search(final):
        return None
    return final


async def refresh_news(topic: str) -> None:
    from emergentintegrations.llm.chat import LlmChat, StreamDone, TextDelta, UserMessage
    prompt, days = NEWS_TOPICS[topic]
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    since = (datetime.now(timezone.utc) - timedelta(days=days)).strftime("%Y-%m-%d")
    try:
        async with EVENT_LOCK:
            chat = LlmChat(api_key=os.environ["EMERGENT_LLM_KEY"], session_id=f"news-{topic}-{int(time.time())}",
                           system_message="You find recent news on the web and answer with strict JSON only.").with_model("anthropic", "claude-sonnet-5-5") \
                .with_tools([{"type": "web_search_20250305", "name": "web_search", "max_uses": 5}])
            text = ""
            async for ev in chat.stream_message(UserMessage(text=prompt.format(today=today))):
                if isinstance(ev, TextDelta):
                    text += ev.content
                elif isinstance(ev, StreamDone):
                    break
        m = re.search(r"\[[\s\S]*\]", text)
        if not m:
            raise ValueError("no JSON list in reply")
        raw = json.loads(m.group(0))
        items, seen = [], set()
        for a in raw if isinstance(raw, list) else []:
            if not isinstance(a, dict) or not str(a.get("url", "")).startswith("http") or not a.get("title") or a["url"] in seen:
                continue
            if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(a.get("date") or "")) or not since <= a["date"] <= today:
                continue
            seen.add(a["url"])
            place = a.get("place") if isinstance(a.get("place"), str) else None
            if place:
                place = ", ".join(x for x in (re.sub(r"(?i)^(off|near|about|at)\s+", "", p.strip()) for p in place.split(",")) if x and not re.search(r"\d+\s*(km|mi|miles)\b", x)) or None
            where = None
            if topic == "shark" and place:
                parts = [x.strip() for x in place.split(",") if x.strip()]
                for k in range(min(len(parts) - 1, 2) + 1):
                    where = await geocode_place(", ".join(parts[k:]))
                    await asyncio.sleep(1.1)
                    if where:
                        break
            items.append({"title": str(a["title"])[:200], "url": a["url"], "source": str(a.get("source") or "")[:60] or None, "date": a["date"],
                          "place": place, "lat": where[0] if where else None, "lon": where[1] if where else None})
        async with httpx.AsyncClient(timeout=12, follow_redirects=True, headers={"User-Agent": "Mozilla/5.0 (compatible; TideBeaches/1.0; +https://tide.cool)"}) as client:
            finals = await asyncio.gather(*(real_article(client, x["url"]) for x in items))
        dropped = [x["url"] for x, f in zip(items, finals) if not f]
        items = [{**x, "url": f} for x, f in zip(items, finals) if f]
        if dropped:
            logger.info("news %s dropped %d unreachable links: %s", topic, len(dropped), dropped[:5])
        items.sort(key=lambda x: x["date"], reverse=True)
        if not items:
            raise ValueError(f"no usable articles ({len(dropped)} links unreachable)")
        await db.news.update_one({"topic": topic}, {"$set": {"topic": topic, "items": items, "at": time.time(), "error": None}}, upsert=True)
    except Exception as exc:
        logger.warning("news %s failed: %s", topic, exc)
        await db.news.update_one({"topic": topic}, {"$set": {"topic": topic, "failed_at": time.time(), "error": str(exc)[:200]}}, upsert=True)
    finally:
        NEWS_JOBS.pop(topic, None)


async def get_news(topic: str) -> dict:
    doc = await db.news.find_one({"topic": topic}, {"_id": 0}) or {}
    stale = (doc.get("at") or 0) < time.time() - NEWS_TTL and (doc.get("failed_at") or 0) < time.time() - 900
    if stale and topic not in NEWS_JOBS:
        NEWS_JOBS[topic] = True
        spawn(refresh_news(topic))
    since = (datetime.now(timezone.utc) - timedelta(days=NEWS_TOPICS[topic][1])).strftime("%Y-%m-%d")
    items = doc.get("items") or []
    recent = [x for x in items if x["date"] >= since]
    failing = (doc.get("failed_at") or 0) > (doc.get("at") or 0)
    return {"items": recent or items, "updating": topic in NEWS_JOBS, "stale": failing or (not recent and bool(items)),
            "updated_at": datetime.fromtimestamp(doc["at"], timezone.utc).isoformat() if doc.get("at") else None}


@api.get("/shark-news")
async def shark_news():
    d = await get_news("shark")
    return {**d, "items": d["items"][:6]}


@api.get("/surf-news")
async def surf_news():
    d = await get_news("surf")
    return {**d, "items": d["items"][:6]}


@api.get("/shark-map")
async def shark_map():
    d = await get_news("shark")
    since = (datetime.now(timezone.utc) - timedelta(days=NEWS_TOPICS["shark"][1])).strftime("%Y-%m-%d")
    spots: list = []
    for x in d["items"]:
        if x.get("lat") is None or x["date"] < since:
            continue
        rep_ = {"title": x["title"], "url": x["url"], "source": x.get("source"), "date": x["date"]}
        near_spot = next((sp for sp in spots if km_between((sp["lat"], sp["lon"]), (x["lat"], x["lon"])) <= 15), None)
        if near_spot:
            near_spot["reports"].append(rep_)
            near_spot["date"] = max(near_spot["date"], x["date"])
        else:
            spots.append({"place": x["place"], "lat": x["lat"], "lon": x["lon"], "date": x["date"], "reports": [rep_]})
    out = []
    for sp in spots:
        span = 0.25 / max(math.cos(math.radians(sp["lat"])), 0.2)
        near = await db.beaches.find({"lat": {"$gt": sp["lat"] - 0.25, "$lt": sp["lat"] + 0.25}, "lon": {"$gt": sp["lon"] - span, "$lt": sp["lon"] + span}},
                                     {"_id": 0, "slug": 1, "name": 1, "lat": 1, "lon": 1}).to_list(400)
        near = sorted(({"slug": b["slug"], "name": b["name"], "km": round(km_between((sp["lat"], sp["lon"]), (b["lat"], b["lon"])), 1)} for b in near
                       if b.get("slug") and b["name"].strip().lower() not in GENERIC_BEACH), key=lambda b: b["km"])
        out.append({**sp, "beaches": [b for b in near if b["km"] <= 25][:8]})
    return {"items": out, "updating": d["updating"]}


ACCESS_LOCK = asyncio.Lock()
TRAVEL_CACHE: dict = {}


async def nominatim_near(params: dict, lat: float, lon: float, km: float) -> list[dict]:
    dlat, dlon = km / 111, km / (111 * max(math.cos(math.radians(lat)), 0.2))
    async with ACCESS_LOCK:
        try:
            async with httpx.AsyncClient(timeout=15, headers=OSM_HEADERS) as client:
                r = await client.get("https://nominatim.openstreetmap.org/search", params={
                    **params, "viewbox": f"{lon - dlon},{lat + dlat},{lon + dlon},{lat - dlat}", "bounded": 1, "format": "jsonv2", "limit": 25, "extratags": 1, "accept-language": "en"})
            r.raise_for_status()
            rows = r.json()
        finally:
            await asyncio.sleep(1.1)
    out = []
    for x in rows if isinstance(rows, list) else []:
        try:
            la, lo = float(x["lat"]), float(x["lon"])
        except (KeyError, TypeError, ValueError):
            continue
        tags = x.get("extratags") or {}
        out.append({"name": x.get("name") or None, "lat": la, "lon": lo, "km": round(km_between((lat, lon), (la, lo)), 2),
                    "fee": tags.get("fee"), "capacity": tags.get("capacity"), "access": tags.get("access"), "type": x.get("type"),
                    "wheelchair": tags.get("wheelchair") or tags.get("toilets:wheelchair"), "hours": tags.get("opening_hours"), "tags": tags})
    return sorted(out, key=lambda r: r["km"])


async def access_sweep() -> None:
    await asyncio.sleep(120)
    while True:
        done = {d["slug"] async for d in db.beach_access.find({"v": 3}, {"_id": 0, "slug": 1})}
        batch = [b async for b in db.beaches.find({"photo_count": {"$gt": 0}, "slug": {"$exists": True}}, {"_id": 0, "slug": 1}).sort("views", -1).limit(len(done) + 60)
                 if b["slug"] not in done][:40]
        if not batch:
            return
        for b in batch:
            try:
                await beach_access(b["slug"])
            except Exception as exc:
                logger.info("access sweep %s: %s", b["slug"], exc)
                await asyncio.sleep(300)
            await asyncio.sleep(20)


GUARD_LOCK = asyncio.Lock()


async def guard_tile(la: int, lo: int) -> Optional[list]:
    key = f"{la},{lo}"
    saved = await db.guard_tiles.find_one({"tile": key}, {"_id": 0})
    if saved and saved.get("at", 0) > time.time() - 30 * 86400:
        return saved["posts"]
    async with GUARD_LOCK:
        els = await overpass_json(f'[out:json][timeout:40];nwr["emergency"~"^lifeguard"]({la},{lo},{la + 1},{lo + 1});out center 400;')
    if els is None:
        return saved["posts"] if saved else None
    posts = [[round(e.get("lat") or e["center"]["lat"], 5), round(e.get("lon") or e["center"]["lon"], 5), (e.get("tags", {}).get("seasonal") or e.get("tags", {}).get("opening_hours") or "")[:40]]
             for e in els if e.get("lat") is not None or e.get("center")]
    await db.guard_tiles.update_one({"tile": key}, {"$set": {"tile": key, "posts": posts, "at": time.time()}}, upsert=True)
    return posts


async def lifeguard_map(s: float, n: float, w: float, e: float) -> dict:
    w, e = max(w, -180), min(e, 180)
    tiles = [(la, lo) for la in range(math.floor(s), math.ceil(n)) for lo in range(math.floor(w), math.ceil(e))]
    if len(tiles) > 6:
        return {"items": [], "checked": -1, "zoom_in": True}
    posts = []
    for la, lo in tiles:
        posts += await guard_tile(la, lo) or []
    if not posts:
        return {"items": [], "checked": 0}
    rows = await db.beaches.find({"lat": {"$gte": s, "$lte": n}, "lon": {"$gte": w, "$lte": e}, "unnamed": {"$ne": True}},
                                 {"_id": 0, "slug": 1, "name": 1, "lat": 1, "lon": 1}).to_list(4000)
    out = []
    for r in rows:
        near = [(km_between((r["lat"], r["lon"]), (p[0], p[1])), p[2]) for p in posts if abs(p[0] - r["lat"]) < 0.01 and abs(p[1] - r["lon"]) < 0.015]
        if near:
            d, when = min(near)
            if d <= 0.8:
                out.append({**r, "note": f"lifeguard post {round(d * 1000 / 10) * 10:.0f} m away" + (f" · {when}" if when else " · usually seasonal")})
    return {"items": out[:800], "checked": len(posts)}


@api.get("/access-map")
async def access_map(kind: str = Query(pattern="^(dogs|accessible|lifeguards)$"), s: float = Query(ge=-90, le=90), n: float = Query(ge=-90, le=90),
                     w: float = Query(ge=-540, le=540), e: float = Query(ge=-540, le=540)):
    if kind == "lifeguards":
        return await lifeguard_map(s, n, w, e)
    q = {"access_score": {"$gt": 0}} if kind == "accessible" else {"$or": [{"dogs.rule": {"$in": ["yes", "leashed", "designated", "unleashed"]}}, {"dogs.when": {"$nin": [None, ""]}}]}
    docs = {d["slug"]: d async for d in db.beach_access.find({"v": 3, **q}, {"_id": 0, "slug": 1, "dogs": 1, "accessibility": 1, "access_score": 1})}
    box = {"slug": {"$in": list(docs)}, "lat": {"$gte": s, "$lte": n}}
    if e - w < 360:
        box["lon"] = {"$gte": max(w, -180), "$lte": min(e, 180)}
    rows = await db.beaches.find(box, {"_id": 0, "slug": 1, "name": 1, "lat": 1, "lon": 1}).to_list(800)
    checked = await db.beach_access.count_documents({"v": 3})
    return {"items": [{**r, "note": access_note(docs[r["slug"]])} for r in rows], "checked": checked}


@api.get("/beach-pages/{slug}/access")
async def beach_access(slug: str):
    saved = await db.beach_access.find_one({"slug": slug}, {"_id": 0})
    if saved and saved.get("at", 0) > time.time() - 30 * 86400 and saved.get("v") == 3:
        return saved
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "lat": 1, "lon": 1, "name": 1})
    if not b:
        raise HTTPException(404, "Beach not found")
    try:
        parking = await nominatim_near({"amenity": "parking"}, b["lat"], b["lon"], 1.5)
        bus = await nominatim_near({"q": "bus stop"}, b["lat"], b["lon"], 1.2)
        toilets = await nominatim_near({"amenity": "toilets"}, b["lat"], b["lon"], 1.0)
        showers = await nominatim_near({"amenity": "shower"}, b["lat"], b["lon"], 1.0)
        cafes = await nominatim_near({"amenity": "cafe"}, b["lat"], b["lon"], 1.0)
        guards = await nominatim_near({"q": "lifeguard"}, b["lat"], b["lon"], 1.5)
        selfs = await nominatim_near({"q": b["name"]}, b["lat"], b["lon"], 1.0)
    except (httpx.HTTPError, ValueError):
        if saved:
            return saved
        raise HTTPException(503, "Parking and bus stops are out of reach right now")
    parking = [p for p in parking if p["access"] not in ("private", "customers", "no")][:5]
    bus = [p for p in bus if p["type"] in ("bus_stop", "platform", "stop_position", "station")][:5]
    beach_tags = next((x.get("tags") or {} for x in selfs if x["type"] == "beach"), {})
    trim = lambda rows: [{k: v for k, v in r.items() if k != "tags"} for r in rows]
    toilets_ok = [t for t in toilets if (t.get("tags") or {}).get("wheelchair") in ("yes", "designated") or (t.get("tags") or {}).get("toilets:wheelchair") in ("yes", "designated")]
    wheelchair_tags = " ".join(f"{k}={v}" for k, v in beach_tags.items()).lower()
    access = {
        "step_free": beach_tags.get("wheelchair") in ("yes", "designated", "limited") and beach_tags.get("wheelchair"),
        "beach_wheelchair": bool(re.search(r"beach_wheelchair|beach wheelchair|amphibious|tiralo|hippocampe|audiolaplage", wheelchair_tags)),
        "accessible_toilets": len(toilets_ok),
        "accessible_parking": sum(1 for p in parking if (p.get("tags") or {}).get("capacity:disabled") not in (None, "no", "0") or (p.get("tags") or {}).get("wheelchair") == "yes"),
        "note": beach_tags.get("wheelchair:description"),
    }
    dogs = {"rule": beach_tags.get("dog"), "when": beach_tags.get("dog:conditional") or beach_tags.get("dog:seasonal"), "note": beach_tags.get("dog:description")}
    feats = sum(bool(x) for x in (access["step_free"], access["beach_wheelchair"], access["accessible_toilets"], access["accessible_parking"]))
    doc = {"slug": slug, "v": 3, "dogs": dogs, "access_score": feats + (1 if access["beach_wheelchair"] else 0) + (1 if access["step_free"] in ("yes", "designated") else 0), "parking": trim(parking), "bus": trim(bus), "toilets": trim(toilets[:4]), "showers": trim(showers[:3]), "cafes": trim(cafes[:4]),
           "lifeguards": trim([g for g in guards if re.search(r"(?i)lifeguard|rettung|sauvet|socorr|salvataggio|ratown|wopr|dlrg", f"{g['name'] or ''} {g['type']}")][:3]),
           "accessibility": access, "at": time.time()}
    await db.beach_access.update_one({"slug": slug}, {"$set": doc}, upsert=True)
    return doc


WIKI_API = "https://en.wikipedia.org/w/api.php"
WIKI_STOP = {"beach", "beaches", "bay", "the", "of", "and", "de", "la", "le", "playa", "plage", "praia", "spiaggia", "strand", "sands", "cove", "di", "del", "do", "da"}


def wiki_words(t: str) -> set:
    return {w for w in re.findall(r"[a-z0-9]+", unicodedata.normalize("NFKD", t).encode("ascii", "ignore").decode().lower()) if w not in WIKI_STOP and len(w) > 1}


async def wiki_find(client: httpx.AsyncClient, b: dict) -> Optional[dict]:
    want = wiki_words(b["name"])
    town = (b.get("area") or "").split(",")[0].strip()
    around = wiki_words(b.get("area") or "")
    fits = lambda title: bool(want) and want <= wiki_words(title) and wiki_words(title) - want <= around
    r = await client.get(WIKI_API, params={"action": "query", "list": "geosearch", "gscoord": f"{b['lat']}|{b['lon']}", "gsradius": 5000, "gslimit": 40, "format": "json"})
    geo = r.json().get("query", {}).get("geosearch", [])
    for g in geo:
        if fits(g["title"]) and g["dist"] <= 4000:
            return {"title": g["title"], "kind": "beach"}
    r = await client.get(WIKI_API, params={"action": "query", "generator": "search", "gsrsearch": f"{b['name']} {town}", "gsrlimit": 5, "prop": "coordinates", "format": "json"})
    for pg in (r.json().get("query", {}).get("pages") or {}).values():
        co = (pg.get("coordinates") or [{}])[0]
        if fits(pg["title"]) and co.get("lat") is not None and km_between((b["lat"], b["lon"]), (co["lat"], co["lon"])) <= 6:
            return {"title": pg["title"], "kind": "beach"}
    if town:
        tw = wiki_words(town)
        near = next((g for g in geo if tw and wiki_words(g["title"].split(",")[0]) == tw), None)
        if near:
            return {"title": near["title"], "kind": "place"}
        r = await client.get(WIKI_API, params={"action": "query", "generator": "search", "gsrsearch": town, "gsrlimit": 5, "prop": "coordinates", "format": "json"})
        for pg in (r.json().get("query", {}).get("pages") or {}).values():
            co = (pg.get("coordinates") or [{}])[0]
            if tw and wiki_words(pg["title"]) - around == set() and tw <= wiki_words(pg["title"]) and co.get("lat") is not None and km_between((b["lat"], b["lon"]), (co["lat"], co["lon"])) <= 20:
                return {"title": pg["title"], "kind": "place"}
    return None


@api.get("/beach-pages/{slug}/wiki")
async def beach_wiki(slug: str):
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "name": 1, "area": 1, "lat": 1, "lon": 1, "wiki": 1})
    if not b:
        raise HTTPException(404, "Beach not found")
    if b.get("wiki") and b["wiki"].get("at", 0) > time.time() - 30 * 86400:
        return b["wiki"]
    try:
        async with httpx.AsyncClient(timeout=12, headers={"User-Agent": "tide.cool/1.0 (https://tide.cool; noisyboiler@googlemail.com)"}) as client:
            hit = await wiki_find(client, b)
            summary = None
            if hit:
                r = await client.get(f"https://en.wikipedia.org/api/rest_v1/page/summary/{quote(hit['title'].replace(' ', '_'), safe='')}")
                if r.status_code == 200:
                    summary = (r.json().get("extract") or "")[:280] or None
    except (httpx.HTTPError, ValueError):
        return {"title": None}
    doc = {"title": hit["title"] if hit else None, "kind": hit["kind"] if hit else None, "summary": summary,
           "url": f"https://en.wikipedia.org/wiki/{quote(hit['title'].replace(' ', '_'))}" if hit else None, "at": time.time()}
    await db.beaches.update_one({"slug": slug}, {"$set": {"wiki": doc}})
    return doc


FACT_LOCK = asyncio.Semaphore(3)
squash = lambda t: re.sub(r"\s+", " ", t).strip().lower()


@api.get("/beach-pages/{slug}/fact")
async def beach_fact(slug: str):
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "name": 1, "fact": 1})
    if not b:
        raise HTTPException(404, "Beach not found")
    if b.get("fact") and "facts" in b["fact"] and b["fact"].get("at", 0) > time.time() - 90 * 86400:
        return b["fact"]
    wiki = await beach_wiki(slug)
    if not wiki.get("title"):
        return {"fact": None}
    from emergentintegrations.llm.chat import LlmChat, UserMessage
    try:
        async with httpx.AsyncClient(timeout=12, headers={"User-Agent": "tide.cool/1.0 (https://tide.cool; noisyboiler@googlemail.com)"}) as client:
            r = await client.get(WIKI_API, params={"action": "query", "prop": "extracts", "explaintext": 1, "titles": wiki["title"], "format": "json", "redirects": 1})
            text = next(iter((r.json().get("query", {}).get("pages") or {}).values()), {}).get("extract", "")[:9000]
        if len(text) < 200:
            return {"fact": None}
        async with FACT_LOCK:
            chat = LlmChat(api_key=os.environ["EMERGENT_LLM_KEY"], session_id=f"fact-{slug}-{int(time.time())}",
                           system_message="You pick facts strictly from the text you are given and answer with strict JSON only.").with_model("anthropic", "claude-sonnet-5-5")
            reply = await chat.send_message(UserMessage(text=(
                f"Here is the Wikipedia article '{wiki['title']}' (it is about {'the beach ' + b['name'] if wiki.get('kind') == 'beach' else 'the place near ' + b['name']}).\n\n{text}\n\n"
                "Pick up to 5 surprising, delightful fun facts a beach visitor would not expect, most surprising first, each about something different. "
                "Use ONLY what the text says, no outside knowledge. "
                'Answer as a JSON list: [{"fact": "<one friendly sentence, max 30 words>", "quote": "<the exact sentence from the text that proves it>"}]. '
                "If nothing is genuinely surprising, answer [].")))
        m = re.search(r"\[[\s\S]*\]", reply or "")
        got = json.loads(m.group(0)) if m else []
    except (httpx.HTTPError, ValueError, KeyError) as exc:
        logger.info("beach fact %s: %s", slug, exc)
        return {"fact": None}
    facts = [g["fact"].strip() for g in (got if isinstance(got, list) else []) if isinstance(g, dict) and isinstance(g.get("fact"), str)
             and isinstance(g.get("quote"), str) and len(g["quote"]) > 20 and squash(g["quote"]) in squash(text)][:5]
    doc = {"fact": facts[0] if facts else None, "facts": facts, "source": wiki["url"] if facts else None, "title": wiki["title"], "at": time.time()}
    await db.beaches.update_one({"slug": slug}, {"$set": {"fact": doc}})
    return doc


SUMMARY_LOCK = asyncio.Semaphore(3)


GRIM_TITLE = re.compile(r"(?i)\b(1\d{3}|20\d{2})\b|crash|ambush|clash|battle|massacre|attack|bombing|shooting|disaster|murder|killing|siege|war\b")


async def map_facts(b: dict) -> list:
    here = (b["lat"], b["lon"])
    town = (b.get("area") or "").split(",")[0].strip()
    facts = [f"Location: {b.get('area') or 'unknown area'} (coordinates {b['lat']:.3f}, {b['lon']:.3f}).",
             "It is on a lake or river, not the sea, so there are no sea tides." if b.get("inland") else "It is on the sea coast."]
    if b.get("unnamed") and town:
        facts.append(f"It has no official name; Tide calls it 'beach near {town}'.")
    near = sorted(((km_between(here, (d["lat"], d["lon"])), d["name"]) for d in await db.beaches.find(
        {**near_box(b["lat"], b["lon"], 6), "slug": {"$ne": b["slug"]}, "unnamed": {"$ne": True}, "naturist": {"$ne": True}, "duplicate_of": {"$exists": False}},
        {"_id": 0, "name": 1, "lat": 1, "lon": 1}).limit(60).to_list(60)), key=lambda t: t[0])
    near = [(k, n) for k, n in near if k <= 6 and n != b["name"]][:4]
    if near:
        facts.append("Named beaches nearby: " + "; ".join(f"{n} ({k:.1f} km)" for k, n in near) + ".")
    try:
        async with httpx.AsyncClient(timeout=10, headers={"User-Agent": "tide.cool/1.0 (https://tide.cool; noisyboiler@googlemail.com)"}) as client:
            r = await client.get(WIKI_API, params={"action": "query", "list": "geosearch", "gscoord": f"{b['lat']}|{b['lon']}", "gsradius": 5000, "gslimit": 8, "format": "json"})
            geo = r.json().get("query", {}).get("geosearch", [])
    except (httpx.HTTPError, ValueError):
        geo = []
    geo = [g for g in geo if not GRIM_TITLE.search(g["title"])]
    if geo:
        facts.append("Places with Wikipedia articles nearby: " + "; ".join(f"{g['title']} ({g['dist'] / 1000:.1f} km)" for g in geo[:6]) + ".")
    return facts


async def map_summary(slug: str) -> dict:
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0})
    facts = await map_facts(b)
    if not any(f.startswith(("Named beaches nearby", "Places with Wikipedia")) for f in facts):
        doc = {"text": None, "kind": "map", "at": time.time()}
        await db.beaches.update_one({"slug": slug}, {"$set": {"summary": doc}})
        return doc
    from emergentintegrations.llm.chat import LlmChat, UserMessage
    try:
        async with SUMMARY_LOCK:
            chat = LlmChat(api_key=os.environ["EMERGENT_LLM_KEY"], session_id=f"mapsum-{slug}-{int(time.time())}",
                           system_message="You write short, accurate place summaries strictly from the facts given, in plain friendly British English.").with_model("anthropic", "claude-sonnet-5-5")
            reply = await chat.send_message(UserMessage(text=(
                f"Beach: {b['name']}\nFacts:\n- " + "\n- ".join(facts) + "\n\n"
                "Write a 2 sentence summary (max 55 words) for someone thinking of visiting: where it is and what is close by. "
                "Use ONLY the facts above. Do not describe sand, scenery, facilities, crowds, safety or water quality unless a fact states it. "
                "Never guess, never mention coordinates, and never mention missing information. Answer with the summary only.")))
    except (ValueError, KeyError) as exc:
        logger.info("map summary %s: %s", slug, exc)
        return {"text": None}
    out = (reply or "").strip().strip('"')
    doc = {"text": out if 20 < len(out) <= 500 else None, "kind": "map", "title": None, "url": None, "at": time.time()}
    await db.beaches.update_one({"slug": slug}, {"$set": {"summary": doc}})
    return doc


@api.get("/beach-pages/{slug}/summary")
async def beach_ai_summary(slug: str):
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "name": 1, "area": 1, "summary": 1, "naturist": 1})
    if not b:
        raise HTTPException(404, "Beach not found")
    if b.get("summary") and b["summary"].get("at", 0) > time.time() - 180 * 86400:
        return b["summary"]
    wiki = await beach_wiki(slug)
    day = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    if not wiki.get("title"):
        if b.get("naturist"):
            return {"text": None}
        if (await db.cache.find_one_and_update({"_id": f"summary-quota-{day}"}, {"$inc": {"n": 1}}, upsert=True, return_document=True))["n"] > 1500:
            return {"text": None}
        return await map_summary(slug)
    if (await db.cache.find_one_and_update({"_id": f"summary-quota-{day}"}, {"$inc": {"n": 1}}, upsert=True, return_document=True))["n"] > 1500:
        return {"text": None}
    from emergentintegrations.llm.chat import LlmChat, UserMessage
    about = f"the beach {b['name']}" if wiki.get("kind") == "beach" else f"{wiki['title']}, the place where {b['name']} is"
    try:
        async with httpx.AsyncClient(timeout=12, headers={"User-Agent": "tide.cool/1.0 (https://tide.cool; noisyboiler@googlemail.com)"}) as client:
            r = await client.get(WIKI_API, params={"action": "query", "prop": "extracts", "explaintext": 1, "titles": wiki["title"], "format": "json", "redirects": 1})
            text = next(iter((r.json().get("query", {}).get("pages") or {}).values()), {}).get("extract", "")[:8000]
        if len(text) < 150:
            return {"text": None}
        async with SUMMARY_LOCK:
            chat = LlmChat(api_key=os.environ["EMERGENT_LLM_KEY"], session_id=f"summary-{slug}-{int(time.time())}",
                           system_message="You write short, accurate summaries strictly from the text you are given, in plain friendly British English.").with_model("anthropic", "claude-sonnet-5-5")
            reply = await chat.send_message(UserMessage(text=(
                f"Here is the Wikipedia article '{wiki['title']}' about {about} ({b.get('area', '')}).\n\n{text}\n\n"
                "Write a 2 to 3 sentence summary (max 70 words) for someone thinking of visiting, in your own words: what it is, where, and what makes it notable. "
                "Use ONLY facts in the text. No opinions, no marketing words, no invented details, no tide or safety claims. "
                "Answer with the summary only. If the text is not about this place, answer NONE.")))
    except (httpx.HTTPError, ValueError, KeyError) as exc:
        logger.info("beach summary %s: %s", slug, exc)
        return {"text": None}
    out = (reply or "").strip().strip('"')
    doc = {"text": None if not out or out.upper().startswith("NONE") or len(out) > 600 else out, "title": wiki["title"], "kind": wiki.get("kind"), "url": wiki["url"], "at": time.time()}
    await db.beaches.update_one({"slug": slug}, {"$set": {"summary": doc}})
    return doc


async def owner_token() -> str:
    d = await db.cache.find_one({"_id": "owner-insights-token"})
    if d:
        return d["token"]
    t = secrets.token_urlsafe(24)
    await db.cache.insert_one({"_id": "owner-insights-token", "token": t})
    return t


async def search_insights(days: int = 7) -> dict:
    import gsc
    end = datetime.now(timezone.utc).date()
    start = end - timedelta(days=days - 1)
    prev_start = start - timedelta(days=days)
    pages, prev, queries = await asyncio.gather(gsc.analytics(str(start), str(end), ["page"], 5000), gsc.analytics(str(prev_start), str(start - timedelta(days=1)), ["page"], 5000),
                                                gsc.analytics(str(start), str(end), ["query"], 25))
    def fold(rows):
        out: dict = {}
        for r in rows:
            slug = gsc.beach_slug(r["keys"][0])
            if not slug:
                continue
            x = out.setdefault(slug, {"clicks": 0, "impressions": 0, "pos": 0.0})
            x["pos"] = (x["pos"] * x["impressions"] + r["position"] * r["impressions"]) / max(1, x["impressions"] + r["impressions"])
            x["clicks"] += r["clicks"]
            x["impressions"] += r["impressions"]
        return out
    now, before = fold(pages), fold(prev)
    names = {d["slug"]: d async for d in db.beaches.find({"slug": {"$in": list(now)}}, {"_id": 0, "slug": 1, "name": 1, "area": 1, "duplicate_of": 1})}
    rows = [{"slug": k, "name": names.get(k, {}).get("name", k), "area": names.get(k, {}).get("area", ""), "duplicate": bool(names.get(k, {}).get("duplicate_of")),
             **v, "pos": round(v["pos"], 1), "ctr": round(v["clicks"] / v["impressions"] * 100, 1) if v["impressions"] else 0,
             "change": v["impressions"] - before.get(k, {}).get("impressions", 0)} for k, v in now.items()]
    top = sorted(rows, key=lambda r: (-r["clicks"], -r["impressions"]))[:25]
    low = sorted([r for r in rows if r["impressions"] >= 5 and r["ctr"] < 3 and r["pos"] <= 15], key=lambda r: -r["impressions"])[:20]
    rising = sorted([r for r in rows if r["change"] >= 3], key=lambda r: -r["change"])[:10]
    total = {"clicks": sum(r["clicks"] for r in pages), "impressions": sum(r["impressions"] for r in pages), "beach_pages": len(rows)}
    return {"from": str(start), "to": str(end), "total": total, "top": top, "low": low, "rising": rising,
            "queries": [{"q": r["keys"][0], "clicks": r["clicks"], "impressions": r["impressions"], "pos": round(r["position"], 1)} for r in queries]}


def insights_html(d: dict, full: bool = True) -> str:
    def table(rows, cols):
        head = "".join(f"<th style='text-align:left;padding:4px 8px'>{c}</th>" for c, _ in cols)
        body = "".join("<tr>" + "".join(f"<td style='padding:4px 8px;border-top:1px solid #1E3A57'>{f(r)}</td>" for _, f in cols) + "</tr>" for r in rows)
        return f"<table style='border-collapse:collapse;font-size:13px'><tr>{head}</tr>{body}</table>" if rows else "<p>none this week</p>"
    link = lambda r: f"<a style='color:#7DD3FC' href='{SITE}/beach/{escape(r['slug'])}'>{escape(r['name'])}</a>" + (" <small>(duplicate page)</small>" if r.get("duplicate") else "")
    cols = [("beach", link), ("clicks", lambda r: r["clicks"]), ("impressions", lambda r: r["impressions"]), ("CTR", lambda r: f"{r['ctr']}%"), ("position", lambda r: r["pos"])]
    t = d["total"]
    rise = lambda r: "+" + str(r["change"])
    return (f"<div style='font-family:sans-serif;color:#E6F0F8;background:#070F18;padding:20px'><h1 style='font-size:22px'>Tide on Google · {d['from']} to {d['to']}</h1>"
            f"<p>{t['clicks']} clicks · {t['impressions']} impressions · {t['beach_pages']} beach pages shown in Google search</p>"
            f"<h2 style='font-size:16px'>Beaches people found Tide through</h2>{table(d['top'][:25 if full else 10], cols)}"
            f"<h2 style='font-size:16px'>Seen a lot, rarely clicked</h2><p style='font-size:12px;color:#8BA2B9'>5+ impressions, under 3% clicked, in Google's top 15</p>{table(d['low'][:20 if full else 8], cols)}"
            f"<h2 style='font-size:16px'>Rising this week</h2>{table(d['rising'], cols + [('vs last week', rise)])}"
            f"<h2 style='font-size:16px'>Top searches</h2>{table(d['queries'][:25 if full else 10], [('search', lambda r: escape(r['q'])), ('clicks', lambda r: r['clicks']), ('impressions', lambda r: r['impressions']), ('position', lambda r: r['pos'])])}"
            "<p style='font-size:11px;color:#577390'>From Google Search Console (last 2 days still filling in).</p></div>")


@api.get("/owner/search-insights")
async def owner_search_insights(token: str = Query(...), days: int = Query(default=7, ge=1, le=90)):
    if not secrets.compare_digest(token, await owner_token()):
        raise HTTPException(403, "Not allowed")
    try:
        d = await search_insights(days)
    except Exception as exc:
        logger.info("search insights failed: %s", exc)
        raise HTTPException(503, "Google Search Console is not reachable right now")
    return Response(content=f"<!doctype html><html><head><meta charset=utf-8><meta name=robots content=noindex><title>Tide search insights</title></head><body style='margin:0;background:#070F18'>{insights_html(d)}</body></html>",
                    media_type="text/html; charset=utf-8")


async def insights_email_loop() -> None:
    await asyncio.sleep(600)
    while True:
        now = datetime.now(timezone.utc)
        week = now.strftime("%G-W%V")
        if now.weekday() == 0 and now.hour >= 8 and os.environ.get("GSC_CONNECTION_ID") and not await db.cache.find_one({"_id": f"insights-sent-{week}"}):
            try:
                d = await search_insights(7)
                link = f"{SITE}/api/owner/search-insights?token={await owner_token()}"
                await send_email(to=[OWNER_EMAIL], subject=f"Tide on Google this week: {d['total']['clicks']} clicks, {d['total']['impressions']} impressions",
                                 html=insights_html(d, full=False) + f"<p style='font-family:sans-serif'><a href='{link}'>open the full report</a> · <a href='{link}&days=28'>last 28 days</a></p>",
                                 idempotency_key=f"insights-{week}")
                await db.cache.insert_one({"_id": f"insights-sent-{week}", "at": time.time()})
            except Exception as exc:
                logger.info("insights email failed: %s", exc)
        await asyncio.sleep(3600)


FACT_WARM = {"busy": False}
BEACH_TITLE = re.compile(r"(?i)\b(beach|beaches|bay|cove|sands|strand|playa|plage|praia|spiaggia|plaża|lido|shore|bucht|machair|lagoon)\b")
BEACH_FACTS = {"fact.facts.0": {"$exists": True}, "fact.title": {"$regex": BEACH_TITLE.pattern}, "photo_count": {"$gt": 0}, "naturist": {"$ne": True}}


async def warm_facts(n: int) -> None:
    if FACT_WARM["busy"]:
        return
    FACT_WARM["busy"] = True
    try:
        pool = [d async for d in db.beaches.find({"photo_count": {"$gt": 0}, "fact": {"$exists": False}}, {"_id": 0, "slug": 1}).sort("views", -1).limit(400)]
        random.shuffle(pool)
        made = 0
        for d in pool[:n * 4]:
            if made >= n:
                break
            w = await beach_wiki(d["slug"])
            if w.get("title") and BEACH_TITLE.search(w["title"]) and (await beach_fact(d["slug"])).get("fact"):
                made += 1
    finally:
        FACT_WARM["busy"] = False


@api.get("/fun-facts")
async def fun_facts(n: int = Query(12, ge=1, le=30)):
    rows = [d async for d in db.beaches.aggregate([
        {"$match": BEACH_FACTS},
        {"$sample": {"size": n}},
        {"$project": {"_id": 0, "slug": 1, "name": 1, "area": 1, "facts": "$fact.facts", "source": "$fact.source"}}])]
    if await db.beaches.count_documents(BEACH_FACTS) < 60:
        spawn(warm_facts(8))
    out = []
    for r in rows:
        photo = ((await db.beach_photos.find_one({"slug": r["slug"]}, {"_id": 0, "photos": 1}) or {}).get("photos") or [None])[0]
        out.append({"slug": r["slug"], "name": r["name"], "area": r.get("area"), "fact": random.choice(r["facts"]), "source": r.get("source"),
                    "photo": re.sub(r"/\d+px-", "/960px-", photo["url"]) if photo else None})
    return {"items": out}


DAILY_FACT_LOCK = asyncio.Lock()


@api.get("/fact-of-the-day")
async def fact_of_the_day():
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    async with DAILY_FACT_LOCK:
        saved = await db.daily_facts.find_one({"date": today}, {"_id": 0})
        if saved:
            return saved
        recent = {d["slug"] async for d in db.daily_facts.find({}, {"_id": 0, "slug": 1}).sort("date", -1).limit(120)}
        rng = random.Random(today)
        ready = [d async for d in db.beaches.find({"fact.fact": {"$type": "string"}, "wiki.kind": "beach", "photo_count": {"$gt": 0}, "slug": {"$nin": list(recent)}, "naturist": {"$ne": True}}, {"_id": 0, "slug": 1})]
        pick = rng.choice(ready)["slug"] if len(ready) >= 10 else None
        if not pick:
            pool = [d async for d in db.beaches.find({"photo_count": {"$gt": 0}, "fact": {"$exists": False}, "slug": {"$nin": list(recent)}, "naturist": {"$ne": True}}, {"_id": 0, "slug": 1}).sort("views", -1).limit(300)]
            rng.shuffle(pool)
            for d in pool[:12]:
                if (await beach_wiki(d["slug"])).get("kind") == "beach" and (await beach_fact(d["slug"])).get("fact"):
                    pick = d["slug"]
                    break
            if not pick and ready:
                pick = rng.choice(ready)["slug"]
        if not pick:
            return {"date": today, "slug": None}
        b = await db.beaches.find_one({"slug": pick}, {"_id": 0, "slug": 1, "name": 1, "area": 1, "fact": 1})
        photo = ((await db.beach_photos.find_one({"slug": pick}, {"_id": 0, "photos": 1}) or {}).get("photos") or [None])[0]
        doc = {"date": today, "slug": pick, "name": b["name"], "area": b.get("area"), "fact": b["fact"]["fact"], "source": b["fact"].get("source"),
               "photo": re.sub(r"/\d+px-", "/960px-", photo["url"]) if photo else None, "artist": (photo or {}).get("artist")}
        await db.daily_facts.update_one({"date": today}, {"$set": doc}, upsert=True)
        return doc


FOOD_KINDS = {"pub": "pub", "bar": "bar", "cafe": "café", "restaurant": "restaurant", "fast_food": "takeaway", "ice_cream": "ice cream"}


@api.get("/beach-pages/{slug}/food")
async def beach_food(slug: str):
    saved = await db.beach_food.find_one({"slug": slug}, {"_id": 0})
    if saved and saved.get("at", 0) > time.time() - 14 * 86400:
        return saved
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "lat": 1, "lon": 1})
    if not b:
        raise HTTPException(404, "Beach not found")
    q = (f'[out:json][timeout:25];nwr["amenity"~"^({"|".join(FOOD_KINDS)})$"]["name"](around:900,{b["lat"]},{b["lon"]});out tags center 80;')
    els = None
    async with httpx.AsyncClient(timeout=30, headers={"User-Agent": "tide.cool/1.0 (https://tide.cool)"}) as client:
        for url in BULK_OVERPASS:
            try:
                r = await client.post(url, data={"data": q})
                r.raise_for_status()
                d = r.json()
                if "runtime error" not in (d.get("remark") or ""):
                    els = d.get("elements", [])
                    break
            except (httpx.HTTPError, ValueError):
                continue
    if els is None:
        if saved:
            return saved
        raise HTTPException(503, "Places to eat are out of reach right now")
    items = []
    for e in els:
        t = e.get("tags", {})
        la, lo = (e.get("lat"), e.get("lon")) if e["type"] == "node" else ((e.get("center") or {}).get("lat"), (e.get("center") or {}).get("lon"))
        if la is None or t.get("access") == "private":
            continue
        site = t.get("website") or t.get("contact:website") or t.get("url")
        if site and not site.startswith("http"):
            site = f"https://{site}"
        items.append({"name": t.get("name:en") or t["name"], "kind": FOOD_KINDS.get(t.get("amenity"), t.get("amenity")), "lat": la, "lon": lo,
                      "km": round(km_between((b["lat"], b["lon"]), (la, lo)), 2), "website": site, "cuisine": (t.get("cuisine") or "").replace(";", ", ").replace("_", " ") or None,
                      "hours": t.get("opening_hours"), "outdoor": t.get("outdoor_seating") == "yes"})
    items.sort(key=lambda x: x["km"])
    doc = {"slug": slug, "items": items[:12], "at": time.time()}
    await db.beach_food.update_one({"slug": slug}, {"$set": doc}, upsert=True)
    return doc


WALK_NETWORK = {"iwn": "international trail", "nwn": "national trail", "rwn": "regional trail", "lwn": "local walk"}


async def overpass_json(q: str):
    async with httpx.AsyncClient(timeout=30, headers={"User-Agent": "tide.cool/1.0 (https://tide.cool)"}) as client:
        for url in BULK_OVERPASS:
            try:
                r = await client.post(url, data={"data": q})
                r.raise_for_status()
                d = r.json()
                if "runtime error" not in (d.get("remark") or ""):
                    return d.get("elements", [])
            except (httpx.HTTPError, ValueError):
                continue
    return None


def social_url(kind: str, v: str) -> Optional[str]:
    v = v.strip().split(";")[0].strip()
    if not v:
        return None
    host = "facebook.com" if kind == "facebook" else "instagram.com"
    if v.startswith("http"):
        return v if host in v else None
    return f"https://www.{host}/{v.lstrip('@')}"


async def wikidata_social(wiki_url: str) -> dict:
    title = wiki_url.rsplit("/wiki/", 1)[-1]
    lang = re.search(r"https://(\w+)\.wikipedia", wiki_url)
    async with httpx.AsyncClient(timeout=12, headers={"User-Agent": "tide.cool/1.0 (https://tide.cool)"}) as client:
        r = await client.get(f"https://{lang.group(1) if lang else 'en'}.wikipedia.org/w/api.php",
                             params={"action": "query", "prop": "pageprops", "titles": unquote(title), "format": "json", "redirects": 1})
        qid = next((p.get("pageprops", {}).get("wikibase_item") for p in r.json().get("query", {}).get("pages", {}).values()), None)
        if not qid:
            return {}
        e = (await client.get("https://www.wikidata.org/w/api.php", params={"action": "wbgetentities", "ids": qid, "props": "claims", "format": "json"})).json()
    claims = e.get("entities", {}).get(qid, {}).get("claims", {})
    val = lambda p: next((c["mainsnak"].get("datavalue", {}).get("value") for c in claims.get(p, []) if c["mainsnak"].get("datavalue")), None)
    return {k: social_url(k, v) for k, v in (("facebook", val("P2013")), ("instagram", val("P2003"))) if isinstance(v, str)}


@api.get("/beach-pages/{slug}/social")
async def beach_social(slug: str):
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "name": 1, "lat": 1, "lon": 1, "social": 1, "wiki": 1})
    if not b:
        raise HTTPException(404, "We couldn't find that beach")
    if b.get("social") and b["social"].get("v") == 2 and b["social"].get("at", 0) > time.time() - 90 * 86400:
        return b["social"]
    links, label = {}, b["name"]
    els = await overpass_json(f'[out:json][timeout:20];nwr(around:500,{b["lat"]},{b["lon"]})["natural"="beach"][~"^(contact:)?(facebook|instagram)$"~"."];out tags 5;')
    for e in els or []:
        t = e.get("tags", {})
        for k in ("facebook", "instagram"):
            v = t.get(f"contact:{k}") or t.get(k)
            if v and k not in links and social_url(k, v):
                links[k] = social_url(k, v)
    wiki = b.get("wiki") or {}
    if len(links) < 2 and wiki.get("url"):
        try:
            more = await wikidata_social(wiki["url"])
            if more:
                label = wiki.get("title") or label
                links = {**more, **links}
        except (httpx.HTTPError, ValueError) as exc:
            logger.info("wikidata social %s: %s", slug, exc)
    data = {**{k: v for k, v in (b.get("social") or {}).items() if k in ("club", "club_name")}, **links, "label": label, "at": time.time()}
    if els is not None:
        await db.beaches.update_one({"slug": slug}, {"$set": {"social": data}})
    if (b.get("social") or {}).get("v") != 2 and slug not in SOCIAL_JOBS and len(SOCIAL_JOBS) < 4:
        SOCIAL_JOBS.add(slug)
        spawn(social_search(slug))
        return {**data, "status": "searching"}
    return data


SOCIAL_JOBS: set = set()
SOCIAL_BAD = re.compile(r"(?i)/(search|hashtag|explore|p|reel|reels|stories|watch|events|groups|share|sharer|login|photo|photos|posts|tr)(/|$|\?)|profile\.php")


def social_ok(kind: str, url, name: str, town: str) -> Optional[str]:
    if not isinstance(url, str):
        return None
    u = urlparse(url.strip())
    host = "facebook.com" if kind == "facebook" else "instagram.com"
    if u.scheme != "https" or not (u.netloc == host or u.netloc.endswith("." + host)) or SOCIAL_BAD.search(u.path) or len(u.path.strip("/")) < 3:
        return None
    handle = fold(unquote(u.path)).replace("-", "").replace("_", "").replace(".", "")
    words = [w for w in re.findall(r"[\w'’-]{4,}", fold(name)) if w not in STORY_GENERIC] or [fold(town).replace(" ", "")]
    return f"https://www.{host}/{u.path.strip('/').split('/')[0]}" if any(w and w.replace("'", "").replace("-", "") in handle for w in words) else None


async def social_search(slug: str) -> None:
    from emergentintegrations.llm.chat import LlmChat, StreamDone, TextDelta, UserMessage
    try:
        b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "name": 1, "area": 1, "social": 1})
        async with STORY_SEM:
            chat = LlmChat(api_key=os.environ["EMERGENT_LLM_KEY"], session_id=f"social-{slug}",
                           system_message="You find official social media pages on the web and answer with strict JSON only.").with_model("anthropic", "claude-sonnet-5-5") \
                .with_tools([{"type": "web_search_20250305", "name": "web_search", "max_uses": 3}])
            text = ""
            prompt = (f"Beach: {b['name']}, {b['area']}. Search the web for an official or long-running Facebook page or Instagram account dedicated to THIS beach "
                      "(the beach itself, its lifeguard or surf life saving club, or its beach management). Not the town, not a hotel, not a hashtag. "
                      "Also find the website of the surf life saving club or volunteer lifeguard club that patrols this beach, if one exists. "
                      'Reply {"facebook": "https://www.facebook.com/...", "instagram": "https://www.instagram.com/...", "club": "https://...", "club_name": "..."} using null when you are not sure.')
            async for ev in chat.stream_message(UserMessage(text=prompt)):
                if isinstance(ev, TextDelta):
                    text += ev.content
                elif isinstance(ev, StreamDone):
                    break
        m = re.search(r"\{[\s\S]*\}", text)
        raw = json.loads(m.group(0)) if m else {}
        town = (b.get("area") or "").split(",")[0]
        found = {k: v for k in ("facebook", "instagram") if (v := social_ok(k, raw.get(k), b["name"], town))}
        club = raw.get("club")
        if isinstance(club, str) and club.startswith("https://") and not re.search(r"facebook\.com|instagram\.com", club) and await source_mentions(club, b):
            found.update(club=club[:300], club_name=str(raw.get("club_name") or "lifeguard club")[:80])
        keep = {k: v for k, v in (b.get("social") or {}).items() if k in ("facebook", "instagram")}
        await db.beaches.update_one({"slug": slug}, {"$set": {"social": {**found, **keep, "label": b["name"], "web": True, "v": 2, "at": time.time()}}})
    except Exception as exc:
        logger.info("social search %s failed: %s", slug, exc)
    finally:
        SOCIAL_JOBS.discard(slug)


@api.get("/beach-pages/{slug}/history")
async def beach_history(slug: str):
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "wiki": 1, "history": 1})
    if not b:
        raise HTTPException(404, "We couldn't find that beach")
    if b.get("history") and b["history"].get("at", 0) > time.time() - 30 * 86400:
        return b["history"]
    wiki = b.get("wiki") or {}
    if not wiki.get("url"):
        return {"text": None}
    lang = re.search(r"https://(\w+)\.wikipedia", wiki["url"])
    title = unquote(wiki["url"].rsplit("/wiki/", 1)[-1])
    try:
        async with httpx.AsyncClient(timeout=12, headers={"User-Agent": "tide.cool/1.0 (https://tide.cool)"}) as client:
            r = await client.get(f"https://{lang.group(1) if lang else 'en'}.wikipedia.org/w/api.php",
                                 params={"action": "query", "prop": "extracts", "explaintext": 1, "titles": title, "format": "json", "redirects": 1})
        text = next(iter(r.json().get("query", {}).get("pages", {}).values()), {}).get("extract") or ""
    except (httpx.HTTPError, ValueError) as exc:
        logger.info("history %s: %s", slug, exc)
        return {"text": None, "error": "history is out of reach right now"}
    m = re.search(r"\n==\s*(History|Historia|Histoire|Geschichte|Storia|História)[^=\n]*==\s*\n([\s\S]*?)(?=\n==[^=])", text, re.I)
    body = m.group(2) if m else ""
    paras = [re.sub(r"\s+", " ", p).strip() for p in re.split(r"\n+", re.sub(r"\n===?[^=\n]+===?\n", "\n", body)) if len(p.strip()) > 60 and not p.strip().endswith(":")]
    data = {"text": paras[:4] or None, "title": wiki.get("title"), "url": wiki["url"] + ("#History" if m else ""), "at": time.time()}
    await db.beaches.update_one({"slug": slug}, {"$set": {"history": data}})
    return data


STORY_JOBS: set = set()


async def find_beach_stories(slug: str) -> None:
    from emergentintegrations.llm.chat import LlmChat, StreamDone, TextDelta, UserMessage
    try:
        b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "name": 1, "area": 1, "lat": 1, "lon": 1})
        async with STORY_SEM:
            chat = LlmChat(api_key=os.environ["EMERGENT_LLM_KEY"], session_id=f"stories-{slug}",
                           system_message="You research beach history on the web and answer with strict JSON only.").with_model("anthropic", "claude-sonnet-5-5") \
                .with_tools([{"type": "web_search_20250305", "name": "web_search", "max_uses": 4}])
            text = ""
            prompt = (f"Beach: {b['name']}, {b['area']} (lat {b['lat']:.4f}, lon {b['lon']:.4f}). Search the web for true stories and history about THIS beach: "
                      "shipwrecks, smugglers, wartime events, famous visitors, legends, discoveries, rescues, how it changed over time. Not the wider region. "
                      "Each item must come from a page that names this beach. Up to 3 items, each at most 45 words, plain English. "
                      'Reply [{"title": "short headline", "text": "...", "year": "1651 or null", "url": "source url"}]. If nothing is found, reply [].')
            async for ev in chat.stream_message(UserMessage(text=prompt)):
                if isinstance(ev, TextDelta):
                    text += ev.content
                elif isinstance(ev, StreamDone):
                    break
        m = re.search(r"\[[\s\S]*\]", text)
        raw = json.loads(m.group(0)) if m else []
        items = []
        for x in raw if isinstance(raw, list) else []:
            if isinstance(x, dict) and isinstance(x.get("text"), str) and str(x.get("url", "")).startswith("http") and await source_mentions(x["url"], b):
                items.append({"title": str(x.get("title") or "")[:90], "text": x["text"][:320], "year": str(x["year"])[:12] if x.get("year") else None, "url": x["url"][:300]})
        await db.beaches.update_one({"slug": slug}, {"$set": {"stories": {"items": items[:3], "at": time.time()}}})
    except Exception as exc:
        logger.info("beach stories %s failed: %s", slug, exc)
        await db.beaches.update_one({"slug": slug}, {"$set": {"stories": {"items": [], "error": True, "at": time.time() - 29 * 86400}}})
    finally:
        STORY_JOBS.discard(slug)


@api.get("/beach-pages/{slug}/stories")
async def beach_stories(slug: str):
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "stories": 1, "name": 1})
    if not b:
        raise HTTPException(404, "We couldn't find that beach")
    st = b.get("stories")
    if st and st.get("at", 0) > time.time() - 30 * 86400:
        return {"status": "ready", "items": st["items"]}
    if slug not in STORY_JOBS and len(STORY_JOBS) < 4:
        STORY_JOBS.add(slug)
        spawn(find_beach_stories(slug))
    return {"status": "searching", "items": (st or {}).get("items", [])}


WRECK_CACHE: dict = {}


FAMOUS_WRECKS: dict = {}


@api.get("/map-wrecks-famous")
async def map_wrecks_famous():
    if FAMOUS_WRECKS.get("at", 0) > time.time() - 7 * 86400:
        return FAMOUS_WRECKS["data"]
    saved = await db.cache.find_one({"_id": "famous-wrecks"})
    if saved and saved.get("at", 0) > time.time() - 7 * 86400:
        FAMOUS_WRECKS.update(at=saved["at"], data=saved["data"])
        return saved["data"]
    els = None
    async with httpx.AsyncClient(timeout=200, headers={"User-Agent": "tide.cool/1.0 (https://tide.cool)"}) as client:
        for url in BULK_OVERPASS:
            try:
                r = await client.post(url, data={"data": '[out:json][timeout:180];nwr["historic"="wreck"]["name"][~"^(wikipedia|wikidata)$"~"."];out tags center;'})
                r.raise_for_status()
                els = r.json().get("elements")
                if els:
                    break
            except (httpx.HTTPError, ValueError):
                continue
    if not els:
        return (saved or {}).get("data") or {"items": [], "error": "shipwrecks are out of reach right now"}
    rows = []
    for el in els:
        t = el.get("tags", {})
        c = (el.get("lat"), el.get("lon")) if el["type"] == "node" else ((el.get("center") or {}).get("lat"), (el.get("center") or {}).get("lon"))
        if c[0] is not None:
            rows.append({"lat": c[0], "lon": c[1], "name": t.get("name:en") or t["name"],
                         **{k: t[src][:120] for k, src in (("date", "wreck:date_sunk"), ("kind", "wreck:type"), ("depth", "wreck:depth"), ("wiki", "wikipedia")) if t.get(src)}})
    data = {"items": await on_sea(rows)}
    now = time.time()
    await db.cache.update_one({"_id": "famous-wrecks"}, {"$set": {"data": data, "at": now}}, upsert=True)
    FAMOUS_WRECKS.update(at=now, data=data)
    return data


@api.get("/map-wrecks")
async def map_wrecks(s: float = Query(ge=-90, le=90), n: float = Query(ge=-90, le=90), w: float = Query(ge=-180, le=180), e: float = Query(ge=-180, le=180)):
    if n - s > 3 or (e - w) % 360 > 5:
        return {"items": [], "zoom": True}
    key = f"{s:.1f},{n:.1f},{w:.1f},{e:.1f}"
    hit = WRECK_CACHE.get(key)
    if hit and hit[0] > time.time() - 86400:
        return hit[1]
    els = await overpass_json(f'[out:json][timeout:25];nwr["historic"="wreck"]({s},{w},{n},{e});out tags center 300;')
    if els is None:
        return {"items": [], "error": "shipwrecks are out of reach right now"}
    rows = []
    for el in els:
        t = el.get("tags", {})
        c = (el.get("lat"), el.get("lon")) if el["type"] == "node" else ((el.get("center") or {}).get("lat"), (el.get("center") or {}).get("lon"))
        if c[0] is None:
            continue
        rows.append({"lat": c[0], "lon": c[1], "name": t.get("name:en") or t.get("name") or "unnamed wreck",
                     **{k: t[src][:120] for k, src in (("date", "wreck:date_sunk"), ("kind", "wreck:type"), ("depth", "wreck:depth"), ("wiki", "wikipedia"), ("about", "description")) if t.get(src)}})
    rows.sort(key=lambda r: (r["name"] == "unnamed wreck", not r.get("wiki"), not r.get("date")))
    data = {"items": (await on_sea(rows))[:250]}
    WRECK_CACHE[key] = (time.time(), data)
    return data


@api.get("/story-archive")
async def story_archive():
    return {"items": await db.story_of_day.find({"story": {"$ne": None}}, {"_id": 0}).sort("date", -1).limit(400).to_list(400)}


async def dive_centres(lat: float, lon: float, km: int = 50) -> Optional[list]:
    els = await overpass_json(f'[out:json][timeout:25];(nwr["shop"="scuba_diving"](around:{km * 1000},{lat},{lon});nwr["amenity"="dive_centre"](around:{km * 1000},{lat},{lon}););out tags center 60;')
    if els is None:
        return None
    out = []
    for el in els:
        t = el.get("tags", {})
        c = (el.get("lat"), el.get("lon")) if el["type"] == "node" else ((el.get("center") or {}).get("lat"), (el.get("center") or {}).get("lon"))
        if c[0] is None:
            continue
        out.append({"name": t.get("name") or "dive centre", "lat": c[0], "lon": c[1], "website": t.get("website") or t.get("contact:website"), "phone": t.get("phone") or t.get("contact:phone")})
    return out


SURF_SCHOOL_NAME = "(?i)surf.*(school|schule|academy|lessons|lesson|camp|club)|(école|ecole|escuela|escola|scuola) d[ei] surf|surfschool"


@api.get("/beach-pages/{slug}/surf-schools")
async def beach_surf_schools(slug: str):
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "lat": 1, "lon": 1})
    if not b:
        raise HTTPException(404, "We couldn't find that beach")
    key = f"surf-schools:{b['lat']:.2f},{b['lon']:.2f}"
    saved = await db.cache.find_one({"_id": key})
    if saved and saved.get("at", 0) > time.time() - (30 if saved["data"]["items"] else 2) * 86400:
        return saved["data"]
    a = f"(around:15000,{b['lat']},{b['lon']})"
    els = await overpass_json(f'[out:json][timeout:25];(nwr["shop"="surf"]{a};nwr["sport"="surfing"]["name"]{a};nwr["name"~"surf",i]{a};);out tags center 80;')
    if els is None:
        if saved:
            return saved["data"]
        raise HTTPException(503, "The map service is busy, try again in a minute")
    out, seen = [], set()
    for el in els:
        t = el.get("tags", {})
        name = t.get("name")
        lat, lon = (el.get("lat"), el.get("lon")) if el["type"] == "node" else ((el.get("center") or {}).get("lat"), (el.get("center") or {}).get("lon"))
        if re.search(r"(?i)life ?sav|lifeguard|surf life", name):
            continue
        if not name or lat is None or name.lower() in seen or t.get("natural") == "beach" or not (t.get("shop") == "surf" or t.get("sport") == "surfing" or re.search(SURF_SCHOOL_NAME, name)):
            continue
        school = bool(re.search(r"(?i)school|schule|academy|lesson|camp|école|ecole|escuela|escola|scuola", name)) or t.get("amenity") == "school" or t.get("leisure") in ("sports_centre", "sports_school") or "school" in (t.get("description") or "").lower()
        if not school and t.get("shop") != "surf" and t.get("leisure") not in ("sports_centre", "sports_school"):
            continue
        seen.add(name.lower())
        out.append({"name": name, "lat": lat, "lon": lon, "km": round(km_between((b["lat"], b["lon"]), (lat, lon)), 1), "school": school,
                    "website": t.get("website") or t.get("contact:website"), "phone": t.get("phone") or t.get("contact:phone"), "kind": "surf school" if school else "surf shop" if t.get("shop") else "surf club"})
    out.sort(key=lambda x: (not x["school"], x["km"]))
    data = {"items": out[:8], "source": "OpenStreetMap contributors"}
    await db.cache.update_one({"_id": key}, {"$set": {"data": data, "at": time.time()}}, upsert=True)
    return data


WS_SPORTS = "sailing|windsurfing|kitesurfing|canoe|kayak|scuba_diving|diving|free_diving|rowing|water_ski|paddle|surfing|wakeboarding|sup|snorkeling|jetski|canoe_polo"


def ws_kind(t: dict) -> str:
    sp, sh = t.get("sport", ""), t.get("shop", "")
    if t.get("amenity") == "boat_rental" or "rental" in sh:
        return "kayak, paddleboard & boat hire" if re.search(r"(?i)kayak|canoe|paddle|sup", t.get("name", "") + sp) else "boat hire"
    if re.search("diving|scuba|snorkel", sp + sh):
        return "dive centre"
    if "kitesurf" in sp:
        return "kitesurf school or club"
    if "windsurf" in sp:
        return "windsurf school or club"
    if "sailing" in sp or t.get("club") == "sailing":
        return "sailing club"
    if re.search("canoe|kayak|paddle|sup", sp):
        return "kayak & paddleboard"
    if "rowing" in sp:
        return "rowing club"
    if re.search("water_ski|wakeboard|jetski", sp):
        return "waterski & wakeboard"
    if "surf" in sp or sh == "surf":
        return "surf shop or school"
    return "watersports"


async def watersports_places(lat: float, lon: float) -> dict:
    key = f"ws-places2:{lat:.2f},{lon:.2f}"
    saved = await db.cache.find_one({"_id": key})
    if saved and saved.get("at", 0) > time.time() - (30 if saved["data"]["items"] else 2) * 86400:
        return saved["data"]
    a = f"(around:15000,{lat},{lon})"
    els = await overpass_json(f'[out:json][timeout:25];(nwr["amenity"="boat_rental"]["name"]{a};nwr["shop"~"^(surf|scuba_diving|water_sports|boat_rental)$"]["name"]{a};'
                              f'nwr["sport"~"{WS_SPORTS}"]["name"]{a};nwr["club"="sailing"]["name"]{a};);out tags center 150;')
    if els is None:
        return (saved or {}).get("data") or {"items": [], "error": "the map service is busy, try again in a minute"}
    out, seen = [], set()
    for el in els:
        t = el.get("tags", {})
        name = t.get("name")
        la, lo = (el.get("lat"), el.get("lon")) if el["type"] == "node" else ((el.get("center") or {}).get("lat"), (el.get("center") or {}).get("lon"))
        if not name or la is None or name.lower() in seen or t.get("natural") or t.get("historic") or any(k.startswith("seamark") for k in t) \
                or t.get("leisure") in ("swimming_pool", "pitch", "slipway") or re.search(r"(?i)life ?sav|lifeguard|surf life", name) \
                or not any(t.get(k) for k in ("shop", "amenity", "club", "leisure", "building", "office", "website", "contact:website", "phone", "opening_hours")):
            continue
        seen.add(name.lower())
        out.append({"name": name, "kind": ws_kind(t), "lat": la, "lon": lo, "km": round(km_between((lat, lon), (la, lo)), 1),
                    "website": t.get("website") or t.get("contact:website"), "phone": t.get("phone") or t.get("contact:phone")})
    out.sort(key=lambda x: x["km"])
    data = {"items": out[:12], "source": "OpenStreetMap contributors"}
    await db.cache.update_one({"_id": key}, {"$set": {"data": data, "at": time.time()}}, upsert=True)
    return data


@api.get("/beach-pages/{slug}/watersports-places")
async def beach_watersports_places(slug: str):
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "lat": 1, "lon": 1})
    if not b:
        raise HTTPException(404, "We couldn't find that beach")
    return await watersports_places(b["lat"], b["lon"])


@api.get("/watersports-near")
async def watersports_near(lat: float = Query(..., ge=-90, le=90), lon: float = Query(..., ge=-180, le=180)):
    best = None
    for km in (5, 15, 40):
        docs = await db.beaches.find({**near_box(lat, lon, km), "naturist": {"$ne": True}, "duplicate_of": {"$exists": False}},
                                     {"_id": 0, "slug": 1, "name": 1, "area": 1, "lat": 1, "lon": 1, "inland": 1, "unnamed": 1}).limit(300).to_list(300)
        if docs:
            best = min(docs, key=lambda d: (km_between((lat, lon), (d["lat"], d["lon"])) + (3 if d.get("unnamed") else 0)))
            break
    if not best:
        return {"beach": None}
    ratings, places = await asyncio.gather(beach_watersports(best["slug"]), watersports_places(best["lat"], best["lon"]))
    return {"beach": {**best, "km": round(km_between((lat, lon), (best["lat"], best["lon"])), 1)}, "conditions": ratings, "places": places}


def nearest_centre(centres: Optional[list], lat: float, lon: float) -> Optional[dict]:
    best = min(centres or [], key=lambda c: km_between((lat, lon), (c["lat"], c["lon"])), default=None)
    return best and {**best, "km": round(km_between((lat, lon), (best["lat"], best["lon"])), 1)}


@api.get("/beach-pages/{slug}/wrecks")
async def beach_wrecks(slug: str):
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "lat": 1, "lon": 1, "wrecks": 1})
    if not b:
        raise HTTPException(404, "We couldn't find that beach")
    if b.get("wrecks") and b["wrecks"].get("v") == 2 and b["wrecks"].get("at", 0) > time.time() - 30 * 86400:
        return b["wrecks"]
    els = await overpass_json(f'[out:json][timeout:25];nwr["historic"="wreck"]["name"](around:20000,{b["lat"]},{b["lon"]});out tags center 60;')
    if els is None:
        return {"items": [], "error": "shipwrecks are out of reach right now"}
    rows = []
    for el in els:
        t = el.get("tags", {})
        c = (el.get("lat"), el.get("lon")) if el["type"] == "node" else ((el.get("center") or {}).get("lat"), (el.get("center") or {}).get("lon"))
        if c[0] is None:
            continue
        rows.append({"name": t.get("name:en") or t["name"], "lat": c[0], "lon": c[1], "km": round(km_between((b["lat"], b["lon"]), c), 1),
                     **{k: t[src][:160] for k, src in (("date", "wreck:date_sunk"), ("kind", "wreck:type"), ("depth", "wreck:depth"), ("wiki", "wikipedia"), ("about", "description")) if t.get(src)}})
    rows.sort(key=lambda r: (not r.get("wiki"), not r.get("date"), r["km"]))
    rows = rows[:5]
    async with httpx.AsyncClient(timeout=10, headers={"User-Agent": "tide.cool/1.0 (https://tide.cool)"}) as client:
        for r in rows:
            if not r.get("wiki") or ":" not in r["wiki"]:
                continue
            lang, title = r["wiki"].split(":", 1)
            try:
                j = (await client.get(f"https://{lang}.wikipedia.org/api/rest_v1/page/summary/{quote(title.replace(' ', '_'))}")).json()
                if j.get("extract"):
                    r["story"] = re.split(r"(?<=\.)\s", j["extract"], maxsplit=2)[:2]
                    r["story"] = " ".join(r["story"])[:360]
                r["url"] = (j.get("content_urls") or {}).get("desktop", {}).get("page")
            except (httpx.HTTPError, ValueError):
                continue
    rows.sort(key=lambda r: r["km"])
    centres = await dive_centres(b["lat"], b["lon"]) if rows else []
    for r in rows:
        if centres is not None:
            r["dive_centre"] = nearest_centre(centres, r["lat"], r["lon"])
    data = {"items": rows, "at": time.time(), "v": 2 if centres is not None else 1}
    await db.beaches.update_one({"slug": slug}, {"$set": {"wrecks": data}})
    return data


@api.get("/story-of-the-day")
async def story_of_the_day():
    today = datetime.now(timezone.utc).date().isoformat()
    hit = await db.story_of_day.find_one({"date": today}, {"_id": 0})
    if hit:
        return hit
    pool = await db.beaches.find({"stories.items.0": {"$exists": True}, "naturist": {"$ne": True}}, {"_id": 0, "slug": 1, "name": 1, "area": 1, "stories": 1}).to_list(2000)
    recent = {d["slug"] async for d in db.story_of_day.find({}, {"_id": 0, "slug": 1}).sort("date", -1).limit(60)}
    pool = [b for b in pool if b["slug"] not in recent] or pool
    if not pool:
        return {"date": today, "story": None}
    b = random.Random(today).choice(pool)
    doc = {"date": today, "slug": b["slug"], "name": b["name"], "area": b.get("area") or "", "story": random.Random(today).choice(b["stories"]["items"])}
    await db.story_of_day.update_one({"date": today}, {"$setOnInsert": doc}, upsert=True)
    return doc


LAKE_TEMP: dict = {}


@api.get("/lake-temp")
async def lake_temp(lat: float = Query(ge=-90, le=90), lon: float = Query(ge=-180, le=180)):
    key = (round(lat, 1), round(lon, 1), datetime.now(timezone.utc).date().isoformat())
    if key in LAKE_TEMP:
        return LAKE_TEMP[key]
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            r = await client.get("https://api.open-meteo.com/v1/forecast", params={"latitude": key[0], "longitude": key[1], "daily": "temperature_2m_mean", "past_days": 30, "forecast_days": 1, "timezone": "auto"})
            r.raise_for_status()
            temps = [t for t in r.json()["daily"]["temperature_2m_mean"] if t is not None]
    except (httpx.HTTPError, ValueError, KeyError):
        return {"temp": None}
    if not temps:
        return {"temp": None}
    est = temps[0]
    for t in temps[1:]:
        est += (t - est) * 0.12
    est = max(0.0, min(30.0, est + 1.0))
    data = {"temp": round(est, 1), "icy": est < 2}
    if len(LAKE_TEMP) > 5000:
        LAKE_TEMP.clear()
    LAKE_TEMP[key] = data
    return data


LOVED_LAKES = (
    ("Lake Garda, Italy", 45.4985, 10.6075, "Jamaica Beach at Sirmione, smooth limestone slabs sloping into clear alpine water"),
    ("Lake Tahoe, USA", 39.1985, -119.9305, "Sand Harbor, granite boulders and turquoise shallows below the Sierra Nevada"),
    ("Lake Bled, Slovenia", 46.3665, 14.1005, "swimming below the cliff castle, looking out to the island church"),
    ("Lake Annecy, France", 45.9065, 6.1535, "Plage d'Albigny, lawns and a long shore on one of Europe's cleanest lakes"),
    ("Lake Como, Italy", 45.9855, 9.2585, "swimming near the point where the lake's three arms meet, below steep wooded hills"),
    ("Lake Balaton, Hungary", 46.9005, 18.0775, "the warm, shallow Gold Coast at Siófok, central Europe's favourite summer shore"),
    ("Lake Geneva, Switzerland", 46.2115, 6.1535, "Bains des Pâquis, a city bathing pier with views of the Jet d'Eau"),
    ("Wannsee, Berlin, Germany", 52.4365, 13.1785, "Strandbad Wannsee, a kilometre of white sand and wicker beach chairs"),
    ("Lake Ohrid, North Macedonia", 41.0265, 20.8015, "pebble coves on one of the oldest lakes on Earth"),
    ("Lake Michigan, USA", 42.6685, -86.2155, "Oval Beach at Saugatuck, golden dunes on a lake that looks like the sea"),
    ("Lake Malawi, Malawi", -14.0205, 34.8405, "Cape Maclear, warm fresh water full of colourful cichlid fish"),
    ("Lake Wanaka, New Zealand", -44.6975, 169.1375, "Roys Bay, cold clear water ringed by Southern Alps peaks"),
    ("Lake Taupō, New Zealand", -38.6995, 176.0405, "Acacia Bay, swimming in a giant volcanic crater lake"),
)
LOVED_CACHE: dict = {}


@api.get("/loved-lake-beaches")
async def loved_lake_beaches():
    if LOVED_CACHE.get("at", 0) > time.time() - 6 * 3600:
        return LOVED_CACHE["data"]
    items = []
    for lake, lat, lon, what in LOVED_LAKES:
        near = await db.beaches.find({"lat": {"$gte": lat - 0.03, "$lte": lat + 0.03}, "lon": {"$gte": lon - 0.04, "$lte": lon + 0.04}, "naturist": {"$ne": True}},
                                     {"_id": 0, "slug": 1, "name": 1, "area": 1, "lat": 1, "lon": 1, "unnamed": 1}).to_list(60)
        near.sort(key=lambda d: (bool(d.get("unnamed")), km_between((lat, lon), (d["lat"], d["lon"]))))
        if not near:
            continue
        b = near[0]
        cover = await beach_cover(b)
        items.append({"slug": b["slug"], "name": b["name"], "lake": lake, "what": what,
                      "photo": {k: cover[k] for k in ("url", "title", "artist", "license") if cover.get(k)} if cover else None})
    data = {"items": items}
    LOVED_CACHE.update(at=time.time(), data=data)
    return data


@api.get("/wreck-of-the-day")
async def wreck_of_the_day():
    today = datetime.now(timezone.utc).date().isoformat()
    hit = await db.wreck_of_day.find_one({"date": today}, {"_id": 0})
    if hit:
        return hit
    pool = [w for w in (await map_wrecks_famous()).get("items", []) if w.get("wiki")]
    recent = {d["name"] async for d in db.wreck_of_day.find({}, {"_id": 0, "name": 1}).sort("date", -1).limit(90)}
    pool = [w for w in pool if w["name"] not in recent] or pool
    rng = random.Random(today)
    rng.shuffle(pool)
    async with httpx.AsyncClient(timeout=10, headers=OSM_HEADERS) as client:
        for w in pool[:6]:
            story = await wiki_summary(client, w["wiki"])
            if not story:
                continue
            near = await db.beaches.find({"lat": {"$gte": w["lat"] - 0.3, "$lte": w["lat"] + 0.3}, "lon": {"$gte": w["lon"] - 0.45, "$lte": w["lon"] + 0.45},
                                          "naturist": {"$ne": True}, "unnamed": {"$ne": True}}, {"_id": 0, "slug": 1, "name": 1, "lat": 1, "lon": 1}).to_list(300)
            beach = min(near, key=lambda d: km_between((w["lat"], w["lon"]), (d["lat"], d["lon"])), default=None)
            doc = {"date": today, "name": w["name"], "lat": w["lat"], "lon": w["lon"], "sunk": w.get("date"), "depth": w.get("depth"), "story": story,
                   **({"dive_centre": nearest_centre(dc, w["lat"], w["lon"])} if (dc := await dive_centres(w["lat"], w["lon"])) is not None else {}),
                   "beach": {"slug": beach["slug"], "name": beach["name"], "km": round(km_between((w["lat"], w["lon"]), (beach["lat"], beach["lon"])), 1)} if beach else None}
            await db.wreck_of_day.update_one({"date": today}, {"$setOnInsert": doc}, upsert=True)
            return doc
    return {"date": today, "name": None}


BEAUTIFUL = ("anse-source-d-argent-l-union", "whitehaven-beach-queensland", "praia-do-sancho-fernando-de-noronha", "navagio-beach-elaties-municipal-unit",
             "rabbit-beach-lampedusa-e-linosa", "elafonisi-beach-greece", "praia-da-marinha-lagoa", "railay-beach-ao-nang", "matira-beach-anau", "lucky-bay-beach-esperance")


async def beauty_extra() -> list:
    counts = await beauty_counts()
    top = [k for k, _ in sorted(counts.items(), key=lambda kv: -kv[1]) if k not in BEAUTIFUL][:10]
    docs = {d["slug"]: d async for d in db.beaches.find({"slug": {"$in": top}}, {"_id": 0, "slug": 1, "name": 1, "area": 1})}
    return [{"slug": k, "name": docs[k]["name"], "area": docs[k].get("area") or ""} for k in top if k in docs]


async def beauty_counts() -> dict:
    return {d["_id"]: d["n"] async for d in db.beauty_votes.aggregate([{"$group": {"_id": "$slug", "n": {"$sum": 1}}}])}


@api.get("/beautiful-votes")
async def beautiful_votes(device: Optional[str] = Query(default=None, max_length=64)):
    mine = await db.beauty_votes.find_one({"device": device}, {"_id": 0, "slug": 1}) if device else None
    return {"counts": await beauty_counts(), "mine": (mine or {}).get("slug"), "extra": await beauty_extra()}


class BeautyVoteIn(BaseModel):
    slug: str = Field(max_length=120)
    device: str = Field(min_length=8, max_length=64, pattern=r"^[A-Za-z0-9-]+$")


@api.post("/beautiful-votes")
async def vote_beautiful(body: BeautyVoteIn):
    if body.slug not in BEAUTIFUL and not await db.beaches.find_one({"slug": body.slug, "naturist": {"$ne": True}}, {"_id": 1}):
        raise HTTPException(404, "We couldn't find that beach")
    await db.beauty_votes.update_one({"device": body.device}, {"$set": {"device": body.device, "slug": body.slug, "at": now_iso()}}, upsert=True)
    return {"counts": await beauty_counts(), "mine": body.slug, "extra": await beauty_extra()}


BEACH_NEWS: dict = {}


@api.get("/beach-pages/{slug}/news")
async def beach_news(slug: str):
    hit = BEACH_NEWS.get(slug)
    if hit and hit[0] > time.time() - 6 * 3600:
        return hit[1]
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "name": 1, "area": 1})
    if not b:
        raise HTTPException(404, "We couldn't find that beach")
    name = re.sub(r"\(.*?\)", " ", b["name"]).strip()
    words = [w for w in re.findall(r"[\w'’-]{3,}", fold(name)) if w not in STORY_GENERIC]
    town = (b.get("area") or "").split(",")[0].strip()
    q = f'"{name}"' if words else f'"{name}" "{town}"'
    items = []
    try:
        async with httpx.AsyncClient(timeout=12, follow_redirects=True, headers={"User-Agent": "Mozilla/5.0 (compatible; tide.cool/1.0)"}) as client:
            r = await client.get("https://news.google.com/rss/search", params={"q": q, "hl": "en", "gl": "GB", "ceid": "GB:en"})
        root = ET.fromstring(r.text)
        for it in root.iter("item"):
            title, link = it.findtext("title") or "", it.findtext("link") or ""
            source = it.findtext("source") or ""
            head = fold(title)
            if not link.startswith("http") or not (all(w in head for w in words) if words else fold(name) in head):
                continue
            when = it.findtext("pubDate")
            try:
                day = parsedate_to_datetime(when).date().isoformat() if when else None
            except (TypeError, ValueError):
                day = None
            items.append({"title": re.sub(rf"\s+-\s+{re.escape(source)}$", "", title) if source else title, "url": link, "source": source, "date": day})
    except (httpx.HTTPError, ET.ParseError) as exc:
        logger.info("beach news %s: %s", slug, exc)
        return {"items": [], "error": "news is out of reach right now"}
    items.sort(key=lambda x: x["date"] or "", reverse=True)
    data = {"items": items[:6]}
    BEACH_NEWS[slug] = (time.time(), data)
    return data


@api.get("/beach-pages/{slug}/walks")
async def beach_walks(slug: str):
    saved = await db.beach_walks.find_one({"slug": slug}, {"_id": 0})
    if saved and saved.get("at", 0) > time.time() - 30 * 86400:
        return saved
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "lat": 1, "lon": 1})
    if not b:
        raise HTTPException(404, "Beach not found")
    q = (f'[out:json][timeout:25];(relation["route"~"^(hiking|foot|walking)$"](around:1500,{b["lat"]},{b["lon"]});'
         f'way["highway"~"^(path|footway|track|bridleway)$"]["name"](around:700,{b["lat"]},{b["lon"]}););out tags center 80;')
    els = await overpass_json(q)
    if els is None:
        if saved:
            return saved
        raise HTTPException(503, "Walks are out of reach right now")
    routes, paths, seen = [], [], set()
    for e in els:
        t = e.get("tags", {})
        name = t.get("name:en") or t.get("name")
        if not name or name.lower() in seen:
            continue
        seen.add(name.lower())
        if e["type"] == "relation":
            km = re.match(r"[\d.]+", (t.get("distance") or "").replace(",", "."))
            routes.append({"name": name, "kind": WALK_NETWORK.get(t.get("network"), "walking route"), "rank": list(WALK_NETWORK).index(t["network"]) if t.get("network") in WALK_NETWORK else 4,
                           "km": float(km.group(0)) if km else None, "symbol": t.get("osmc:symbol"), "about": t.get("description") or t.get("note"),
                           "url": f"https://hiking.waymarkedtrails.org/#route?id={e['id']}", "website": t.get("website")})
        elif len(paths) < 6:
            c = e.get("center") or {}
            paths.append({"name": name, "kind": t.get("highway"), "lat": c.get("lat"), "lon": c.get("lon"), "url": f"https://www.openstreetmap.org/way/{e['id']}"})
    routes.sort(key=lambda r: (r["rank"], -(r["km"] or 0)))
    doc = {"slug": slug, "routes": routes[:8], "paths": paths, "at": time.time()}
    await db.beach_walks.update_one({"slug": slug}, {"$set": doc}, upsert=True)
    return doc


PLACE_KIND = {"city": 0, "town": 1, "village": 2, "hamlet": 3}


async def wiki_summary(client: httpx.AsyncClient, tag: str) -> Optional[dict]:
    lang, _, title = tag.partition(":") if ":" in tag else ("en", "", tag)
    if WIKIMEDIA_PAUSE["until"] > time.time():
        return None
    try:
        r = await client.get(f"https://{lang}.wikipedia.org/api/rest_v1/page/summary/{title.replace(' ', '_')}")
        if r.status_code == 429:
            WIKIMEDIA_PAUSE["until"] = time.time() + 300
        d = r.json() if r.status_code == 200 else {}
    except (httpx.HTTPError, ValueError):
        return None
    text = d.get("extract") or ""
    return {"summary": (text[:260].rsplit(". ", 1)[0] + ".") if len(text) > 260 else text, "url": (d.get("content_urls") or {}).get("desktop", {}).get("page")} if text else None


@api.get("/beach-pages/{slug}/towns")
async def beach_towns(slug: str):
    saved = await db.beach_towns.find_one({"slug": slug}, {"_id": 0})
    if saved and saved.get("at", 0) > time.time() - 60 * 86400:
        return saved
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "lat": 1, "lon": 1, "area": 1})
    if not b:
        raise HTTPException(404, "Beach not found")
    around = [w for w in (x.strip() for x in (b.get("area") or "").split(",")[-2:]) if len(w) > 3]
    els = await overpass_json(f'[out:json][timeout:25];node["place"~"^(city|town|village|hamlet)$"]["name"](around:12000,{b["lat"]},{b["lon"]});out body 80;')
    if els is None:
        if saved:
            return saved
        raise HTTPException(503, "Nearby towns are out of reach right now")
    rows = []
    for e in els:
        t = e.get("tags", {})
        km = km_between((b["lat"], b["lon"]), (e["lat"], e["lon"]))
        if t["place"] == "hamlet" and km > 3:
            continue
        pop = re.sub(r"[^\d]", "", t.get("population") or "")
        rows.append({"name": t.get("name:en") or t["name"], "kind": t["place"], "km": round(km, 1), "lat": e["lat"], "lon": e["lon"],
                     "population": int(pop) if pop else None, "wiki": t.get("wikipedia"), "website": t.get("website")})
    rows.sort(key=lambda r: r["km"] * (1 + PLACE_KIND[r["kind"]] * 0.35))
    rows = rows[:6]
    async with httpx.AsyncClient(timeout=10, headers={"User-Agent": "tide.cool/1.0 (https://tide.cool; noisyboiler@googlemail.com)"}) as client:
        for r in rows[:4]:
            info = await wiki_summary(client, r["wiki"]) if r["wiki"] else None
            if not info and around:
                guess = await wiki_summary(client, r["name"])
                info = guess if guess and any(w.lower() in guess["summary"].lower() for w in around) else None
            r.update(info or {})
    for r in rows:
        r.pop("wiki", None)
    doc = {"slug": slug, "items": rows, "at": time.time()}
    await db.beach_towns.update_one({"slug": slug}, {"$set": doc}, upsert=True)
    return doc


@api.get("/walk-route/{rid}")
async def walk_route(rid: int, lat: Optional[float] = None, lon: Optional[float] = None):
    near = (lat, lon) if lat is not None and lon is not None else None
    saved = await db.walk_routes.find_one({"id": rid, "near": [round(near[0], 1), round(near[1], 1)] if near else None}, {"_id": 0})
    if saved and saved.get("at", 0) > time.time() - 30 * 86400:
        return saved
    els = await overpass_json(f"[out:json][timeout:40];relation({rid});out tags;way(r);out geom;")
    if els is None:
        if saved:
            return saved
        raise HTTPException(503, "The route map is out of reach right now")
    rel = next((e for e in els if e["type"] == "relation"), None)
    if not rel:
        raise HTTPException(404, "Route not found")
    lines = []
    for e in els:
        g = e.get("geometry") if e["type"] == "way" else None
        if g:
            step = max(1, len(g) // 60)
            lines.append([[round(p["lat"], 5), round(p["lon"], 5)] for p in g[::step]] + [[round(g[-1]["lat"], 5), round(g[-1]["lon"], 5)]])
    if near and sum(len(x) for x in lines) > 12000:
        lines = [x for x in lines if min(km_between(near, (p[0], p[1])) for p in x[::5] + [x[-1]]) <= 30]
    out, pts = [], 0
    for x in lines:
        if pts > 12000:
            break
        out.append(x)
        pts += len(x)
    lines = out
    t = rel.get("tags", {})
    key = [round(near[0], 1), round(near[1], 1)] if near else None
    doc = {"id": rid, "near": key, "name": t.get("name:en") or t.get("name") or "walking route", "lines": lines, "at": time.time()}
    await db.walk_routes.update_one({"id": rid, "near": key}, {"$set": doc}, upsert=True)
    return doc


SIGHT_KIND = {"attraction": "attraction", "museum": "museum", "viewpoint": "viewpoint", "gallery": "gallery", "zoo": "zoo", "aquarium": "aquarium", "theme_park": "theme park",
              "castle": "castle", "ruins": "ruins", "monument": "monument", "lighthouse": "lighthouse", "nature_reserve": "nature reserve"}


@api.get("/beach-pages/{slug}/visit")
async def beach_visit(slug: str):
    saved = await db.beach_visit.find_one({"slug": slug}, {"_id": 0})
    if saved and saved.get("at", 0) > time.time() - 60 * 86400:
        return saved
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "lat": 1, "lon": 1, "area": 1})
    if not b:
        raise HTTPException(404, "Beach not found")
    la, lo = b["lat"], b["lon"]
    q = (f'[out:json][timeout:25];(nwr["tourism"~"^(attraction|museum|viewpoint|gallery|zoo|aquarium|theme_park)$"]["name"](around:10000,{la},{lo});'
         f'nwr["historic"~"^(castle|ruins|monument)$"]["name"]["wikipedia"](around:10000,{la},{lo});nwr["man_made"="lighthouse"]["name"](around:10000,{la},{lo});'
         f'nwr["leisure"="nature_reserve"]["name"]["wikipedia"](around:10000,{la},{lo}););out tags center 120;')
    els = await overpass_json(q)
    if els is None:
        if saved:
            return saved
        raise HTTPException(503, "Things to do are out of reach right now")
    rows, seen = [], set()
    for e in els:
        t = e.get("tags", {})
        name = t.get("name:en") or t.get("name")
        c = (e.get("lat"), e.get("lon")) if e["type"] == "node" else ((e.get("center") or {}).get("lat"), (e.get("center") or {}).get("lon"))
        if not name or c[0] is None or name.lower() in seen or t.get("access") == "private":
            continue
        seen.add(name.lower())
        kind = SIGHT_KIND.get(t.get("tourism")) or SIGHT_KIND.get(t.get("historic")) or ("lighthouse" if t.get("man_made") == "lighthouse" else "nature reserve" if t.get("leisure") else "attraction")
        site = t.get("website") or t.get("contact:website")
        rows.append({"name": name, "kind": kind, "lat": c[0], "lon": c[1], "km": round(km_between((la, lo), c), 1), "wiki": t.get("wikipedia"),
                     "website": site if not site or site.startswith("http") else f"https://{site}", "hours": t.get("opening_hours")})
    rows.sort(key=lambda r: (r["wiki"] is None, r["km"]))
    rows = rows[:8]
    async with httpx.AsyncClient(timeout=10, headers={"User-Agent": "tide.cool/1.0 (https://tide.cool; noisyboiler@googlemail.com)"}) as client:
        for r in rows[:6]:
            r.update((await wiki_summary(client, r["wiki"]) if r["wiki"] else None) or {})
    for r in rows:
        r.pop("wiki", None)
    rows.sort(key=lambda r: r["km"])
    doc = {"slug": slug, "items": rows, "at": time.time()}
    await db.beach_visit.update_one({"slug": slug}, {"$set": doc}, upsert=True)
    return doc


ICE_SWIMS = [
    ("english-bay-beach-vancouver", "Polar Bear Swim every New Year's Day since 1920"),
    ("coney-island-beach", "Coney Island Polar Bear Club swims on winter Sundays"),
    ("scheveningen-beach-the-hague", "New Year's Day dive draws thousands into the North Sea"),
    ("sandycove-beach-dalkey", "beside the Forty Foot, swum all year round for centuries"),
    ("portobello-beach-city-of-edinburgh", "year-round sea swimmers, with Victorian Turkish baths nearby"),
    ("longsands-tynemouth", "busy with year-round sea swimming groups"),
    ("ribersborg-beach-malmoe", "open-air cold bath house with saunas, open all year"),
    ("amager-strandpark-copenhagen-municipality", "winter bathing clubs with seaside saunas"),
    ("hietaniemi-beach-helsinki-3", "winter swimming with saunas in the heart of Helsinki"),
    ("pirita-beach-tallinn", "Estonia's 'walrus' winter swimmers dip here all year"),
    ("ylstrondin-i-nautholsvik-kopavogur", "geothermal hot tubs beside the cold Atlantic"),
]
ICE_CACHE: dict = {}


@api.get("/ice-swims")
async def ice_swims():
    if ICE_CACHE.get("at", 0) > time.time() - 1800:
        return ICE_CACHE["data"]
    notes = dict(ICE_SWIMS)
    docs = {d["slug"]: d async for d in db.beaches.find({"slug": {"$in": list(notes)}}, {"_id": 0, "slug": 1, "name": 1, "area": 1, "lat": 1, "lon": 1})}
    sem, grid = asyncio.Semaphore(3), {g["cell"]: g for g in await sea_grid()}
    async with httpx.AsyncClient(timeout=10) as client:
        async def one(d):
            async with sem:
                return await cached_conditions(client, d["lat"], d["lon"])
        conds = await asyncio.gather(*(one(d) for d in docs.values()), return_exceptions=True)
    rows = []
    for (slug, d), c in zip(docs.items(), conds):
        t = c.get("water_temp") if isinstance(c, dict) else None
        if t is None:
            g = grid.get(f"{float(math.floor(d['lat'] / GRID) * GRID)},{float(math.floor(d['lon'] / GRID) * GRID)}")
            t = g.get("temp") if g else None
        photo = ((await db.beach_photos.find_one({"slug": slug}, {"_id": 0, "photos": 1}) or {}).get("photos") or [None])[0]
        rows.append({**d, "water_temp": round(t, 1) if t is not None else None, "note": notes[slug],
                     "photo": re.sub(r"/\d+px-", "/960px-", photo["url"]) if photo else None})
    rows.sort(key=lambda r: (r["water_temp"] is None, r["water_temp"] if r["water_temp"] is not None else 0))
    data = {"items": rows}
    if sum(r["water_temp"] is not None for r in rows) >= len(rows) // 2:
        ICE_CACHE.update(at=time.time(), data=data)
    return data


GUARD_JOBS: set = set()


async def search_lifeguards(slug: str) -> None:
    from emergentintegrations.llm.chat import LlmChat, StreamDone, TextDelta, UserMessage
    try:
        b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "name": 1, "area": 1, "lat": 1, "lon": 1})
        year = datetime.now(timezone.utc).year
        prompt = (f"Is {b['name']}, {b['area']} (at {b['lat']:.4f},{b['lon']:.4f}) patrolled by lifeguards? Search official sources: RNLI, surf life saving clubs, the council, "
                  f"tourist board or beach operator. Find the lifeguard season dates and daily hours for {year} or {year + 1}, or the most recent published. "
                  'Reply with ONLY JSON: {"patrolled": "yes" | "no" | "unknown", "season": "e.g. 24 May to 28 September" or null, "hours": "e.g. 10:00-18:00" or null, '
                  '"notes": "one short line, e.g. weekends only in May" or null, "provider": "who runs it" or null, "url": "the exact page with these details" or null}. '
                  "Only state dates and hours you read on that page. Notes describe the beach's cover only, never your search.")
        async with EVENT_LOCK:
            chat = LlmChat(api_key=os.environ["EMERGENT_LLM_KEY"], session_id=f"guards-{slug}-{year}",
                           system_message="You look up lifeguard patrol details on the web and answer with strict JSON only.").with_model("anthropic", "claude-sonnet-5-5") \
                .with_tools([{"type": "web_search_20250305", "name": "web_search", "max_uses": 4}])
            text = ""
            async for ev in chat.stream_message(UserMessage(text=prompt)):
                if isinstance(ev, TextDelta):
                    text += ev.content
                elif isinstance(ev, StreamDone):
                    break
        m = re.search(r"\{[\s\S]*\}", text)
        raw = json.loads(m.group(0)) if m else {}
        info = {k: (str(raw[k])[:160] if raw.get(k) else None) for k in ("patrolled", "season", "hours", "notes", "provider", "url")}
        if info["url"]:
            page = ""
            try:
                async with httpx.AsyncClient(timeout=12, follow_redirects=True, headers={"User-Agent": "Mozilla/5.0 (compatible; tide.cool/1.0)"}) as client:
                    r = await client.get(info["url"]) if str(info["url"]).startswith("http") else None
                    page = re.sub(r"<[^>]+>", " ", r.text).lower() if r is not None and r.status_code < 400 else ""
            except httpx.HTTPError:
                page = ""
            if not page:
                info.update(url=None, season=None, hours=None)
            for k in ("season", "hours"):
                toks = re.findall(r"[a-z]{3,}|\d{1,2}", (info.get(k) or "").lower())
                toks = [t[:3] if t.isalpha() else t for t in toks if t not in ("to", "and", "the", "from", "until", "daily")]
                if info.get(k) and not all(t in page for t in toks):
                    info[k] = None
        if not info["url"]:
            info.update(season=None, hours=None)
            if info["patrolled"] == "yes":
                info["patrolled"] = "unknown"
        await db.beach_guards.update_one({"slug": slug}, {"$set": {"slug": slug, **info, "at": time.time(), "error": None}}, upsert=True)
    except Exception as exc:
        logger.info("lifeguard search %s failed: %s", slug, exc)
        await db.beach_guards.update_one({"slug": slug}, {"$set": {"slug": slug, "error": "search failed", "failed_at": time.time()}}, upsert=True)
    finally:
        GUARD_JOBS.discard(slug)


@api.get("/beach-pages/{slug}/lifeguards")
async def beach_lifeguards(slug: str):
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "lat": 1, "lon": 1})
    if not b:
        raise HTTPException(404, "Beach not found")
    posts = await guard_tile(math.floor(b["lat"]), math.floor(b["lon"])) or []
    near = sorted((km_between((b["lat"], b["lon"]), (p[0], p[1])), p[2]) for p in posts if abs(p[0] - b["lat"]) < 0.01 and abs(p[1] - b["lon"]) < 0.015)
    post = {"m": round(near[0][0] * 1000 / 10) * 10, "hours": near[0][1] or None} if near and near[0][0] <= 0.8 else None
    saved = await db.beach_guards.find_one({"slug": slug}, {"_id": 0}) or {}
    fresh = saved.get("at", 0) > time.time() - 60 * 86400
    if not fresh and slug not in GUARD_JOBS and saved.get("failed_at", 0) < time.time() - 3600:
        GUARD_JOBS.add(slug)
        spawn(search_lifeguards(slug))
    info = {k: saved.get(k) for k in ("patrolled", "season", "hours", "notes", "provider", "url")} if fresh else None
    return {"status": "searching" if slug in GUARD_JOBS else "ready" if fresh else "failed", "post": post, "info": info}


MARKET_JOBS: set = set()


async def link_alive(client: httpx.AsyncClient, url: str) -> bool:
    try:
        r = await client.get(url)
    except httpx.HTTPError:
        return False
    return r.status_code not in (404, 410) and r.status_code < 500


async def search_markets(slug: str) -> None:
    from emergentintegrations.llm.chat import LlmChat, StreamDone, TextDelta, UserMessage
    try:
        towns = (await beach_towns(slug))["items"]
        names = [t["name"] for t in towns if t["kind"] in ("city", "town", "village")][:4]
        b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "name": 1, "area": 1})
        now = datetime.now(timezone.utc)
        today, end = now.strftime("%Y-%m-%d"), (now + timedelta(days=7)).strftime("%Y-%m-%d")
        items: list = []
        if names:
            prompt = (f"Find real markets and festivals happening between {today} and {end} in these towns and villages near {b['name']}, {b['area']}: {', '.join(names)}. "
                      "Include weekly or monthly street, farmers', craft, Christmas and food markets, and festivals, fairs and carnivals. Search the towns' council, tourist and market websites and local news. "
                      "For a regular market, give the actual date it falls on this week. Only include dates you found on a web page. "
                      'Reply with ONLY a JSON array: [{"town": str, "name": str, "kind": "market" or "festival", "date": "YYYY-MM-DD", "time": "HH:MM-HH:MM" or null, '
                      '"where": "street or venue" or null, "url": "the exact page you found it on"}]. At most 8, soonest first. If none, reply [].')
            async with EVENT_LOCK:
                chat = LlmChat(api_key=os.environ["EMERGENT_LLM_KEY"], session_id=f"markets-{slug}-{today}",
                               system_message="You find local markets and festivals on the web and answer with strict JSON only.").with_model("anthropic", "claude-sonnet-5-5") \
                    .with_tools([{"type": "web_search_20250305", "name": "web_search", "max_uses": 5}])
                text = ""
                async for ev in chat.stream_message(UserMessage(text=prompt)):
                    if isinstance(ev, TextDelta):
                        text += ev.content
                    elif isinstance(ev, StreamDone):
                        break
            m = re.search(r"\[[\s\S]*\]", text)
            raw = json.loads(m.group(0)) if m else []
            async with httpx.AsyncClient(timeout=10, follow_redirects=True, headers={"User-Agent": "Mozilla/5.0 (compatible; tide.cool/1.0)"}) as client:
                for e in raw if isinstance(raw, list) else []:
                    if not isinstance(e, dict) or not str(e.get("url", "")).startswith("http") or not e.get("name"):
                        continue
                    d = str(e.get("date") or "")
                    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", d) or not today <= d <= end or not await link_alive(client, e["url"]):
                        continue
                    items.append({k: (str(e[k])[:160] if e.get(k) else None) for k in ("town", "name", "kind", "date", "time", "where", "url")})
        logger.info("market search %s: %d found, %d kept", slug, len(raw) if names and isinstance(raw, list) else 0, len(items))
        items.sort(key=lambda e: e["date"])
        await db.beach_markets.update_one({"slug": slug}, {"$set": {"slug": slug, "items": items[:8], "towns": names, "at": time.time(), "error": None}}, upsert=True)
    except Exception as exc:
        logger.info("market search %s failed: %s", slug, exc)
        await db.beach_markets.update_one({"slug": slug}, {"$set": {"slug": slug, "error": "search failed", "failed_at": time.time()}}, upsert=True)
    finally:
        MARKET_JOBS.discard(slug)


@api.get("/beach-pages/{slug}/markets")
async def beach_markets(slug: str):
    saved = await db.beach_markets.find_one({"slug": slug}, {"_id": 0}) or {}
    fresh = saved.get("at", 0) > time.time() - 3 * 86400
    retry_ok = saved.get("failed_at", 0) < time.time() - 3600
    if not fresh and slug not in MARKET_JOBS and retry_ok:
        MARKET_JOBS.add(slug)
        spawn(search_markets(slug))
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    items = [e for e in saved.get("items", []) if e["date"] >= today] if fresh else []
    return {"status": "searching" if slug in MARKET_JOBS else "ready" if fresh else "failed", "items": items, "towns": saved.get("towns", [])}


DAILY_WALK_LOCK = asyncio.Lock()


@api.get("/walk-of-the-day")
async def walk_of_the_day():
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    async with DAILY_WALK_LOCK:
        saved = await db.daily_walks.find_one({"date": today}, {"_id": 0})
        if saved:
            return saved
        recent = [d["slug"] async for d in db.daily_walks.find({}, {"_id": 0, "slug": 1}).sort("date", -1).limit(200)]
        hits: list = []
        for _ in range(3):
            pool = [d async for d in db.beaches.aggregate([{"$match": {"photo_count": {"$gte": 3}, "slug": {"$nin": recent}, "naturist": {"$ne": True}}}, {"$sample": {"size": 8}},
                                                          {"$project": {"_id": 0, "slug": 1, "name": 1, "area": 1, "lat": 1, "lon": 1}}])]
            for b in pool:
                try:
                    w = await beach_walks(b["slug"])
                except HTTPException:
                    continue
                if w["routes"] and not re.fullmatch(r"[\w\s]*\d+", w["routes"][0]["name"]):
                    hits.append((w["routes"][0]["rank"], b, w))
            if len(hits) >= 2:
                break
        for _, b, w in sorted(hits, key=lambda h: h[0])[:1]:
                    photo = ((await db.beach_photos.find_one({"slug": b["slug"]}, {"_id": 0, "photos": 1}) or {}).get("photos") or [None])[0]
                    doc = {"date": today, **b, "route": w["routes"][0], "more": len(w["routes"]) - 1,
                           "photo": re.sub(r"/\d+px-", "/960px-", photo["url"]) if photo else None}
                    await db.daily_walks.update_one({"date": today}, {"$set": doc}, upsert=True)
                    return doc
        return {"date": today, "slug": None}


FOOD_TILE = 0.1


async def food_tile(la: float, lo: float) -> list:
    key = f"{la:.1f},{lo:.1f}"
    saved = await db.food_tiles.find_one({"key": key}, {"_id": 0})
    if saved and saved.get("at", 0) > time.time() - 14 * 86400:
        return saved["items"]
    beaches = await db.beaches.find({"lat": {"$gte": la - 0.01, "$lt": la + FOOD_TILE + 0.01}, "lon": {"$gte": lo - 0.015, "$lt": lo + FOOD_TILE + 0.015}},
                                    {"_id": 0, "slug": 1, "name": 1, "lat": 1, "lon": 1}).to_list(400)
    items: list = []
    if beaches:
        q = f'[out:json][timeout:25];nwr["amenity"~"^({"|".join(FOOD_KINDS)})$"]["name"]({la},{lo},{la + FOOD_TILE},{lo + FOOD_TILE});out tags center 400;'
        els = None
        async with httpx.AsyncClient(timeout=30, headers={"User-Agent": "tide.cool/1.0 (https://tide.cool)"}) as client:
            for url in BULK_OVERPASS:
                try:
                    r = await client.post(url, data={"data": q})
                    r.raise_for_status()
                    d = r.json()
                    if "runtime error" not in (d.get("remark") or ""):
                        els = d.get("elements", [])
                        break
                except (httpx.HTTPError, ValueError):
                    continue
        if els is None:
            return saved["items"] if saved else []
        for e in els:
            t = e.get("tags", {})
            pla, plo = (e.get("lat"), e.get("lon")) if e["type"] == "node" else ((e.get("center") or {}).get("lat"), (e.get("center") or {}).get("lon"))
            if pla is None or t.get("access") == "private":
                continue
            near = min(((km_between((pla, plo), (b["lat"], b["lon"])), b) for b in beaches), key=lambda x: x[0])
            if near[0] > 0.9:
                continue
            site = t.get("website") or t.get("contact:website") or t.get("url")
            items.append({"name": t.get("name:en") or t["name"], "kind": FOOD_KINDS.get(t.get("amenity"), t.get("amenity")), "lat": pla, "lon": plo,
                          "website": site if not site or site.startswith("http") else f"https://{site}", "hours": t.get("opening_hours"),
                          "beach": near[1]["name"], "beach_slug": near[1]["slug"], "km": round(near[0], 2)})
    await db.food_tiles.update_one({"key": key}, {"$set": {"key": key, "items": items, "at": time.time()}}, upsert=True)
    return items


@api.get("/food-map")
async def food_map(s: float = Query(ge=-90, le=90), n: float = Query(ge=-90, le=90), w: float = Query(ge=-180, le=180), e: float = Query(ge=-180, le=180)):
    if (n - s) > 0.35 or (e - w) > 0.6 or n <= s or e <= w:
        return {"items": [], "zoom_in": True}
    tiles_ = [(round(math.floor(s / FOOD_TILE) * FOOD_TILE + i * FOOD_TILE, 1), round(math.floor(w / FOOD_TILE) * FOOD_TILE + j * FOOD_TILE, 1))
              for i in range(int(math.floor(n / FOOD_TILE) - math.floor(s / FOOD_TILE)) + 1) for j in range(int(math.floor(e / FOOD_TILE) - math.floor(w / FOOD_TILE)) + 1)]
    out = []
    for la, lo in tiles_[:24]:
        out += await food_tile(la, lo)
    return {"items": [x for x in out if s <= x["lat"] <= n and w <= x["lon"] <= e][:300]}


@api.get("/travel")
async def travel(from_lat: float = Query(ge=-90, le=90), from_lon: float = Query(ge=-180, le=180), to_lat: float = Query(ge=-90, le=90), to_lon: float = Query(ge=-180, le=180)):
    key = (round(from_lat, 2), round(from_lon, 2), round(to_lat, 3), round(to_lon, 3))
    hit = TRAVEL_CACHE.get(key)
    if hit and hit[0] > time.time() - 3 * 3600:
        return hit[1]
    straight = km_between(key[:2], key[2:])
    modes = [("drive", "routed-car")] + ([("walk", "routed-foot")] if straight <= 25 else [])
    out: dict = {"straight_km": round(straight, 1)}
    async with httpx.AsyncClient(timeout=15, headers=OSM_HEADERS) as client:
        for mode, path in modes:
            if straight > 1500:
                break
            try:
                r = await client.get(f"https://routing.openstreetmap.de/{path}/route/v1/driving/{key[1]},{key[0]};{key[3]},{key[2]}", params={"overview": "false"})
                route = (r.json().get("routes") or [None])[0] if r.status_code == 200 else None
            except (httpx.HTTPError, ValueError):
                route = None
            if route:
                out[mode] = {"min": round(route["duration"] / 60), "km": round(route["distance"] / 1000, 1)}
    if len(TRAVEL_CACHE) > 5000:
        TRAVEL_CACHE.clear()
    TRAVEL_CACHE[key] = (time.time(), out)
    return out


@api.get("/beach-pages/{slug}/leave")
async def beach_leave(slug: str, from_lat: float = Query(ge=-90, le=90), from_lon: float = Query(ge=-180, le=180)):
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "lat": 1, "lon": 1})
    if not b:
        raise HTTPException(404, "Beach not found")
    trip = await travel(from_lat, from_lon, b["lat"], b["lon"])
    walk_ok = trip.get("walk") and trip["walk"]["min"] <= 30
    leg = ("walk", trip["walk"]) if walk_ok else ("drive", trip["drive"]) if trip.get("drive") else (None, None)
    if not leg[1]:
        return {"plans": [], "reason": "no route found"}
    wx = await get_weather(b["lat"], b["lon"])
    off = timedelta(seconds=wx.get("utc_offset_seconds") or 0)
    now = datetime.now(timezone.utc) + off
    need = timedelta(minutes=leg[1]["min"] + 10)
    goals = []
    for day in (0, 1):
        t = await tides(round(b["lat"], 2), round(b["lon"], 2), day)
        if not t.get("date"):
            continue
        for e in t.get("events") or []:
            stamp = datetime.fromisoformat(f"{t['date']}T{e['time']}")
            if e["type"] == "low" and t.get("sunrise") and t["sunrise"] <= e["time"] <= (t.get("sunset") or "23:59") and stamp - need > now.replace(tzinfo=None):
                goals.append(("low tide", stamp, "today" if day == 0 else "tomorrow"))
                break
        if goals:
            break
    swim = (await best_swim_time(b["lat"], b["lon"]))["best"]
    if swim:
        date = now.date() + timedelta(days=0 if swim["day"] == "today" else 1)
        goals.append(("calmest swim", datetime.fromisoformat(f"{date}T{swim['time']}"), swim["day"]))
    plans = []
    for goal, arrive, day in goals:
        leave = arrive - need
        late = leave < now.replace(tzinfo=None)
        if late and now.replace(tzinfo=None) - leave > timedelta(minutes=45):
            continue
        plans.append({"goal": goal, "day": day, "arrive": arrive.strftime("%H:%M"), "leave": leave.strftime("%H:%M"), "late": late,
                      "rating": swim["rating"] if goal == "calmest swim" and swim else None})
    return {"mode": leg[0], "travel_min": leg[1]["min"], "plans": plans, "no_daylight_low": not any(g[0] == "low tide" for g in goals)}


PLACE_NAMES: dict = {}


@api.get("/place-name")
async def place_name(lat: float = Query(ge=-90, le=90), lon: float = Query(ge=-180, le=180)):
    k = (round(lat, 2), round(lon, 2))
    if k not in PLACE_NAMES:
        name = None
        async with httpx.AsyncClient(timeout=8, headers={"User-Agent": "TideBeaches/1.0 (+https://tide.cool)"}) as client:
            try:
                r = await client.get("https://nominatim.openstreetmap.org/reverse", params={"lat": k[0], "lon": k[1], "format": "jsonv2", "zoom": 10, "accept-language": "en"})
                a = r.json().get("address", {}) if r.status_code == 200 else {}
                name = next((a[f] for f in ("city", "town", "village", "municipality", "county", "state") if a.get(f)), None)
            except Exception:
                pass
            if not name:
                try:
                    r = await client.get("https://api.bigdatacloud.net/data/reverse-geocode-client", params={"latitude": k[0], "longitude": k[1], "localityLanguage": "en"})
                    d = r.json() if r.status_code == 200 else {}
                    name = d.get("city") or d.get("locality") or d.get("principalSubdivision") or None
                except Exception:
                    pass
        if not name:
            return {"name": None}
        PLACE_NAMES[k] = name
    return {"name": PLACE_NAMES[k]}


@api.get("/beaches-near")
async def beaches_near(lat: float = Query(ge=-90, le=90), lon: float = Query(ge=-180, le=180)):
    here = (round(lat, 2), round(lon, 2))
    span = min(0.6 / max(math.cos(math.radians(here[0])), 0.2), 3)
    rows = await db.beaches.find({"lat": {"$gt": here[0] - 0.6, "$lt": here[0] + 0.6}, "lon": {"$gt": here[1] - span, "$lt": here[1] + span}, "naturist": {"$ne": True}},
                                 {"_id": 0, "slug": 1, "name": 1, "area": 1, "lat": 1, "lon": 1, "unnamed": 1}).to_list(5000)
    rows = [{**r, "km": round(km_between(here, (r["lat"], r["lon"])), 1)} for r in rows if r.get("slug") and r["name"].strip().lower() not in GENERIC_BEACH]
    rows = sorted([r for r in rows if r["km"] <= 60], key=lambda r: r["km"] + (15 if r.pop("unnamed", False) else 0))[:12]
    galleries = await asyncio.gather(*(beach_gallery(r) for r in rows), return_exceptions=True)
    used, items = set(), []
    for r, g in zip(rows, galleries):
        pick = next((p for p in (g if isinstance(g, list) else []) if p.get("url") and p["url"] not in used), None)
        if pick:
            used.add(pick["url"])
            items.append({**r, "photo": re.sub(r"/\d+px-", "/960px-", pick["url"]), "artist": pick.get("artist"), "license": pick.get("license"), "page": pick.get("page")})
        else:
            items.append({**r, "photo": None})
    return {"items": items[:8]}


@api.get("/events-near")
async def events_near(lat: float = Query(ge=-90, le=90), lon: float = Query(ge=-180, le=180)):
    here = (round(lat, 2), round(lon, 2))
    span = min(0.6 / max(math.cos(math.radians(here[0])), 0.2), 3)
    rows = await db.beaches.find({"lat": {"$gt": here[0] - 0.6, "$lt": here[0] + 0.6}, "lon": {"$gt": here[1] - span, "$lt": here[1] + span}},
                                 {"_id": 0, "slug": 1, "name": 1, "area": 1, "lat": 1, "lon": 1}).to_list(2000)
    rows = [r for r in rows if r.get("slug") and r["name"].strip().lower() not in GENERIC_BEACH]
    best = min(rows, key=lambda r: km_between(here, (r["lat"], r["lon"])), default=None)
    if not best or km_between(here, (best["lat"], best["lon"])) > 60:
        return {"beach": None}
    return {"beach": {**best, "km": round(km_between(here, (best["lat"], best["lon"])), 1)}}


@api.post("/beach-pages/{slug}/events/search")
async def start_event_search(slug: str):
    if not await db.beaches.find_one({"slug": slug}, {"_id": 1}):
        raise HTTPException(404, "Beach not found")
    saved = await db.beach_events.find_one({"slug": slug}, {"_id": 0, "at": 1, "failed_at": 1, "v": 1})
    if saved and saved.get("at") and saved["at"] > time.time() - EVENT_TTL and saved.get("v") == EVENTS_VERSION:
        return {"status": "ready"}
    if saved and saved.get("failed_at") and saved["failed_at"] > time.time() - 60:
        return {"status": "failed"}
    if slug not in EVENT_JOBS:
        if len(EVENT_JOBS) >= 20:
            raise HTTPException(503, "Lots of searches running, try again in a minute")
        EVENT_JOBS.add(slug)
        spawn(search_events(slug))
    return {"status": "searching"}


COUNTRY_MAP_CACHE: dict = {}


@api.get("/country-map")
async def country_map():
    hit = COUNTRY_MAP_CACHE.get("v")
    if hit and hit[0] > time.time() - 1800:
        return hit[1]
    rows = await db.beaches.aggregate([
        {"$match": {"country_slug": {"$nin": ["", None]}}},
        {"$group": {"_id": "$country_slug", "count": {"$sum": 1}, "area": {"$first": "$area"}, "lats": {"$push": "$lat"}, "lons": {"$push": "$lon"}}},
    ], allowDiskUse=True).to_list(400)
    items = []
    for r in rows:
        lats, lons = sorted(r["lats"]), sorted(r["lons"])
        items.append({"slug": r["_id"], "name": r["area"].split(",")[-1].strip(), "count": r["count"], "lat": lats[len(lats) // 2], "lon": lons[len(lons) // 2]})
    items.sort(key=lambda x: -x["count"])
    result = {"items": items, "total": sum(x["count"] for x in items)}
    COUNTRY_MAP_CACHE["v"] = (time.time(), result)
    return result


@api.get("/wave-grid")
async def wave_grid():
    return {"grid": GRID, "waves": {g["cell"]: [round(g["lat"], 3), round(g["lon"], 3), round(g["wave"], 2)] for g in await sea_grid() if g.get("wave") is not None}}


def search_score(r: dict, q: str, bias: Optional[tuple]) -> float:
    ql, name, area = q.strip().lower(), r["name"].lower(), (r.get("area") or "").lower()
    score = 0.0
    if name == ql or name in (f"{ql} beach", f"{ql} beaches", f"{ql} bay"):
        score += 100
    elif name.startswith(ql):
        score += 60
    elif ql in name:
        score += 40
    elif ql in f"{name} {area}":
        score += 25
    score += min(r.get("views") or 0, 500) / 50 + (3 if r.get("photo_count") else 0) - (30 if r.get("unnamed") else 0)
    if bias:
        score += max(0, 20 - km_between(bias, (r["lat"], r["lon"])) / 50)
    return score


PLACES: dict = {}


async def shared_places() -> "Places":
    if "p" not in PLACES:
        p = Places()
        await p.learn()
        PLACES["p"] = p
    return PLACES["p"]


async def wiki_beach_lookup(q: str) -> list[dict]:
    term = q if BEACH_TITLE.search(q) else f"{q} beach"
    try:
        async with httpx.AsyncClient(timeout=10, headers={"User-Agent": "tide.cool/1.0 (https://tide.cool; noisyboiler@googlemail.com)"}) as client:
            r = await client.get(WIKI_API, params={"action": "query", "generator": "search", "gsrsearch": term, "gsrlimit": 8,
                                                   "prop": "coordinates|description", "format": "json"})
            pages = sorted((r.json().get("query", {}).get("pages") or {}).values(), key=lambda pg: pg.get("index", 99))
    except (httpx.HTTPError, ValueError):
        return []
    want = wiki_words(q)
    rows = []
    for pg in pages:
        co = (pg.get("coordinates") or [{}])[0]
        desc = (pg.get("description") or "").lower()
        if co.get("lat") is None or not (want and want <= wiki_words(pg["title"])):
            continue
        if not (BEACH_TITLE.search(pg["title"]) or re.search(r"\bbeach|\bbay\b|\bcove\b|seaside|coast", desc)):
            continue
        name = re.sub(r"\s*\(.*\)$", "", pg["title"]).split(",")[0].strip()
        rows.append({"name": name, "lat": co["lat"], "lon": co["lon"]})
    if not rows:
        return []
    fresh = [x for x in rows[:3] if not await is_known_beach(x)]
    places = await shared_places()
    for x, area in zip(fresh, await places.areas([(x["lat"], x["lon"]) for x in fresh])):
        x["area"] = area
    logger.info("wiki search fill %r: %s", q, [x["name"] for x in fresh])
    return fresh


@api.get("/beaches")
async def search_beaches(q: str = Query(min_length=2, max_length=80), lat: Optional[float] = Query(default=None, ge=-90, le=90), lon: Optional[float] = Query(default=None, ge=-180, le=180)):
    bias = (round(lat, 1), round(lon, 1)) if lat is not None and lon is not None else None
    key = (q.strip().lower(), bias)
    if key in BEACH_SEARCH_CACHE:
        return await with_swim_safety(BEACH_SEARCH_CACHE[key])
    words = [re.escape(w) for w in q.strip().split() if w]
    pool = await db.beaches.find({"$and": [{"$or": [{"name": {"$regex": w, "$options": "i"}}, {"area": {"$regex": w, "$options": "i"}}]} for w in words]},
                                 {"_id": 0, "slug": 1, "name": 1, "area": 1, "lat": 1, "lon": 1, "views": 1, "photo_count": 1, "unnamed": 1}).limit(400).to_list(400)
    known = sorted(pool, key=lambda r: -search_score(r, q, bias))[:6]
    for r in known:
        r.pop("views", None), r.pop("photo_count", None), r.pop("unnamed", None)
    try:
        found = await find_beaches(q.strip(), bias=bias)
    except HTTPException:
        found = [] if known else await wiki_beach_lookup(q.strip())
        if not known and not found:
            raise
    if not known and not found:
        found = await wiki_beach_lookup(q.strip())
    out, seen = [], {(k["name"], k["area"]) for k in known}
    for row in found:
        if (row["name"], row["area"]) not in seen:
            seen.add((row["name"], row["area"]))
            out.append(row)
    out = list({r["slug"]: r for r in reversed(known + await remember_beaches(out[:10 - len(known)]))}.values())[::-1]
    out = [r for r in out if not re.search(NUDE_NAME, r["name"])]
    for r in out:
        r["photos"] = [p["url"] for p in (await beach_gallery(r))[:4]]
        r["photo"] = r["photos"][0] if r["photos"] else None
    if len(BEACH_SEARCH_CACHE) > 2000:
        BEACH_SEARCH_CACHE.clear()
    if all(r["photo"] for r in out):
        BEACH_SEARCH_CACHE[key] = out
    return await with_swim_safety(out)


def swim_safety(c: Optional[dict], lat: Optional[float] = None) -> Optional[dict]:
    t = (c or {}).get("water_temp")
    polar = lat is not None and abs(lat) >= 55
    if t is not None and t <= 0:
        return {"level": "danger", "kind": "ice", "text": f"sea ice likely · freezing water, {t:.0f}°C"}
    if t is not None and t < 5:
        return {"level": "danger", "kind": "ice" if polar else "cold", "text": f"freezing water · {t:.0f}°C, cold shock risk"}
    if (not c or c.get("wave_height") is None) and polar:
        return {"level": "danger", "kind": "ice", "text": "sea ice may cover the water · no wave reading"}
    if not c or c.get("wave_height") is None:
        return {"level": "unknown", "text": "swim conditions unavailable · check local signs"}
    h = c["wave_height"]
    if h >= 1.25:
        return {"level": "danger", "text": f"not safe to swim · {h:.1f} m waves"}
    if t is not None and t < 12:
        return {"level": "warn", "text": f"take care · cold, {t:.0f}°C"}
    if h >= 0.5:
        return {"level": "warn", "text": f"take care · {h:.1f} m waves"}
    return {"level": "ok", "text": f"calm · {h:.1f} m waves"}


async def with_swim_safety(rows: list[dict]) -> list[dict]:
    async with httpx.AsyncClient(timeout=8) as client:
        conds = await asyncio.gather(*(cached_conditions(client, r["lat"], r["lon"]) for r in rows), return_exceptions=True)
    return [{**r, "safety": swim_safety(None if isinstance(c, Exception) else c, r.get("lat"))} for r, c in zip(rows, conds)]


PLACE_CACHE: dict = {}


@api.get("/places")
async def search_places(q: str = Query(min_length=2, max_length=80)):
    key = q.strip().lower()
    if key in PLACE_CACHE:
        return PLACE_CACHE[key]
    try:
        async with httpx.AsyncClient(timeout=8) as client:
            r = await client.get("https://geocoding-api.open-meteo.com/v1/search", params={"name": q.strip(), "count": 8, "language": "en", "format": "json"})
        r.raise_for_status()
        rows = r.json().get("results") or []
    except (httpx.HTTPError, ValueError):
        raise HTTPException(503, "Place search is out of reach right now")
    out = [{"name": p["name"], "area": ", ".join(x for x in dict.fromkeys([p.get("admin1"), p.get("country")]) if x),
            "lat": p["latitude"], "lon": p["longitude"]} for p in rows if "latitude" in p]
    if len(PLACE_CACHE) > 2000:
        PLACE_CACHE.clear()
    PLACE_CACHE[key] = out
    return out


@api.get("/me/scene-of-the-day")
async def scene_of_the_day(day: str = Query(pattern=r"^\d{4}-\d{2}-\d{2}$"), user: dict = Depends(member)):
    n = int(hashlib.sha256(f"{user['user_id']}:{day}".encode()).hexdigest(), 16)
    return {"day": day, **LOCATED[n % len(LOCATED)]}


async def scene_info(url: str) -> Optional[dict]:
    if url in BG_BY_URL:
        return BG_BY_URL[url]
    if url.startswith("/api/files/"):
        p = await db.coastal_photos.find_one({"storage_path": url.removeprefix("/api/files/"), "is_deleted": False}, {"_id": 0})
        if p:
            owner = await db.users.find_one({"user_id": p["owner_id"]}, {"_id": 0, "name": 1, "handle": 1})
            return coastal_out(p, owner)
    return None


class ShareSceneIn(BaseModel):
    url: str = Field(min_length=1, max_length=2000)
    text: str = Field(default="", max_length=MAX_TEXT + 20)


@api.post("/waves/scene")
async def share_scene(body: ShareSceneIn, request: Request, user: dict = Depends(member)):
    text = body.text.strip()
    if len(text) > MAX_TEXT:
        raise HTTPException(400, f"Waves are limited to {MAX_TEXT} characters")
    info = await scene_info(body.url)
    if not info:
        raise HTTPException(400, "Pick one of the coastal photos")
    doc = {"wave_id": f"wave_{uuid.uuid4().hex[:12]}", "author_id": user["user_id"], "text": text,
           "image_path": None, "image_url": info["url"], "parent_id": None, "created_at": now_iso(),
           "scene": {k: info[k] for k in SCENE_KEYS if info.get(k) is not None},
           "shell_count": 0, "ripple_count": 0, "echo_count": 0, "is_deleted": False}
    await db.waves.insert_one(doc.copy())
    return (await serialize_waves([doc], user["user_id"]))[0]


class TideCardIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    area: str = Field(default="", max_length=200)
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)


@api.post("/waves/tide-card")
async def share_tide_card(body: TideCardIn, user: dict = Depends(member)):
    lat, lon = round(body.lat, 3), round(body.lon, 3)
    t = await tides(lat, lon, 0)
    if len(t.get("levels") or []) < 6:
        raise HTTPException(400, "No tide data for this beach")
    try:
        best = (await best_swim_time(lat, lon))["best"]
    except HTTPException:
        best = None
    card = {"name": body.name.strip(), "area": body.area.strip(), "lat": lat, "lon": lon, "date": t["date"], "timezone": t["timezone"],
            "levels": t["levels"], "events": t["events"], "sunrise": t["sunrise"], "sunset": t["sunset"], "best": best}
    doc = {"wave_id": f"wave_{uuid.uuid4().hex[:12]}", "author_id": user["user_id"], "text": f"tides at {card['name']}",
           "image_path": None, "image_url": None, "parent_id": None, "created_at": now_iso(), "tide_card": card,
           "shell_count": 0, "ripple_count": 0, "echo_count": 0, "is_deleted": False}
    await db.waves.insert_one(doc.copy())
    return (await serialize_waves([doc], user["user_id"]))[0]


NEAR_KM = 25


@api.get("/beach-waves")
async def waves_near(lat: float = Query(ge=-90, le=90), lon: float = Query(ge=-180, le=180), user: dict = Depends(member)):
    dlat = NEAR_KM / 111
    dlon = NEAR_KM / (111 * max(0.05, math.cos(math.radians(lat))))
    box = lambda f: {f"{f}.lat": {"$gte": lat - dlat, "$lte": lat + dlat}, f"{f}.lon": {"$gte": lon - dlon, "$lte": lon + dlon}}
    q = {"is_deleted": False, "parent_id": None, "$or": [box("scene"), box("tide_card")]}
    docs = await db.waves.find(q, {"_id": 0}).sort("created_at", -1).limit(30).to_list(30)
    near = [d for d in docs if km_between((lat, lon), ((d.get("scene") or d.get("tide_card"))["lat"], (d.get("scene") or d.get("tide_card"))["lon"])) <= NEAR_KM][:3]
    return {"items": await serialize_waves(near, user["user_id"])}


REGIONS = {"dorset", "jersey", "cornwall", "elsewhere"}


class CoastalPhotoIn(BaseModel):
    storage_path: str
    region: str
    place: str = Field(min_length=2, max_length=80)
    lat: Optional[float] = Field(default=None, ge=-90, le=90)
    lon: Optional[float] = Field(default=None, ge=-180, le=180)


def coastal_out(p: dict, owner: Optional[dict]) -> dict:
    item = {"url": file_url(p["storage_path"]), "title": p["place"], "region": p["region"], "license": "Shared on Tide", "page": "",
            "artist": f"{owner.get('name')} (@{owner.get('handle')})" if owner else "A Tide sailor", "uploaded": True, "photo_id": p["photo_id"]}
    if p.get("lat") is not None:
        item.update(lat=p["lat"], lon=p["lon"])
    return item


@api.get("/coastal-photos")
async def coastal_photos(region: Optional[str] = None, user: dict = Depends(member)):
    q: dict = {"is_deleted": False}
    if region:
        q["region"] = region
    ups = await db.coastal_photos.find(q, {"_id": 0}).sort("created_at", -1).limit(300).to_list(300)
    owners = {u["user_id"]: u async for u in db.users.find({"user_id": {"$in": list({p["owner_id"] for p in ups})}}, {"_id": 0, "user_id": 1, "name": 1, "handle": 1})}
    curated = [b for b in BACKGROUNDS if not region or b.get("region") == region]
    return [coastal_out(p, owners.get(p["owner_id"])) for p in ups] + curated


@api.post("/coastal-photos")
async def add_coastal_photo(body: CoastalPhotoIn, user: dict = Depends(member)):
    if body.region not in REGIONS:
        raise HTTPException(400, "Tag the photo with Dorset, Jersey, Cornwall or Elsewhere")
    if (body.lat is None) != (body.lon is None):
        raise HTTPException(400, "Location needs both latitude and longitude")
    await owned_file(body.storage_path, user["user_id"])
    doc = {"photo_id": f"cph_{uuid.uuid4().hex[:12]}", "owner_id": user["user_id"], "storage_path": body.storage_path,
           "region": body.region, "place": body.place.strip(), "lat": body.lat, "lon": body.lon, "is_deleted": False, "created_at": now_iso()}
    try:
        await db.coastal_photos.insert_one(doc.copy())
    except DuplicateKeyError:
        raise HTTPException(409, "That photo is already shared")
    return coastal_out(doc, user)


COVER_POOL = [b for b in BACKGROUNDS if "lat" in b and len(b.get("description", "")) >= 40] or BACKGROUNDS


@api.get("/cover-of-the-week")
async def cover_of_the_week(user: dict = Depends(member)):
    year, week, _ = datetime.now(timezone.utc).isocalendar()
    return {**COVER_POOL[(year * 53 + week) % len(COVER_POOL)], "week": f"{year}-W{week:02d}"}


# ---------- sample content ----------
SAMPLE_USERS = [
    ("demo_marina", "Captain Marina", "captain_marina", "Sample account · Skipper of the Albatross. Sunrise watches and salt in the hair.",
     "https://images.unsplash.com/photo-1741802856120-3b915476f1ab?w=400&q=80"),
    ("demo_oceanlab", "OceanLab", "oceanlab", "Sample account · Marine science, plankton facts and reef reports.",
     "https://images.pexels.com/photos/17348075/pexels-photo-17348075.jpeg?auto=compress&w=400"),
    ("demo_harbor", "Harbor Watch", "harborwatch", "Sample account · Tides, swells and weather from the breakwater.",
     "https://images.unsplash.com/photo-1652583912749-e2d1342e0bd0?w=400&q=80"),
    ("demo_reef", "Reef Rider", "reefrider", "Sample account · Surfer, diver, shell collector.",
     "https://images.pexels.com/photos/27798819/pexels-photo-27798819.jpeg?auto=compress&w=400"),
]
SAMPLE_WAVES = [
    ("demo_harbor", "Morning tide report: high water 06:42, gentle 1m swell from the west. Perfect for paddling out. #tidereport", None),
    ("demo_oceanlab", "Fun fact: over half the oxygen you breathe today was made by ocean plankton. Thank a phytoplankton. #marinelife", None),
    ("demo_reef", "Found this beauty on the morning walk. Left it where it was, of course. #shells", "https://images.unsplash.com/photo-1694344512509-ef6f2054aec0?w=1200&q=80"),
    ("demo_marina", "Fifteen knots, full sails, and dolphins off the bow for an hour. Some days the sea just says yes. #sailing", "https://images.unsplash.com/photo-1507166763745-bfe008fbb831?w=1200&q=80"),
    ("demo_oceanlab", "Reef survey done: coral cover up 4% since last spring. Small wins, big ocean. #reefs", None),
    ("demo_harbor", "Storm front rolling in this evening. Secure your moorings, friends. #tidereport", None),
]


async def seed_samples() -> None:
    if await db.users.find_one({"user_id": "demo_marina"}, {"_id": 0, "user_id": 1}):
        return
    base = datetime.now(timezone.utc) - timedelta(hours=len(SAMPLE_WAVES) * 3)
    for uid, name, handle, bio, pic in SAMPLE_USERS:
        await db.users.update_one({"user_id": uid}, {"$setOnInsert": {
            "user_id": uid, "name": name, "handle": handle, "bio": bio, "picture": pic,
            "banner_url": "https://images.unsplash.com/photo-1518837695005-2083093ee35b?w=1500&q=80",
            "is_sample": True, "created_at": base.isoformat()}}, upsert=True)
    for i, (uid, text, img) in enumerate(SAMPLE_WAVES):
        wid = f"wave_sample{i}"
        await db.waves.update_one({"wave_id": wid}, {"$setOnInsert": {
            "wave_id": wid, "author_id": uid, "text": text, "image_path": None, "image_url": img, "parent_id": None,
            "created_at": (base + timedelta(hours=i * 3)).isoformat(), "shell_count": 0, "ripple_count": 0,
            "echo_count": 0, "is_deleted": False, "is_sample": True}}, upsert=True)


from instagram import build_router as instagram_router  # noqa: E402


@api.get("/big-swells")
async def big_swells(min_wave: float = Query(default=4, ge=1, le=10), limit: int = Query(default=12, ge=1, le=300)):
    def view(d: dict) -> dict:
        return {"items": [r for r in d.get("all") or d["items"] if r["wave"] >= min_wave][:limit], "checked": d["checked"], "threshold": min_wave}
    saved = await db.cache.find_one({"_id": "big-swells-v2"})
    if saved and saved.get("at", 0) > time.time() - 6 * 3600:
        return view(saved["data"])
    pool, cells = [], set()
    async for b in db.beaches.find({"photo_count": {"$gt": 0}, "naturist": {"$ne": True}, "inland": {"$ne": True}, "unnamed": {"$ne": True}},
                                   {"_id": 0, "slug": 1, "name": 1, "area": 1, "lat": 1, "lon": 1}).sort("views", -1).limit(40000):
        cell = (round(b["lat"]), round(b["lon"]))
        if cell not in cells:
            cells.add(cell)
            pool.append(b)
        if len(pool) >= 600:
            break
    rows = []
    async with httpx.AsyncClient(timeout=30) as client:
        for i in range(0, len(pool), 100):
            chunk = pool[i:i + 100]
            try:
                r = await client.get("https://marine-api.open-meteo.com/v1/marine", params={
                    "latitude": ",".join(f"{b['lat']:.3f}" for b in chunk), "longitude": ",".join(f"{b['lon']:.3f}" for b in chunk),
                    "daily": "wave_height_max,wave_period_max", "forecast_days": 7, "timezone": "auto"})
                r.raise_for_status()
                res = r.json()
            except (httpx.HTTPError, ValueError):
                continue
            for b, f in zip(chunk, res if isinstance(res, list) else [res]):
                d = f.get("daily") or {}
                hs = [(h, t, per) for h, t, per in zip(d.get("wave_height_max") or [], d.get("time") or [], d.get("wave_period_max") or [None] * 7) if h is not None]
                if hs:
                    h, t, per = max(hs)
                    rows.append({**b, "wave": round(h, 1), "date": t, "period": round(per) if per else None})
    rows.sort(key=lambda r: -r["wave"])
    data = {"items": [], "all": rows, "checked": len(rows)}
    if rows:
        await db.cache.update_one({"_id": "big-swells-v2"}, {"$set": {"data": data, "at": time.time()}}, upsert=True)
    elif saved:
        return view(saved["data"])
    return view(data)



# ---------- visitor beach photos (AI check, then owner approval) ----------
OWNER_EMAIL = "noisyboiler@googlemail.com"
VISIT_AI_LOCK = asyncio.Lock()
VISITOR_CHECK = ("You review photos visitors upload to a public beach website. Look at the photo and reply with only JSON: "
                 '{"beach": true/false (a real outdoor photo of a beach, sea, lake shore or coastline), "nudity": true/false (any nudity or underwear-like exposure), '
                 '"children": true/false (any child is visible), "faces": true/false (a person\'s face is close-up and clearly identifiable), '
                 '"unsafe": true/false (violence, hate, text ads, logos, screenshots, memes), "reason": "one short sentence"}')


class VisitorDecision(BaseModel):
    token: str = Field(min_length=10, max_length=100)
    approve: bool


def visitor_ip(request: Request) -> str:
    raw = (request.headers.get("x-forwarded-for") or "").split(",")[0].strip() or (request.client.host if request.client else "")
    return hashlib.sha256(f"tide-{raw}".encode()).hexdigest()[:24]


def visitor_out(p: dict) -> dict:
    return {"url": f"/api/visitor-photos/{p['id']}/image", "title": p.get("caption") or f"{p['beach']} by {p['credit']}", "artist": p["credit"],
            "license": "shared on Tide by the photographer", "page": "", "uploaded": True, "visitor": True}


async def visitor_ai_check(pid: str, data: bytes) -> None:
    p = await db.visitor_photos.find_one({"id": pid}, {"_id": 0})
    verdict: dict = {}
    try:
        from emergentintegrations.llm.chat import ImageContent as _Img, LlmChat as _Chat, UserMessage as _Msg
        img = Image.open(io.BytesIO(data))
        img.thumbnail((1024, 1024))
        buf = io.BytesIO()
        img.convert("RGB").save(buf, "JPEG", quality=80)
        async with VISIT_AI_LOCK:
            chat = _Chat(api_key=os.environ["EMERGENT_LLM_KEY"], session_id=f"visitor-{pid}", system_message=VISITOR_CHECK).with_model("anthropic", "claude-sonnet-5-5")
            reply = await chat.send_message(_Msg(text=f"Photo uploaded for {p['beach']} ({p['area']}).", file_contents=[_Img(image_base64=base64.b64encode(buf.getvalue()).decode())]))
        verdict = json.loads(re.search(r"\{.*\}", str(reply), re.S).group(0))
    except Exception as exc:
        logger.info("visitor photo check %s: %s", pid, exc)
        verdict = {"error": True, "reason": "the AI check could not run, so please look carefully"}
    bad = [k for k in ("nudity", "children", "faces", "unsafe") if verdict.get(k)] + ([] if verdict.get("beach", True) else ["not a beach"])
    status = "rejected_ai" if bad else "pending"
    await db.visitor_photos.update_one({"id": pid}, {"$set": {"ai": verdict, "ai_flags": bad, "status": status}})
    if status != "pending":
        return
    base = p.get("origin") or SITE
    link = f"{base}/review-photo/{pid}?token={p['token']}"
    html_ = (f'<table role="presentation" width="100%"><tr><td style="padding:24px;font-family:Arial,sans-serif;color:#0B1724">'
             f'<p style="font-size:16px"><strong>{html.escape(p["credit"])}</strong> shared a photo of <strong>{html.escape(p["beach"])}</strong>.</p>'
             f'<p>The AI check passed it: {html.escape(str(verdict.get("reason") or ""))}</p>'
             f'<p><a href="{html.escape(link)}" style="display:inline-block;background:#38BDF8;color:#070F18;padding:12px 18px;border-radius:999px;text-decoration:none;font-weight:bold">Look at the photo and approve or reject it</a></p>'
             f'<p style="font-size:12px;color:#888">Sent by Tide because a visitor uploaded a beach photo. Nothing shows on the beach page until you approve it.</p></td></tr></table>')
    try:
        await send_email(to=[OWNER_EMAIL], subject=f"New photo of {p['beach']} waiting for you", html=html_, idempotency_key=f"visitor-photo-{pid}")
        await db.visitor_photos.update_one({"id": pid}, {"$set": {"emailed": now_iso()}})
    except Exception as exc:
        logger.info("visitor photo email %s: %s", pid, exc)
        await db.visitor_photos.update_one({"id": pid}, {"$set": {"email_error": str(exc)[:200]}})


@api.post("/beach-pages/{slug}/visitor-photos")
async def add_visitor_photo(slug: str, request: Request, file: UploadFile = File(...), credit: str = Form(min_length=2, max_length=40),
                            caption: str = Form(default="", max_length=120), consent: bool = Form(...)):
    if not consent:
        raise HTTPException(400, "Please confirm you took this photo")
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "slug": 1, "name": 1, "area": 1})
    if not b:
        raise HTTPException(404, "We couldn't find that beach")
    who = visitor_ip(request)
    if await db.visitor_photos.count_documents({"who": who, "created_at": {"$gt": (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()}}) >= 5:
        raise HTTPException(429, "You've shared 5 photos today, thank you! Try again tomorrow")
    data = await file.read()
    if len(data) > MAX_UPLOAD:
        raise HTTPException(413, "Photo is too large (max 8 MB)")
    ext = (file.filename or "").rsplit(".", 1)[-1].lower() if "." in (file.filename or "") else ""
    if ext not in ("jpg", "jpeg", "png", "webp"):
        raise HTTPException(400, "Only JPG, PNG or WebP photos")
    try:
        Image.open(io.BytesIO(data)).verify()
    except Exception:
        raise HTTPException(400, "That file isn't a photo we can read")
    pid = uuid.uuid4().hex
    path = f"{APP_NAME}/visitor/{slug}/{pid}.{ext}"
    try:
        await run_in_threadpool(put_object, path, data, MIME_TYPES[ext])
    except requests.HTTPError as exc:
        code = exc.response.status_code if exc.response is not None else 0
        raise HTTPException(402 if code == 402 else 502, "Could not store the photo, please try again")
    except RuntimeError:
        raise HTTPException(503, "Photo storage is not ready yet")
    clean = lambda t: re.sub(r"[<>\x00-\x1f]", "", t).strip()
    doc = {"id": pid, "slug": slug, "beach": b["name"], "area": b.get("area", ""), "storage_path": path, "content_type": MIME_TYPES[ext],
           "credit": clean(credit), "caption": clean(caption), "status": "checking", "token": secrets.token_urlsafe(24), "who": who,
           "origin": app_origin(request), "created_at": now_iso()}
    await db.visitor_photos.insert_one(doc.copy())
    spawn(visitor_ai_check(pid, data))
    return {"id": pid, "status": "checking"}


@api.get("/visitor-photos/{pid}/image")
async def visitor_photo_image(pid: str, token: str = ""):
    p = await db.visitor_photos.find_one({"id": pid}, {"_id": 0})
    if not p or (p["status"] != "approved" and not hmac.compare_digest(token, p["token"])):
        raise HTTPException(404, "Photo not found")
    try:
        data, ctype = await run_in_threadpool(get_object, p["storage_path"])
    except requests.HTTPError:
        raise HTTPException(502, "Could not load the photo")
    return Response(content=data, media_type=p.get("content_type") or ctype,
                    headers={"Cache-Control": "public, max-age=86400" if p["status"] == "approved" else "private, no-store"})


@api.get("/visitor-photos/{pid}")
async def visitor_photo_review(pid: str, token: str = Query(min_length=10, max_length=100)):
    p = await db.visitor_photos.find_one({"id": pid}, {"_id": 0})
    if not p or not hmac.compare_digest(token, p["token"]):
        raise HTTPException(404, "Photo not found")
    return {k: p.get(k) for k in ("id", "slug", "beach", "area", "credit", "caption", "status", "ai", "ai_flags", "created_at")}


@api.post("/visitor-photos/{pid}/decision")
async def visitor_photo_decide(pid: str, body: VisitorDecision):
    p = await db.visitor_photos.find_one({"id": pid}, {"_id": 0})
    if not p or not hmac.compare_digest(body.token, p["token"]):
        raise HTTPException(404, "Photo not found")
    status = "approved" if body.approve else "rejected"
    await db.visitor_photos.update_one({"id": pid}, {"$set": {"status": status, "decided_at": now_iso()}})
    return {"status": status}


SEWAGE_KINDS = ("sewage smell", "sewage or waste in the water", "discoloured water", "foam or scum", "litter or sanitary waste", "overflow pipe running")


class SewageReportIn(BaseModel):
    kind: str = Field(max_length=40)
    note: str = Field(default="", max_length=280)
    name: str = Field(default="", max_length=40)


def sewage_out(r: dict) -> dict:
    return {**{k: r.get(k) for k in ("id", "slug", "beach", "area", "kind", "note", "name", "created_at")},
            "photo": f"/api/sewage-reports/{r['id']}/photo" if r.get("photo_status") == "approved" else None,
            "photo_status": r.get("photo_status")}


@api.post("/beach-pages/{slug}/sewage-reports")
async def add_sewage_report(slug: str, body: SewageReportIn, request: Request):
    if body.kind not in SEWAGE_KINDS:
        raise HTTPException(400, "Please pick what you saw")
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "name": 1, "area": 1, "lat": 1, "lon": 1})
    if not b:
        raise HTTPException(404, "We couldn't find that beach")
    who = visitor_ip(request)
    if await db.sewage_reports.count_documents({"who": who, "created_at": {"$gt": (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()}}) >= 5:
        raise HTTPException(429, "You've sent 5 reports today, thank you! Try again tomorrow")
    clean = lambda t: re.sub(r"<[^>]*>|[\x00-\x1f]", "", t).strip()
    doc = {"id": uuid.uuid4().hex, "slug": slug, "beach": b["name"], "area": b.get("area", ""), "lat": b["lat"], "lon": b["lon"], "kind": body.kind,
           "note": clean(body.note), "name": clean(body.name) or "a visitor", "who": who, "flags": [], "hidden": False, "created_at": now_iso()}
    await db.sewage_reports.insert_one(doc.copy())
    return sewage_out(doc)


@api.get("/beach-pages/{slug}/sewage-reports")
async def beach_sewage_reports(slug: str):
    since = (datetime.now(timezone.utc) - timedelta(days=30)).isoformat()
    return {"kinds": SEWAGE_KINDS, "items": [sewage_out(r) async for r in db.sewage_reports.find({"slug": {"$in": await page_slugs(slug)}, "hidden": False, "created_at": {"$gt": since}}, {"_id": 0}).sort("created_at", -1).limit(20)]}


@api.get("/sewage-reports/recent")
async def recent_sewage_reports():
    return {"kinds": SEWAGE_KINDS, "items": [sewage_out(r) async for r in db.sewage_reports.find({"hidden": False}, {"_id": 0}).sort("created_at", -1).limit(10)]}


@api.post("/sewage-reports/{rid}/flag")
async def flag_sewage_report(rid: str, request: Request):
    who = visitor_ip(request)
    r = await db.sewage_reports.find_one_and_update({"id": rid}, {"$addToSet": {"flags": who}}, return_document=True)
    if not r:
        raise HTTPException(404, "Report not found")
    if len(r["flags"]) >= 3 and not r["hidden"]:
        await db.sewage_reports.update_one({"id": rid}, {"$set": {"hidden": True}})
    return {"ok": True}


@api.get("/sewage-reports/map")
async def sewage_reports_map():
    since = (datetime.now(timezone.utc) - timedelta(days=7)).isoformat()
    return {"items": [{**sewage_out(r), "lat": r["lat"], "lon": r["lon"]} async for r in db.sewage_reports.find({"hidden": False, "created_at": {"$gt": since}}, {"_id": 0}).sort("created_at", -1).limit(500)]}


def sport_rate(wind: float, gusts: float, wave: Optional[float], period: Optional[float]) -> dict:
    gusty = (gusts or 0) - (wind or 0) > 20
    out = {}
    if wave is not None:
        p = period or 0
        out["surfing"] = (1 if wave < 0.4 else 2 if wave < 0.7 else (4 if p >= 10 else 3) if wave < 1 else 5 if wave <= 2.5 and p >= 9
                          else 4 if wave <= 3 and p >= 7 else 3 if wave <= 3.5 else 2)
        if wind > 30 and out["surfing"] > 2:
            out["surfing"] -= 1
    out["kitesurfing"] = max(1, (5 if 20 <= wind <= 38 else 3 if 15 <= wind < 20 or 38 < wind <= 48 else 1) - (1 if gusty else 0))
    out["windsurfing"] = max(1, (5 if 22 <= wind <= 45 else 3 if 16 <= wind < 22 or 45 < wind <= 55 else 1) - (1 if gusty else 0))
    calm = wave is None or wave < 0.4
    out["paddleboarding"] = 5 if wind < 10 and calm else 4 if wind < 15 and (wave is None or wave < 0.6) else 2 if wind < 22 and (wave is None or wave < 0.9) else 1
    out["kayaking"] = 5 if wind < 15 and calm else 4 if wind < 20 and (wave is None or wave < 0.8) else 2 if wind < 28 and (wave is None or wave < 1.2) else 1
    out["sailing"] = max(1, (5 if 12 <= wind <= 30 else 3 if 8 <= wind < 12 or 30 < wind <= 40 else 1) - (1 if gusty else 0) - (1 if wave is not None and wave > 2 else 0))
    if wave is not None:
        out["snorkelling"] = 5 if wave < 0.3 and wind < 15 else 4 if wave < 0.5 and wind < 20 else 2 if wave < 0.8 else 1
    return out


@api.get("/beach-pages/{slug}/watersports")
async def beach_watersports(slug: str):
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "lat": 1, "lon": 1, "inland": 1})
    if not b:
        raise HTTPException(404, "We couldn't find that beach")
    w = await get_weather(b["lat"], b["lon"])
    cur = w.get("current") or {}
    c = None
    if not b.get("inland"):
        async with httpx.AsyncClient(timeout=15) as client:
            c = await cached_conditions(client, b["lat"], b["lon"])
    wave, period, temp = (c or {}).get("wave_height"), (c or {}).get("wave_period"), (c or {}).get("water_temp")
    if b.get("inland") and temp is None:
        try:
            temp = (await lake_temp(lat=b["lat"], lon=b["lon"])).get("temp")
        except HTTPException:
            temp = None
    wind, gusts = cur.get("wind") or 0, cur.get("gusts") or 0
    suit = None if temp is None else "no wetsuit needed" if temp >= 22 else "shorty or 3/2 wetsuit" if temp >= 17 else "full 4/3 wetsuit" if temp >= 12 else "5/4 wetsuit, boots and gloves"
    return {"ratings": sport_rate(wind, gusts, wave, period), "wind": wind, "gusts": gusts, "wind_dir": cur.get("wind_dir"), "wave": wave, "period": period,
            "water_temp": temp, "wetsuit": suit, "saved_at": w.get("saved_at")}


def surf_safety(wave: Optional[float], period: Optional[float], wind: float, gusts: float, storm: bool, wq: Optional[dict]) -> Optional[dict]:
    if wave is None:
        return None
    bad, care = [], []
    level = (wq or {}).get("level")
    if storm:
        bad.append("thunderstorms are forecast today")
    if wave > 3:
        bad.append(f"waves around {wave:.1f} m are too big for average surfers")
    elif wave > 2.5:
        care.append(f"waves around {wave:.1f} m are at the top end for average surfers")
    if wind > 45 or gusts > 65:
        bad.append(f"wind {round(wind)} km/h with gusts to {round(gusts)} km/h is too strong")
    elif wind > 30 or gusts > 50:
        care.append(f"wind is strong at {round(wind)} km/h, gusting {round(gusts)} km/h")
    if (wq or {}).get("spilling"):
        bad.append("sewage is spilling into the sea nearby right now")
    elif level == "danger":
        bad.append("water quality here is poor")
    elif level == "caution":
        care.append("sewage spilled nearby recently or heavy rain may have washed pollution into the sea")
    stats = f"waves {wave:.1f} m" + (f" every {round(period)} s" if period else "") + f", wind {round(wind)} km/h"
    out = surf_level(bad, care, wave, stats)
    out["beginner"] = beginner_surf(bad, care, wave, wind, gusts)
    return out


def beginner_surf(bad: list, care: list, wave: float, wind: float, gusts: float) -> dict:
    if bad:
        return {"ok": False, "label": "not safe for beginners", "why": "conditions are unsafe for everyone today"}
    if wave < 0.3:
        return {"ok": False, "label": "too flat for beginners", "why": "almost no waves to learn on"}
    if round(wave, 1) > 1.2:
        return {"ok": False, "label": "too big for beginners", "why": f"waves around {wave:.1f} m. beginners are best in waves under about 1.2 m"}
    if wind > 20 or gusts > 35:
        return {"ok": False, "label": "too windy for beginners", "why": f"wind {round(wind)} km/h makes the waves messy. beginners do best under 20 km/h"}
    if care:
        return {"ok": False, "label": "not ideal for beginners", "why": care[0]}
    return {"ok": True, "label": "good for beginners", "why": "small, clean waves. take a lesson or stay in the white water between the flags"}


def surf_level(bad: list, care: list, wave: float, stats: str) -> dict:
    if bad:
        return {"level": "unsafe", "label": "not safe to surf", "reasons": bad, "stats": stats,
                "advice": "stay out of the water today and check again tomorrow"}
    if wave < 0.4:
        return {"level": "flat", "label": "too flat to surf", "reasons": care, "stats": stats,
                "advice": "safe but almost no waves, try paddleboarding or a swim instead"}
    if care:
        return {"level": "caution", "label": "surf with caution", "reasons": care, "stats": stats,
                "advice": "only paddle out if you're confident here, stay near lifeguards and shower after surfing"}
    return {"level": "safe", "label": "safe to surf", "reasons": [], "stats": stats,
            "advice": "good for average surfers. surf with a friend, watch for rips and follow the lifeguard flags"}


async def beach_warnings_for(b: dict) -> dict:
    try:
        w = await get_weather(b["lat"], b["lon"])
    except HTTPException:
        w = {}
    cur = w.get("current") or {}
    warnings = [dict(x) for x in (w.get("warnings") or [])]
    wq = await water_near(b["lat"], b["lon"])
    if wq.get("spilling"):
        n = len(wq["spilling"])
        warnings.insert(0, {"level": "danger", "kind": "sewage", "text": f"sewage is spilling from {n} storm overflow{'s' if n > 1 else ''} within {wq['km']} km right now. avoid swimming and surfing"})
    elif wq.get("level") == "danger" and wq.get("bathing"):
        warnings.insert(0, {"level": "danger", "kind": "water", "text": (wq["bathing"].get("advice") or f"bathing water here is rated {wq['bathing'].get('cls', 'poor').lower()}. swimming is not advised")[:220]})
    elif wq.get("recent"):
        warnings.append({"level": "warn", "kind": "sewage-recent", "text": f"sewage spilled from a storm overflow within {wq['km']} km in the last 48 hours. take care in the water"})
    elif (wq.get("rain") or {}).get("warn"):
        warnings.append({"level": "warn", "kind": "rain-pollution", "text": "recent heavy rain may have washed pollution into the water. avoid swallowing water"})
    since = (datetime.now(timezone.utc) - timedelta(hours=48)).isoformat()
    reports = await db.sewage_reports.count_documents({"slug": b["slug"], "hidden": False, "created_at": {"$gt": since}})
    if reports:
        warnings.append({"level": "warn", "kind": "reports", "text": f"{reports} visitor sewage report{'s' if reports > 1 else ''} here in the last 48 hours (not checked by officials)"})
    wave = period = None
    if not b.get("inland"):
        async with httpx.AsyncClient(timeout=15) as client:
            c = await cached_conditions(client, b["lat"], b["lon"])
        wave, period = (c or {}).get("wave_height"), (c or {}).get("wave_period")
        if wave is not None and wave > 3:
            warnings.append({"level": "danger" if wave > 4 else "warn", "kind": "big-waves", "text": f"big waves around {wave:.1f} m. dangerous for swimmers and most surfers"})
    storm = any(x["kind"] == "thunder" for x in warnings)
    return {"surf": surf_safety(wave, period, cur.get("wind") or 0, cur.get("gusts") or 0, storm, wq), "warnings": warnings}


SURF_MAP: dict = {}


@api.get("/surf-map")
async def surf_map():
    if SURF_MAP.get("at", 0) > time.time() - 900:
        return SURF_MAP["data"]
    cells = {g["cell"]: surf_safety(g["wave"], g.get("period"), 0, 0, False, None)["level"] for g in await sea_grid() if g.get("wave") is not None}
    fresh = datetime.now(timezone.utc) - timedelta(hours=6)
    spilling = [[round(o["lat"], 4), round(o["lon"], 4)] for o in await db.overflows.find({"status": 1, "at": {"$gte": fresh}}, {"_id": 0, "lat": 1, "lon": 1}).to_list(5000)]
    data = {"grid": GRID, "cells": cells, "spilling": spilling, "km": SPILL_KM}
    SURF_MAP.update(at=time.time(), data=data)
    return data


SURF_SPOT_VIDEOS = json.loads((ROOT_DIR / "surf_spot_videos.json").read_text())


@api.get("/beach-pages/{slug}/surf-videos")
async def beach_surf_videos(slug: str):
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "name": 1, "area": 1, "inland": 1, "naturist": 1})
    if not b or b.get("inland") or b.get("naturist"):
        return {"items": []}
    text = f"{b['name']}, {b.get('area', '')}"
    return {"items": [{"id": v[1], "title": v[2], "author": v[3]} for k, v in SURF_SPOT_VIDEOS.items() if re.search(v[0], b["name"]) or (k in ("nazare", "hossegor", "supertubos", "jbay", "uluwatu", "zicatela", "raglan", "anchor", "arugam") and re.search(v[0], text))][:3]}


FRESH_TOPICS = ("big wave surfing", "Nazare surfing", "Pipeline surfing", "Teahupoo surfing", "best surfing waves this week", "barrel surfing")


@api.get("/surf-videos")
async def fresh_surf_videos():
    saved = await db.cache.find_one({"_id": "fresh-surf-videos"})
    if saved and saved.get("at", 0) > time.time() - 7 * 86400:
        return saved["data"]
    if saved and saved.get("tried", 0) > time.time() - 86400:
        return saved.get("data") or {"items": []}
    items, seen = [], set()
    after = (datetime.now(timezone.utc) - timedelta(days=14)).strftime("%Y-%m-%dT%H:%M:%SZ")
    async with httpx.AsyncClient(timeout=20) as client:
        for q in FRESH_TOPICS:
            r = await yt_get(client, "search", {"part": "snippet", "q": q, "type": "video", "videoEmbeddable": "true", "order": "viewCount",
                                                "publishedAfter": after, "maxResults": 3, "safeSearch": "strict", "relevanceLanguage": "en"}, search=True)
            for x in r.get("items") or []:
                vid = (x.get("id") or {}).get("videoId")
                sn = x.get("snippet") or {}
                if vid and vid not in seen:
                    seen.add(vid)
                    items.append({"id": vid, "title": html.unescape(sn.get("title", "")), "author": sn.get("channelTitle", ""), "topic": q, "published": sn.get("publishedAt", "")})
                    break
    if len(items) >= 4:
        data = {"items": items, "at": now_iso()}
        await db.cache.update_one({"_id": "fresh-surf-videos"}, {"$set": {"data": data, "at": time.time(), "tried": time.time()}}, upsert=True)
        return data
    await db.cache.update_one({"_id": "fresh-surf-videos"}, {"$set": {"tried": time.time()}}, upsert=True)
    return (saved or {}).get("data") or {"items": []}


@api.get("/beach-pages/{slug}/warnings")
async def beach_warnings(slug: str):
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "slug": 1, "lat": 1, "lon": 1, "inland": 1})
    if not b:
        raise HTTPException(404, "We couldn't find that beach")
    return await beach_warnings_for(b)


@api.get("/beach-pages/{slug}/swell-week")
async def beach_swell_week(slug: str):
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "lat": 1, "lon": 1, "inland": 1})
    if not b:
        raise HTTPException(404, "We couldn't find that beach")
    key = f"swell-week:{b['lat']:.2f},{b['lon']:.2f}"
    saved = await db.cache.find_one({"_id": key})
    if saved and saved.get("at", 0) > time.time() - 3 * 3600:
        return {**saved["data"], **surf_days(saved["data"]["points"])}
    p = {"latitude": round(b["lat"], 2), "longitude": round(b["lon"], 2), "forecast_days": 7, "timezone": "auto"}
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            w = (await client.get("https://api.open-meteo.com/v1/forecast", params={**p, "hourly": "wind_speed_10m,wind_gusts_10m,wind_direction_10m"})).json()["hourly"]
            m = {} if b.get("inland") else (await client.get("https://marine-api.open-meteo.com/v1/marine", params={**p, "hourly": "wave_height,wave_period,wave_direction"})).json().get("hourly") or {}
    except (httpx.HTTPError, ValueError, KeyError):
        if saved:
            return {**saved["data"], **surf_days(saved["data"]["points"]), "saved_at": saved.get("iso")}
        raise HTTPException(503, "The swell forecast is taking a break, try again in a few minutes")
    mt = {t: i for i, t in enumerate(m.get("time") or [])}
    pts = []
    for i, t in enumerate(w["time"]):
        if int(t[11:13]) % 3:
            continue
        j = mt.get(t)
        g = lambda k: m[k][j] if j is not None and m.get(k) and m[k][j] is not None else None
        pts.append({"t": t, "wind": w["wind_speed_10m"][i], "gusts": w["wind_gusts_10m"][i], "wind_dir": w["wind_direction_10m"][i],
                    "wave": g("wave_height"), "period": g("wave_period"), "wave_dir": g("wave_direction")})
    data = {"points": pts, "has_waves": any(x["wave"] is not None for x in pts)}
    await db.cache.update_one({"_id": key}, {"$set": {"data": data, "at": time.time(), "iso": now_iso()}}, upsert=True)
    return {**data, **surf_days(pts)}


def surf_days(pts: list) -> dict:
    days: dict = {}
    for p in pts:
        if p["wave"] is not None and 6 <= int(p["t"][11:13]) <= 18:
            days.setdefault(p["t"][:10], []).append(sport_rate(p["wind"] or 0, p["gusts"] or 0, p["wave"], p["period"])["surfing"])
    rated = {d: {"surf": max(r), "avg": round(sum(r) / len(r), 2)} for d, r in days.items()}
    best = max(rated, key=lambda d: (rated[d]["surf"], rated[d]["avg"]), default=None)
    return {"surf_days": rated, "best_surf": best if best and rated[best]["surf"] >= 3 else None}


@api.get("/watersports-league")
async def watersports_league():
    saved = await db.cache.find_one({"_id": "ws-league-2"})
    if saved and saved.get("at", 0) > time.time() - 3 * 3600:
        return saved["data"]
    pool, cells = [], set()
    async for b in db.beaches.find({"photo_count": {"$gt": 0}, "naturist": {"$ne": True}, "inland": {"$ne": True}, "unnamed": {"$ne": True}},
                                   {"_id": 0, "slug": 1, "name": 1, "area": 1, "lat": 1, "lon": 1}).sort("views", -1).limit(40000):
        cell = (round(b["lat"]), round(b["lon"]))
        if cell not in cells:
            cells.add(cell)
            pool.append(b)
        if len(pool) >= 500:
            break
    now = datetime.now(timezone.utc)
    rows = []
    async with httpx.AsyncClient(timeout=30) as client:
        for i in range(0, len(pool), 100):
            chunk = pool[i:i + 100]
            lat, lon = ",".join(f"{b['lat']:.3f}" for b in chunk), ",".join(f"{b['lon']:.3f}" for b in chunk)
            try:
                m = (await client.get("https://marine-api.open-meteo.com/v1/marine", params={"latitude": lat, "longitude": lon, "current": "wave_height,wave_period"})).json()
                w = (await client.get("https://api.open-meteo.com/v1/forecast", params={"latitude": lat, "longitude": lon, "current": "wind_speed_10m,wind_gusts_10m,is_day"})).json()
            except (httpx.HTTPError, ValueError):
                continue
            if not isinstance(m, list) or not isinstance(w, list):
                continue
            for b, mm, ww in zip(chunk, m, w):
                mc, wc = mm.get("current") or {}, ww.get("current") or {}
                if wc.get("wind_speed_10m") is None or not wc.get("is_day"):
                    continue
                r = sport_rate(wc["wind_speed_10m"], wc.get("wind_gusts_10m") or 0, mc.get("wave_height"), mc.get("wave_period"))
                rows.append({**b, "wind": round(wc["wind_speed_10m"]), "gusts": round(wc.get("wind_gusts_10m") or 0), "wave": mc.get("wave_height"),
                             "period": mc.get("wave_period"), "surf": r.get("surfing", 0), "kite": r["kitesurfing"]})
    def top(key: str, order) -> list:
        return sorted([r for r in rows if r[key] >= 4], key=order)[:8]
    easy = sorted([r for r in rows if r["wave"] is not None and beginner_surf([], [], r["wave"], r["wind"], r["gusts"])["ok"]],
                  key=lambda r: (round(abs(r["wave"] - 0.8), 1), r["wind"], -(r["period"] or 0)))
    beginner = []
    for r in easy:
        wq = await water_near(r["lat"], r["lon"])
        if not wq.get("spilling") and wq.get("level") not in ("danger", "caution"):
            beginner.append(r)
        if len(beginner) >= 8:
            break
    data = {"surfing": top("surf", lambda r: (-r["surf"], -(r["period"] or 0))), "kitesurfing": top("kite", lambda r: (-r["kite"], abs(r["wind"] - 28))),
            "beginner": beginner, "checked": len(rows), "at": now.isoformat()}
    if rows:
        await db.cache.update_one({"_id": "ws-league-2"}, {"$set": {"data": data, "at": time.time()}}, upsert=True)
    elif saved:
        return saved["data"]
    return data


SEWAGE_PHOTO_CHECK = ("You review photos attached to public sewage-pollution reports on a beach website. Reply with only JSON: "
                      '{"relevant": true/false (an outdoor photo of a beach, sea, river, shore, outfall pipe or polluted water), "nudity": true/false, '
                      '"children": true/false (any child visible), "faces": true/false (a close-up identifiable face), "unsafe": true/false (gore, hate, ads, memes, screenshots), "reason": "one short sentence"}')


async def sewage_photo_check(rid: str, data: bytes) -> None:
    verdict: dict = {}
    try:
        from emergentintegrations.llm.chat import ImageContent as _Img, LlmChat as _Chat, UserMessage as _Msg
        img = Image.open(io.BytesIO(data))
        img.thumbnail((1024, 1024))
        buf = io.BytesIO()
        img.convert("RGB").save(buf, "JPEG", quality=80)
        async with VISIT_AI_LOCK:
            chat = _Chat(api_key=os.environ["EMERGENT_LLM_KEY"], session_id=f"sewage-{rid}", system_message=SEWAGE_PHOTO_CHECK).with_model("anthropic", "claude-sonnet-5-5")
            reply = await chat.send_message(_Msg(text="Photo attached to a sewage report.", file_contents=[_Img(image_base64=base64.b64encode(buf.getvalue()).decode())]))
        verdict = json.loads(re.search(r"\{.*\}", str(reply), re.S).group(0))
        ok = verdict.get("relevant") and not any(verdict.get(k) for k in ("nudity", "children", "faces", "unsafe"))
    except Exception as exc:
        logger.info("sewage photo check %s: %s", rid, exc)
        ok = False
    await db.sewage_reports.update_one({"id": rid}, {"$set": {"photo_status": "approved" if ok else "rejected", "photo_ai": verdict}})


@api.post("/sewage-reports/{rid}/photo")
async def add_sewage_photo(rid: str, request: Request, file: UploadFile = File(...)):
    r = await db.sewage_reports.find_one({"id": rid}, {"_id": 0})
    if not r or r["who"] != visitor_ip(request) or r.get("photo_path"):
        raise HTTPException(404, "Report not found")
    data = await file.read()
    if len(data) > MAX_UPLOAD:
        raise HTTPException(413, "Photo is too large (max 8 MB)")
    ext = (file.filename or "").rsplit(".", 1)[-1].lower() if "." in (file.filename or "") else ""
    if ext not in ("jpg", "jpeg", "png", "webp"):
        raise HTTPException(400, "Only JPG, PNG or WebP photos")
    try:
        Image.open(io.BytesIO(data)).verify()
    except Exception:
        raise HTTPException(400, "That file isn't a photo we can read")
    path = f"{APP_NAME}/sewage/{r['slug']}/{rid}.{ext}"
    try:
        await run_in_threadpool(put_object, path, data, MIME_TYPES[ext])
    except (requests.HTTPError, RuntimeError):
        raise HTTPException(502, "Could not store the photo, please try again")
    await db.sewage_reports.update_one({"id": rid}, {"$set": {"photo_path": path, "photo_type": MIME_TYPES[ext], "photo_status": "checking"}})
    spawn(sewage_photo_check(rid, data))
    return {"photo_status": "checking"}


@api.get("/sewage-reports/{rid}/photo")
async def sewage_photo(rid: str):
    r = await db.sewage_reports.find_one({"id": rid, "photo_status": "approved", "hidden": False}, {"_id": 0})
    if not r:
        raise HTTPException(404, "Photo not found")
    data, ctype = await run_in_threadpool(get_object, r["photo_path"])
    return Response(content=data, media_type=r.get("photo_type") or ctype, headers={"Cache-Control": "public, max-age=86400"})


@api.get("/sewage-reports/{rid}")
async def sewage_report_one(rid: str):
    r = await db.sewage_reports.find_one({"id": rid, "hidden": False}, {"_id": 0})
    if not r:
        raise HTTPException(404, "Report not found")
    return sewage_out(r)


@api.get("/sewage-hotspots")
async def sewage_hotspots():
    since = (datetime.now(timezone.utc) - timedelta(days=30)).isoformat()
    rows = await db.sewage_reports.aggregate([{"$match": {"hidden": False, "created_at": {"$gt": since}}},
                                              {"$group": {"_id": "$slug", "n": {"$sum": 1}, "beach": {"$first": "$beach"}, "area": {"$first": "$area"}, "last": {"$max": "$created_at"},
                                                          "kinds": {"$addToSet": "$kind"}}},
                                              {"$sort": {"n": -1, "last": -1}}, {"$limit": 10}]).to_list(10)
    return {"items": [{"slug": r["_id"], "beach": r["beach"], "area": r["area"], "reports": r["n"], "last": r["last"], "kinds": r["kinds"][:3]} for r in rows]}


class SurfAlertIn(BaseModel):
    email: str = Field(min_length=5, max_length=120, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    slugs: list[str] = Field(min_length=1, max_length=20)
    sports: list[str] = Field(min_length=1, max_length=5)


def alert_mail(body: str) -> str:
    return (f'<table role="presentation" width="100%"><tr><td style="padding:24px;font-family:Arial,sans-serif;color:#0B1724;font-size:15px;line-height:1.5">{body}'
            f'<p style="font-size:12px;color:#888">Sent by Tide (tide.cool) because you asked for watersports alerts.</p></td></tr></table>')


@api.post("/surf-alerts")
async def subscribe_surf_alerts(body: SurfAlertIn, request: Request):
    sports = [x for x in body.sports if x in ("surfing", "kitesurfing", "sewage", "rain", "digest")]
    slugs = [x for x in body.slugs if re.fullmatch(r"[a-z0-9-]{1,120}", x)]
    beaches = await db.beaches.find({"slug": {"$in": slugs}, "naturist": {"$ne": True}}, {"_id": 0, "slug": 1, "name": 1}).to_list(20)
    if not sports or not beaches:
        raise HTTPException(400, "Pick a sport and at least one favourite beach")
    email = body.email.strip().lower()
    who = visitor_ip(request)
    if await db.surf_alerts.count_documents({"who": who, "created_at": {"$gt": (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()}}) >= 3:
        raise HTTPException(429, "Too many sign-ups today, please try tomorrow")
    old = await db.surf_alerts.find_one({"email": email}, {"_id": 0, "token": 1, "confirmed": 1})
    token = (old or {}).get("token") or secrets.token_urlsafe(24)
    origin = app_origin(request) or SITE
    await db.surf_alerts.update_one({"email": email}, {"$set": {"email": email, "slugs": [b["slug"] for b in beaches], "sports": sports, "token": token, "origin": origin, "who": who},
                                                       "$setOnInsert": {"created_at": now_iso(), "confirmed": False, "sent": {}}}, upsert=True)
    if (old or {}).get("confirmed"):
        return {"status": "updated"}
    link = f"{origin}/api/surf-alerts/confirm?token={token}"
    names = ", ".join(html.escape(b["name"]) for b in beaches[:5])
    await send_email(to=[email], subject="Confirm your Tide watersports alerts", idempotency_key=f"surf-confirm-{token}",
                     html=alert_mail(f"<p>Confirm and we'll email you {html.escape(alert_what(sports))} at {names}.</p>"
                                     f'<p><a href="{html.escape(link)}" style="display:inline-block;background:#22D3EE;color:#070F18;padding:12px 18px;border-radius:999px;text-decoration:none;font-weight:bold">Confirm my alerts</a></p>'
                                     "<p style=\"font-size:12px;color:#888\">If you didn't ask for this, ignore this email and nothing will be sent.</p>"))
    return {"status": "confirm"}


def alert_what(sports: list) -> str:
    parts = [f"when {' or '.join(x for x in sports if x in ('surfing', 'kitesurfing'))} turns great"] if {"surfing", "kitesurfing"} & set(sports) else []
    return " and ".join(parts + (["when sewage is spilling or reported"] if "sewage" in sports else []) + (["before heavy rain that can set off sewage spills"] if "rain" in sports else []) + (["a Sunday roundup of the week"] if "digest" in sports else []))


def alert_page(title: str, text: str) -> HTMLResponse:
    return HTMLResponse(f'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>{title}</title>'
                        f'<body style="background:#070F18;color:#E6F0F8;font-family:system-ui;display:grid;place-items:center;min-height:100vh;margin:0;text-align:center">'
                        f'<div><h1>{title}</h1><p>{text}</p><p><a style="color:#7DD3FC" href="{SITE}/">back to Tide</a></p></div></body>')


@api.get("/surf-alerts/confirm")
async def confirm_surf_alerts(token: str = Query(min_length=10, max_length=100)):
    r = await db.surf_alerts.update_one({"token": token}, {"$set": {"confirmed": True}})
    if not r.matched_count:
        return alert_page("Link not valid", "This confirmation link has expired or was already removed.")
    return alert_page("Alerts on", "We'll email you when your favourite beaches turn great for your sport.")


class SchoolListingIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    email: str = Field(min_length=5, max_length=120, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    website: str = Field(min_length=8, max_length=200)
    lessons: str = Field(min_length=5, max_length=300)
    phone: str = Field(default="", max_length=30, pattern=r"^[0-9+()\-\s]*$")
    price_from: Optional[float] = Field(default=None, ge=0, le=5000)
    currency: str = Field(default="GBP", pattern=r"^(GBP|EUR|USD|AUD|NZD|CAD|ZAR|BRL|MXN|IDR|LKR|MAD|JPY|CHF|NOK|SEK|DKK)$")
    board_hire: bool = False
    hire_from: Optional[float] = Field(default=None, ge=0, le=5000)
    company: str = Field(default="", max_length=0)
    kind: str = Field(default="surf school", pattern=r"^(surf school|kayak & paddleboard hire|dive centre|sailing school or club|windsurf or kitesurf school|boat hire|other watersports)$")


SCHOOL_PUBLIC = {"_id": 0, "id": 1, "kind": 1, "name": 1, "website": 1, "lessons": 1, "phone": 1, "confirmed_at": 1, "price_from": 1, "currency": 1, "board_hire": 1, "hire_from": 1}


@api.get("/beach-pages/{slug}/surf-school-listings")
async def surf_school_listings(slug: str):
    return {"items": await db.surf_school_listings.find({"slug": slug, "live": True, "kind": {"$in": [None, "surf school"]}}, SCHOOL_PUBLIC).sort("confirmed_at", 1).to_list(20)}


@api.get("/beach-pages/{slug}/watersports-listings")
async def watersports_listings(slug: str):
    return {"items": await db.surf_school_listings.find({"slug": slug, "live": True, "kind": {"$nin": [None, "surf school"]}}, SCHOOL_PUBLIC).sort("confirmed_at", 1).to_list(20)}


@api.get("/watersports-pins")
async def watersports_pins():
    pins, seen = [], set()
    async for d in db.cache.find({"_id": {"$regex": "^ws-places2:"}}, {"data.items": 1}):
        for x in d.get("data", {}).get("items", []):
            k = (x["name"].lower(), round(x["lat"], 3), round(x["lon"], 3))
            if k not in seen:
                seen.add(k)
                pins.append({k2: x.get(k2) for k2 in ("name", "kind", "lat", "lon", "website", "phone")})
    rows = await db.surf_school_listings.find({"live": True, "kind": {"$nin": [None, "surf school"]}}, {**SCHOOL_PUBLIC, "slug": 1}).to_list(2000)
    beaches = {b["slug"]: b async for b in db.beaches.find({"slug": {"$in": list({r["slug"] for r in rows})}}, {"_id": 0, "slug": 1, "name": 1, "lat": 1, "lon": 1})}
    listed = [{**r, "listed": True, "beach": beaches[r["slug"]]["name"], "lat": beaches[r["slug"]]["lat"], "lon": beaches[r["slug"]]["lon"]} for r in rows if r["slug"] in beaches]
    return {"items": listed + pins[:8000], "source": "OpenStreetMap contributors and businesses listed on Tide"}


@api.get("/surf-school-pins")
async def surf_school_pins():
    rows = await db.surf_school_listings.find({"live": True, "kind": {"$in": [None, "surf school"]}}, {**SCHOOL_PUBLIC, "slug": 1}).to_list(2000)
    beaches = {b["slug"]: b async for b in db.beaches.find({"slug": {"$in": list({r["slug"] for r in rows})}}, {"_id": 0, "slug": 1, "name": 1, "lat": 1, "lon": 1})}
    return {"items": [{**r, "beach": beaches[r["slug"]]["name"], "lat": beaches[r["slug"]]["lat"], "lon": beaches[r["slug"]]["lon"]} for r in rows if r["slug"] in beaches]}


SCHOOL_DIR: dict = {}


@api.get("/surf-school-directory")
async def surf_school_directory():
    if SCHOOL_DIR.get("at", 0) > time.time() - 600:
        return SCHOOL_DIR["data"]
    countries: dict = {}
    rows = await db.surf_school_listings.find({"live": True}, {**SCHOOL_PUBLIC, "slug": 1}).to_list(2000)
    beaches = {b["slug"]: b async for b in db.beaches.find({"slug": {"$in": list({r["slug"] for r in rows})}}, {"_id": 0, "slug": 1, "name": 1, "area": 1})}
    listed = set()
    for r in rows:
        b = beaches.get(r["slug"])
        if b:
            listed.add(r["name"].lower())
            countries.setdefault((b.get("area") or "").split(",")[-1].strip() or "elsewhere", []).append({**r, "beach": b["name"], "listed": True})
    async for c in db.cache.find({"_id": {"$regex": "^surf-schools:"}, "data.items.0": {"$exists": True}}, {"data": 1}).limit(3000):
        lat, lon = (float(x) for x in c["_id"].split(":")[1].split(","))
        b = await db.beaches.find_one(near_box(lat, lon, 1), {"_id": 0, "slug": 1, "name": 1, "area": 1})
        if not b:
            continue
        for x in c["data"]["items"]:
            if x["name"].lower() in listed:
                continue
            listed.add(x["name"].lower())
            countries.setdefault((b.get("area") or "").split(",")[-1].strip() or "elsewhere", []).append(
                {"id": f"osm-{x['lat']:.4f},{x['lon']:.4f}", "name": x["name"], "website": x.get("website"), "phone": x.get("phone"), "kind": x["kind"], "slug": b["slug"], "beach": b["name"], "listed": False})
    out = [{"country": k, "items": sorted(v, key=lambda r: (not r["listed"], r["name"].lower()))} for k, v in sorted(countries.items())]
    data = {"countries": out, "listed": sum(1 for c in out for r in c["items"] if r["listed"]), "total": sum(len(c["items"]) for c in out)}
    SCHOOL_DIR.update(at=time.time(), data=data)
    return data


@api.post("/beach-pages/{slug}/surf-school-listings")
async def add_surf_school_listing(slug: str, body: SchoolListingIn, request: Request):
    from email_guard import _host_ok
    from urllib.parse import urlparse
    b = await db.beaches.find_one({"slug": slug, "naturist": {"$ne": True}}, {"_id": 0, "slug": 1, "name": 1})
    if not b:
        raise HTTPException(404, "We couldn't find that beach")
    site = body.website.strip()
    site = site if re.match(r"(?i)^https?://", site) else f"https://{site}"
    host = (urlparse(site).hostname or "").lower()
    if not re.fullmatch(r"(?:[a-z0-9-]+\.)+[a-z]{2,}", host) or not _host_ok(host):
        raise HTTPException(400, "Please enter your school's own website address")
    who = visitor_ip(request)
    if await db.surf_school_listings.count_documents({"who": who, "created_at": {"$gt": (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()}}) >= 3:
        raise HTTPException(429, "Too many listings today, please try tomorrow")
    email = body.email.strip().lower()
    token = secrets.token_urlsafe(24)
    doc = {"id": secrets.token_hex(8), "slug": slug, "kind": body.kind, "name": " ".join(body.name.split()), "email": email, "website": site, "lessons": " ".join(body.lessons.split()),
           "phone": body.phone.strip(), "price_from": body.price_from, "currency": body.currency, "board_hire": body.board_hire,
           "hire_from": body.hire_from if body.board_hire else None, "token": token, "live": False, "who": who, "created_at": now_iso()}
    origin = app_origin(request) or SITE
    await db.surf_school_listings.update_one({"slug": slug, "email": email}, {"$set": {**doc, "origin": origin}}, upsert=True)
    link = f"{origin}/api/surf-school-listings/confirm?token={token}"
    surf = body.kind == "surf school"
    await send_email(to=[email], subject=f"Confirm your {'surf school' if surf else 'watersports'} listing on Tide for {b['name']}", idempotency_key=f"school-confirm-{token}",
                     html=alert_mail(f"<p>Confirm this email address to show <b>{html.escape(doc['name'])}</b> in the \"{'learn to surf nearby' if surf else 'local watersports'}\" box on the {html.escape(b['name'])} page.</p>"
                                     f'<p><a href="{html.escape(link)}" style="display:inline-block;background:#4ADE80;color:#070F18;padding:12px 18px;border-radius:999px;text-decoration:none;font-weight:bold">Confirm my listing</a></p>'
                                     "<p style=\"font-size:12px;color:#888\">If you didn't ask for this, ignore this email and nothing will be shown.</p>").replace("because you asked for watersports alerts", "because someone listed a surf school with this email"))
    return {"status": "confirm"}


@api.get("/surf-school-listings/confirm")
async def confirm_surf_school(request: Request, token: str = Query(min_length=10, max_length=100)):
    d = await db.surf_school_listings.find_one_and_update({"token": token}, {"$set": {"live": True, "confirmed_at": now_iso()}})
    SCHOOL_DIR.clear()
    if not d:
        return alert_page("Link not valid", "This confirmation link has expired or the listing was removed.")
    origin = d.get("origin") or app_origin(request) or SITE
    stop = f"{origin}/api/surf-school-listings/remove?token={token}"
    return alert_page("Listing live", f'{html.escape(d["name"])} now shows on the beach page. <a style="color:#7DD3FC" href="{origin}/beach/{d["slug"]}">see it</a>. '
                      f'To take it down later, use <a style="color:#7DD3FC" href="{html.escape(stop)}">this remove link</a> (keep it safe).')


@api.get("/surf-school-listings/remove")
async def remove_surf_school(token: str = Query(min_length=10, max_length=100)):
    await db.surf_school_listings.delete_one({"token": token})
    SCHOOL_DIR.clear()
    return alert_page("Listing removed", "Your surf school no longer shows on Tide.")


@api.get("/surf-alerts/stop")
async def stop_surf_alerts(token: str = Query(min_length=10, max_length=100)):
    await db.surf_alerts.delete_one({"token": token})
    return alert_page("Alerts stopped", "You won't get any more watersports alerts from Tide.")


async def sewage_alert_run() -> None:
    lock = await db.cache.find_one_and_update({"_id": "sewage-alert-lock", "at": {"$lt": time.time() - 50 * 60}}, {"$set": {"at": time.time()}})
    if lock is None and await db.cache.find_one({"_id": "sewage-alert-lock"}):
        return
    if lock is None:
        await db.cache.update_one({"_id": "sewage-alert-lock"}, {"$set": {"at": time.time()}}, upsert=True)
    water: dict = {}
    async for sub in db.surf_alerts.find({"confirmed": True, "sports": "sewage"}, {"_id": 0}):
        since = sub.get("sewage_seen") or sub.get("created_at") or now_iso()
        checked = now_iso()
        hits = []
        for slug in sub["slugs"]:
            b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "name": 1, "lat": 1, "lon": 1})
            if not b:
                continue
            if slug not in water:
                water[slug] = await water_near(b["lat"], b["lon"])
            sp = water[slug].get("spilling") or []
            if sp and (sub.get("sent") or {}).get(f"{slug}|spill", 0) < time.time() - 20 * 3600:
                o = sp[0]
                hits.append((slug, "spill", f'<li><a href="{{o}}/beach/{slug}">{html.escape(b["name"])}</a>: <b>sewage overflow spilling now</b> {o["km"]} km away'
                                            f'{" into " + html.escape(o["water"]) if o.get("water") else ""} ({html.escape(o["company"])})</li>'))
            reps = await db.sewage_reports.find({"slug": slug, "hidden": False, "created_at": {"$gt": since}, "who": {"$ne": sub.get("who")}}, {"_id": 0, "kind": 1, "note": 1}).to_list(5)
            if reps:
                hits.append((slug, "report", f'<li><a href="{{o}}/beach/{slug}">{html.escape(b["name"])}</a>: {len(reps)} new visitor report{"s" if len(reps) > 1 else ""}: '
                                             + "; ".join(html.escape(r["kind"] + (f' ("{r["note"][:80]}")' if r.get("note") else "")) for r in reps) + "</li>"))
        if hits:
            origin = sub.get("origin") or SITE
            stop = f"{origin}/api/surf-alerts/stop?token={sub['token']}"
            first = (await db.beaches.find_one({"slug": hits[0][0]}, {"_id": 0, "name": 1}))["name"]
            try:
                await send_email(to=[sub["email"]], subject=f"Sewage alert: {first}", idempotency_key=f"sewage-{sub['token']}-{int(time.time() // 3600)}",
                                 html=alert_mail("<p>Sewage news for your favourite beaches:</p><ul>" + "".join(h[2].replace("{o}", origin) for h in hits) + "</ul>"
                                                 "<p style=\"font-size:12px\">Overflow data comes from the water companies' live feeds; visitor reports are not official readings. Check local advice before swimming.</p>"
                                                 f'<p style="font-size:12px"><a href="{html.escape(stop)}">Stop these alerts</a></p>'))
            except Exception as exc:
                logger.info("sewage alert email: %s", exc)
                continue
            await db.surf_alerts.update_one({"email": sub["email"]}, {"$set": {f"sent.{s_}|spill": time.time() for s_, k, _ in hits if k == "spill"}})
        await db.surf_alerts.update_one({"email": sub["email"]}, {"$set": {"sewage_seen": checked}})


async def surf_alert_run() -> None:
    lock = await db.cache.find_one_and_update({"_id": "surf-alert-lock", "at": {"$lt": time.time() - 2.5 * 3600}}, {"$set": {"at": time.time()}})
    if lock is None and await db.cache.find_one({"_id": "surf-alert-lock"}):
        return
    if lock is None:
        await db.cache.update_one({"_id": "surf-alert-lock"}, {"$set": {"at": time.time()}}, upsert=True)
    now = datetime.now(timezone.utc)
    rated: dict = {}
    async for sub in db.surf_alerts.find({"confirmed": True, "sports": {"$in": ["surfing", "kitesurfing"]}}, {"_id": 0}):
        hits = []
        for slug in sub["slugs"]:
            if slug not in rated:
                b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "slug": 1, "name": 1, "lat": 1, "lon": 1, "inland": 1})
                rated[slug] = None
                if b and sun_position(b["lat"], b["lon"], now)[0] > 5:
                    try:
                        rated[slug] = {**await beach_watersports(slug), "name": b["name"]}
                    except HTTPException:
                        pass
            w = rated[slug]
            for sport in [x for x in sub["sports"] if x in ("surfing", "kitesurfing")]:
                key = f"{slug}|{sport}"
                if w and w["ratings"].get(sport, 0) >= 5 and (sub.get("sent") or {}).get(key, 0) < time.time() - 20 * 3600:
                    hits.append((slug, sport, w))
        if not hits:
            continue
        origin = sub.get("origin") or SITE
        rows = "".join(f'<li><a href="{origin}/beach/{s}">{html.escape(w["name"])}</a>: <b>great for {sp}</b> · '
                       + (f'{w["wave"]:.1f} m waves every {round(w["period"] or 0)}s' if sp == "surfing" and w.get("wave") is not None else f'wind {round(w["wind"])} km/h, gusts {round(w["gusts"])}')
                       + "</li>" for s, sp, w in hits)
        stop = f"{origin}/api/surf-alerts/stop?token={sub['token']}"
        try:
            await send_email(to=[sub["email"]], subject=f"{hits[0][2]['name']} is great for {hits[0][1]} right now", idempotency_key=f"surf-{sub['token']}-{int(time.time() // 3600)}",
                             html=alert_mail(f"<p>Conditions are great right now:</p><ul>{rows}</ul><p style=\"font-size:12px\">Always check local warnings and lifeguards before going out.</p>"
                                             f'<p style="font-size:12px"><a href="{html.escape(stop)}">Stop these alerts</a></p>'))
            await db.surf_alerts.update_one({"email": sub["email"]}, {"$set": {f"sent.{s}|{sp}": time.time() for s, sp, _ in hits}})
        except Exception as exc:
            logger.info("surf alert email: %s", exc)


RAIN_MM, RAIN_PEAK = 15, 6


async def rain_ahead(lat: float, lon: float) -> Optional[dict]:
    async with httpx.AsyncClient(timeout=10) as client:
        r = await client.get("https://api.open-meteo.com/v1/forecast", params={"latitude": round(lat, 2), "longitude": round(lon, 2), "hourly": "precipitation", "forecast_days": 3, "timezone": "auto"})
    h = r.json()["hourly"]
    now = (datetime.now(timezone.utc) + timedelta(seconds=r.json().get("utc_offset_seconds", 0))).strftime("%Y-%m-%dT%H:00")
    nxt = [(t, v or 0) for t, v in zip(h["time"], h["precipitation"]) if t >= now][:36]
    if not nxt:
        return None
    peak = max(nxt, key=lambda x: x[1])
    start = next((t for t, v in nxt if v >= 1), peak[0])
    return {"mm": round(sum(v for _, v in nxt), 1), "peak": round(peak[1], 1), "start": start}


def rain_when(iso: str) -> str:
    t = datetime.fromisoformat(iso)
    return t.strftime("%A from about %H:00")


async def rain_alert_run() -> None:
    lock = await db.cache.find_one_and_update({"_id": "rain-alert-lock", "at": {"$lt": time.time() - 2.5 * 3600}}, {"$set": {"at": time.time()}})
    if lock is None and await db.cache.find_one({"_id": "rain-alert-lock"}):
        return
    if lock is None:
        await db.cache.update_one({"_id": "rain-alert-lock"}, {"$set": {"at": time.time()}}, upsert=True)
    seen: dict = {}
    async for sub in db.surf_alerts.find({"confirmed": True, "sports": "rain"}, {"_id": 0}):
        hits = []
        for slug in sub["slugs"]:
            if (sub.get("sent") or {}).get(f"{slug}|rain", 0) > time.time() - 36 * 3600:
                continue
            if slug not in seen:
                seen[slug] = None
                b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "name": 1, "lat": 1, "lon": 1})
                if b:
                    try:
                        rain = await rain_ahead(b["lat"], b["lon"])
                    except (httpx.HTTPError, ValueError, KeyError):
                        rain = None
                    if rain and (rain["mm"] >= RAIN_MM or rain["peak"] >= RAIN_PEAK):
                        wq = await water_near(b["lat"], b["lon"])
                        seen[slug] = {**rain, "name": b["name"], "overflows": wq.get("overflows") or 0, "km": wq.get("km")}
            if seen[slug]:
                hits.append((slug, seen[slug]))
        if not hits:
            continue
        origin = sub.get("origin") or SITE
        rows = "".join(f'<li><a href="{origin}/beach/{s_}">{html.escape(r["name"])}</a>: <b>{r["mm"]} mm of rain</b> expected in the next 36 hours, starting {rain_when(r["start"])}'
                       + (f'. {r["overflows"]} storm overflow{"s" if r["overflows"] > 1 else ""} within {r["km"]} km can spill sewage after rain like this' if r["overflows"] else "")
                       + "</li>" for s_, r in hits)
        stop = f"{origin}/api/surf-alerts/stop?token={sub['token']}"
        try:
            await send_email(to=[sub["email"]], subject=f"Heavy rain coming at {hits[0][1]['name']}: sewage spills likely", idempotency_key=f"rain-{sub['token']}-{int(time.time() // 3600)}",
                             html=alert_mail(f"<p>Heavy rain is forecast at your favourite beaches:</p><ul>{rows}</ul>"
                                             "<p>Heavy rain often overloads sewers and washes sewage and runoff into the water. Many health bodies advise waiting 24 to 48 hours after heavy rain before swimming.</p>"
                                             "<p style=\"font-size:12px\">Rain forecast from Open-Meteo. This is a warning, not a water test. Check local advice before swimming.</p>"
                                             f'<p style="font-size:12px"><a href="{html.escape(stop)}">Stop these alerts</a></p>'))
            await db.surf_alerts.update_one({"email": sub["email"]}, {"$set": {f"sent.{s_}|rain": time.time() for s_, _ in hits}})
        except Exception as exc:
            logger.info("rain alert email: %s", exc)


SURF_WORD = ["", "flat", "small", "fun", "good", "great"]


async def best_surf_run() -> None:
    lock = await db.cache.find_one_and_update({"_id": "best-surf-lock", "at": {"$lt": time.time() - 50 * 60}}, {"$set": {"at": time.time()}})
    if lock is None and await db.cache.find_one({"_id": "best-surf-lock"}):
        return
    if lock is None:
        await db.cache.update_one({"_id": "best-surf-lock"}, {"$set": {"at": time.time()}}, upsert=True)
    now = datetime.now(timezone.utc)
    weeks: dict = {}
    async for sub in db.surf_alerts.find({"confirmed": True, "sports": "surfing"}, {"_id": 0}):
        hits = []
        for slug in sub["slugs"]:
            if slug not in weeks:
                weeks[slug] = None
                b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "name": 1, "lon": 1, "inland": 1})
                local = now + timedelta(hours=round(b["lon"] / 15)) if b else None
                if b and not b.get("inland") and 18 <= local.hour <= 21:
                    try:
                        wk = await beach_swell_week(slug)
                    except HTTPException:
                        wk = None
                    day = (local + timedelta(days=1)).date().isoformat()
                    if wk and wk.get("best_surf") == day:
                        pts = [p for p in wk["points"] if p["t"].startswith(day) and 6 <= int(p["t"][11:13]) <= 18 and p["wave"] is not None]
                        top = max(pts, key=lambda p: p["wave"])
                        weeks[slug] = {"name": b["name"], "day": day, "surf": wk["surf_days"][day]["surf"], "wave": top["wave"], "period": top["period"], "wind": min(p["wind"] for p in pts)}
            w = weeks[slug]
            if w and f"{slug}|best|{w['day']}" not in (sub.get("sent") or {}):
                hits.append((slug, w))
        if not hits:
            continue
        origin = sub.get("origin") or SITE
        rows = "".join(f'<li><a href="{origin}/beach/{s_}">{html.escape(w["name"])}</a>: <b>{SURF_WORD[w["surf"]]}</b>, waves up to {w["wave"]:.1f} m'
                       + (f' every {round(w["period"])}s' if w["period"] else "") + f', lightest wind {round(w["wind"])} km/h</li>' for s_, w in hits)
        stop = f"{origin}/api/surf-alerts/stop?token={sub['token']}"
        try:
            await send_email(to=[sub["email"]], subject=f"Tomorrow is the best surf day this week at {hits[0][1]['name']}", idempotency_key=f"best-{sub['token']}-{hits[0][1]['day']}",
                             html=alert_mail(f"<p>Tomorrow looks like the best day to surf this week at:</p><ul>{rows}</ul>"
                                             "<p style=\"font-size:12px\">From the Open-Meteo 7-day wave and wind forecast, which can change overnight. Always check local warnings and lifeguards.</p>"
                                             f'<p style="font-size:12px"><a href="{html.escape(stop)}">Stop these alerts</a></p>'))
            await db.surf_alerts.update_one({"email": sub["email"]}, {"$set": {f"sent.{s_}|best|{w['day']}": time.time() for s_, w in hits}})
        except Exception as exc:
            logger.info("best surf email: %s", exc)


async def rain_week(lat: float, lon: float) -> Optional[dict]:
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            d = (await client.get("https://api.open-meteo.com/v1/forecast", params={"latitude": round(lat, 2), "longitude": round(lon, 2), "daily": "precipitation_sum",
                                                                                    "past_days": 7, "forecast_days": 7, "timezone": "auto"})).json()["daily"]
    except (httpx.HTTPError, ValueError, KeyError):
        return None
    v = [x or 0 for x in d["precipitation_sum"]]
    wet = max(range(7, len(v)), key=lambda i: v[i], default=None)
    return {"past": round(sum(v[:7]), 1), "next": round(sum(v[7:]), 1), "wettest": wet is not None and v[wet] >= 5 and d["time"][wet], "wettest_mm": wet is not None and round(v[wet], 1)}


async def digest_beach(slug: str) -> Optional[dict]:
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "name": 1, "lat": 1, "lon": 1, "inland": 1})
    if not b:
        return None
    here = (b["lat"], b["lon"])
    week = datetime.now(timezone.utc) - timedelta(days=7)
    spills = [e for e in await db.overflow_events.find({**near_box(b["lat"], b["lon"], SPILL_KM), "start": {"$gte": week.replace(tzinfo=None)}}, {"_id": 0, "lat": 1, "lon": 1}).to_list(500)
              if km_between(here, (e["lat"], e["lon"])) <= SPILL_KM]
    wq = await water_near(b["lat"], b["lon"])
    reps = await db.sewage_reports.count_documents({"slug": slug, "hidden": False, "created_at": {"$gt": week.isoformat()}})
    surf = None
    if not b.get("inland"):
        try:
            wk = await beach_swell_week(slug)
            if wk.get("has_waves"):
                surf = {"best": wk.get("best_surf"), "word": wk.get("best_surf") and SURF_WORD[wk["surf_days"][wk["best_surf"]]["surf"]],
                        "max": max(p["wave"] for p in wk["points"] if p["wave"] is not None)}
        except HTTPException:
            pass
    return {"slug": slug, "name": b["name"], "spills": len(spills), "spilling": len(wq.get("spilling") or []), "monitored": wq.get("monitored"), "reports": reps,
            "rating": (wq.get("bathing") or {}).get("cls"), "rain": await rain_week(b["lat"], b["lon"]), "surf": surf, "lon": b["lon"]}


def digest_row(d: dict, origin: str) -> str:
    day = lambda iso: datetime.fromisoformat(iso).strftime("%A")
    bits = []
    if d["surf"]:
        bits.append(f'<b>Surf:</b> waves up to {d["surf"]["max"]:.1f} m this week' + (f', best on {day(d["surf"]["best"])} ({d["surf"]["word"]})' if d["surf"]["best"] else ", no good surf days forecast"))
    if d["rain"]:
        r = d["rain"]
        bits.append(f'<b>Rain:</b> {r["past"]} mm last week, {r["next"]} mm forecast this week' + (f', wettest {day(r["wettest"])} ({r["wettest_mm"]} mm)' if r["wettest"] else ""))
    sew = []
    if d["spilling"]:
        sew.append(f'{d["spilling"]} overflow{"s" if d["spilling"] > 1 else ""} spilling right now')
    if d["monitored"]:
        sew.append(f'{d["spills"]} spill{"" if d["spills"] == 1 else "s"} within {SPILL_KM} km in the last 7 days')
    if d["reports"]:
        sew.append(f'{d["reports"]} visitor report{"" if d["reports"] == 1 else "s"}')
    if d["rating"]:
        sew.append(f'official rating {d["rating"]}')
    bits.append("<b>Sewage:</b> " + (", ".join(sew) if sew else "no sewage reported by visitors this week, no live overflow data here"))
    return (f'<h3 style="margin:18px 0 4px"><a href="{origin}/beach/{d["slug"]}" style="color:#0E7490">{html.escape(d["name"])}</a></h3>'
            + "".join(f'<p style="margin:2px 0">{x}</p>' for x in bits))


async def digest_run() -> None:
    now = datetime.now(timezone.utc)
    async for sub in db.surf_alerts.find({"confirmed": True, "sports": "digest"}, {"_id": 0}):
        first = await db.beaches.find_one({"slug": sub["slugs"][0]}, {"_id": 0, "lon": 1}) if sub["slugs"] else None
        local = now + timedelta(hours=round((first or {}).get("lon", 0) / 15))
        key = f"digest|{local.date().isoformat()}"
        if local.weekday() != 6 or not 8 <= local.hour <= 11 or key in (sub.get("sent") or {}):
            continue
        rows = [d for d in [await digest_beach(s_) for s_ in sub["slugs"][:10]] if d]
        if not rows:
            continue
        origin = sub.get("origin") or SITE
        stop = f"{origin}/api/surf-alerts/stop?token={sub['token']}"
        try:
            await send_email(to=[sub["email"]], subject=f"Your Tide week: {rows[0]['name']}" + (f" and {len(rows) - 1} more" if len(rows) > 1 else ""),
                             idempotency_key=f"digest-{sub['token']}-{local.date().isoformat()}",
                             html=alert_mail("<p>Your Sunday roundup for your favourite beaches:</p>" + "".join(digest_row(d, origin) for d in rows)
                                             + "<p style=\"font-size:12px;margin-top:18px\">Surf and rain from Open-Meteo forecasts, sewage from water companies' live overflow feeds and Tide visitors. Visitor reports are not official readings.</p>"
                                             f'<p style="font-size:12px"><a href="{html.escape(stop)}">Stop these emails</a></p>'))
            await db.surf_alerts.update_one({"email": sub["email"]}, {"$set": {f"sent.{key}": time.time()}})
        except Exception as exc:
            logger.info("digest email: %s", exc)


async def surf_alert_loop() -> None:
    await asyncio.sleep(120)
    n = 0
    while True:
        for run in ([surf_alert_run, rain_alert_run] if n % 3 == 0 else []) + [sewage_alert_run, best_surf_run, digest_run]:
            try:
                await run()
            except Exception as exc:
                logger.info("alerts: %s", exc)
        n += 1
        await asyncio.sleep(3600)


SEWAGE_NEWS: dict = {}


@api.get("/sewage-news")
async def sewage_news():
    if SEWAGE_NEWS.get("at", 0) > time.time() - 2 * 3600:
        return SEWAGE_NEWS["data"]
    items, seen = [], set()
    try:
        async with httpx.AsyncClient(timeout=12, follow_redirects=True, headers={"User-Agent": "Mozilla/5.0 (compatible; tide.cool/1.0)"}) as client:
            for q in ('sewage beach when:14d', '"sewage" "bathing water" when:14d', 'sewage spill sea swimmers when:14d'):
                r = await client.get("https://news.google.com/rss/search", params={"q": q, "hl": "en", "gl": "GB", "ceid": "GB:en"})
                for it in ET.fromstring(r.text).iter("item"):
                    title, link, source = it.findtext("title") or "", it.findtext("link") or "", it.findtext("source") or ""
                    key = fold(title)[:60]
                    if not link.startswith("http") or key in seen or "sewage" not in fold(title):
                        continue
                    seen.add(key)
                    try:
                        when = parsedate_to_datetime(it.findtext("pubDate") or "").isoformat()
                    except (TypeError, ValueError):
                        when = None
                    items.append({"title": re.sub(rf"\s+-\s+{re.escape(source)}$", "", title) if source else title, "url": link, "source": source, "date": when})
    except (httpx.HTTPError, ET.ParseError) as exc:
        logger.info("sewage news: %s", exc)
        return SEWAGE_NEWS.get("data") or {"items": [], "error": "news is out of reach right now"}
    items.sort(key=lambda x: x["date"] or "", reverse=True)
    data = {"items": items[:8]}
    SEWAGE_NEWS.update(at=time.time(), data=data)
    return data


api.include_router(payments.make_router(db))
api.include_router(instagram_router(db, member, publish_image_wave))


@api.get("/health")
async def health():
    try:
        await asyncio.wait_for(health_client[os.environ['DB_NAME']].command("ping"), timeout=5)
        return {"ok": True, "db": "ok"}
    except Exception:
        return JSONResponse({"ok": False, "db": "unreachable"}, status_code=503)

@api.get("/sunny-week")
async def sunny_week(lat: float, lon: float):
    key = f"sunny-week-{round(lat, 2)}-{round(lon, 2)}"
    hit = await db.cache.find_one({"_id": key})
    if hit and time.time() - hit["at"] < 10800:
        return hit["data"]
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            r = await client.get("https://api.open-meteo.com/v1/forecast", params={"latitude": lat, "longitude": lon, "forecast_days": 7, "timezone": "auto",
                                 "daily": "sunshine_duration,temperature_2m_max,precipitation_probability_max,weather_code"})
            r.raise_for_status()
            d = r.json()["daily"]
    except Exception:
        if hit:
            return hit["data"]
        raise HTTPException(503, "Forecast out of reach right now")
    days = [{"date": t, "sun": round((d["sunshine_duration"][i] or 0) / 3600, 1), "max": d["temperature_2m_max"][i],
             "rain": d["precipitation_probability_max"][i] or 0, "code": d["weather_code"][i]} for i, t in enumerate(d["time"])]
    best = max(days, key=lambda x: x["sun"] - x["rain"] / 20 + (x["max"] or 0) / 10)
    data = {"best": best, "days": days}
    await db.cache.update_one({"_id": key}, {"$set": {"data": data, "at": time.time()}}, upsert=True)
    return data

app.include_router(api)

@app.middleware("http")
async def require_app_header(request: Request, call_next):
    # Custom header forces a CORS preflight, blocking cross-site form posts that would ride the session cookie.
    if request.method in ("POST", "PUT", "PATCH", "DELETE") and request.url.path.startswith("/api/") and not request.url.path.startswith("/api/cron/") and request.url.path != "/api/stripe/webhook" and request.headers.get("x-tide-client") != "web":
        return JSONResponse({"detail": "Missing app header"}, status_code=403)
    return await call_next(request)


origins = os.environ.get('CORS_ORIGINS', '*').split(',')
# Tide's own hosts (preview, emergent.host, tide.cool) may call the API cross-origin with the session cookie.
TIDE_ORIGINS = r"https://((www\.)?tide\.cool|c-social[A-Za-z0-9.-]*\.(emergent\.host|emergentagent\.com))"
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=[] if origins == ['*'] else origins,
    allow_origin_regex=TIDE_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')


async def indexnow_recrawl() -> None:
    key = os.environ.get("INDEXNOW_KEY")
    if not key or await db.seed_runs.find_one({"run": "indexnow-dedupe-2026-12", "done": True}):
        return
    await asyncio.sleep(900)
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            live = (await client.get("https://tide.cool/api/sitemap-index.xml")).text
            if "html-beaches-" in live or "<sitemapindex" not in live:
                return
            q = {"naturist": {"$ne": True}, "$or": [{"duplicate_of": {"$exists": True}}, {"unnamed": {"$ne": True}, "photo_count": {"$gt": 0}}]}
            slugs = [d["slug"] async for d in db.beaches.find(q, {"_id": 0, "slug": 1}).limit(100000)]
            for i in range(0, len(slugs), 10000):
                r = await client.post("https://api.indexnow.org/indexnow", json={"host": "tide.cool", "key": key, "keyLocation": f"https://tide.cool/{key}.txt",
                                                                                  "urlList": [f"https://tide.cool/beach/{x}" for x in slugs[i:i + 10000]]})
                logger.info("indexnow recrawl %d-%d -> %s", i, i + 10000, r.status_code)
                if r.status_code not in (200, 202):
                    return
                await asyncio.sleep(60)
    except httpx.HTTPError as exc:
        logger.info("indexnow recrawl failed: %s", exc)
        return
    await db.seed_runs.update_one({"run": "indexnow-dedupe-2026-12"}, {"$set": {"done": True, "n": len(slugs), "at": time.time()}}, upsert=True)


async def indexnow_sync() -> None:
    key = os.environ.get("INDEXNOW_KEY")
    if not key:
        return
    await asyncio.sleep(300)
    while True:
        state = await db.seed_runs.find_one({"run": "indexnow"}) or {}
        since = state.get("since", "")
        q = {"created_at": {"$gt": since}} if since else {}
        docs = await db.beaches.find(q, {"_id": 0, "slug": 1, "created_at": 1}).sort("created_at", 1).limit(10000).to_list(10000)
        urls = [f"https://tide.cool/beach/{d['slug']}" for d in docs]
        if not since:
            urls = ["https://tide.cool/", "https://tide.cool/beaches", "https://tide.cool/cams", "https://tide.cool/map"] + urls[:9996]
        ok = True
        if urls:
            try:
                async with httpx.AsyncClient(timeout=30) as client:
                    r = await client.post("https://api.indexnow.org/indexnow", json={"host": "tide.cool", "key": key, "keyLocation": f"https://tide.cool/{key}.txt", "urlList": urls})
                ok = r.status_code in (200, 202)
                logger.info("indexnow: %d urls -> %s", len(urls), r.status_code)
            except httpx.HTTPError as exc:
                ok = False
                logger.info("indexnow failed: %s", exc)
        if ok and docs:
            await db.seed_runs.update_one({"run": "indexnow"}, {"$set": {"since": docs[-1].get("created_at") or since, "at": time.time()}}, upsert=True)
            if len(docs) == 10000:
                await asyncio.sleep(60)
                continue
        await asyncio.sleep(86400 if ok else 6 * 3600)


NUDE_NAME = r"(?i)naturis|naturyst|nudis|nudy|\bnude|\bfkk\b|nackt|textilfrei|clothing.optional|plage nue"


async def tag_naturist_names() -> None:
    r = await db.beaches.update_many({"name": {"$regex": NUDE_NAME}, "naturist": {"$ne": True}}, {"$set": {"naturist": True}})
    if r.modified_count:
        logger.info("tagged %d naturist-named beaches", r.modified_count)


FAKE_BEACH = r"(?i)volley|sand ?pit|sandkasten|^bunker$|hole \d+ bunker|swimming pool|playground|spielplatz|aquapark|\bwaterpark\b|^water ?park"


async def restore_inland() -> None:
    q = {"hidden_reason": {"$in": ["inland", "no tide"]}}
    back = 0
    while True:
        docs = await db.beaches_hidden.find(q).limit(2000).to_list(2000)
        if not docs:
            break
        for d in docs:
            d.pop("hidden_reason", None)
            d.pop("hidden_at", None)
            d["inland"] = True
        try:
            await db.beaches.insert_many(docs, ordered=False)
        except Exception as exc:
            logger.info("restore partial: %s", str(exc)[:120])
        ids = [d["_id"] for d in docs]
        landed = {x["_id"] for x in await db.beaches.find({"_id": {"$in": ids}}, {"_id": 1}).to_list(len(ids))}
        for d in docs:
            if d["_id"] in landed or await db.beaches.find_one({"lat": d["lat"], "lon": d["lon"]}, {"_id": 1}):
                landed.add(d["_id"])
                continue
            for n in range(2, 9):
                try:
                    await db.beaches.insert_one({**d, "slug": f"{d['slug']}-{n}"})
                    landed.add(d["_id"])
                    break
                except Exception:
                    continue
        await db.beaches_hidden.delete_many({"_id": {"$in": list(landed)}})
        back += len(landed)
        if len(landed) < len(ids):
            await db.beaches_hidden.update_many({"_id": {"$in": [i for i in ids if i not in landed]}}, {"$set": {"hidden_reason": "restore failed"}})
    if back:
        logger.info("restored %d inland beaches", back)
        BEACH_COUNT.clear()


async def hide_non_beaches() -> None:
    q = {"name": {"$regex": FAKE_BEACH}}
    moved = 0
    while True:
        docs = await db.beaches.find(q).limit(2000).to_list(2000)
        if not docs:
            break
        for d in docs:
            d["hidden_reason"] = "not a beach"
            d["hidden_at"] = now_iso()
        await db.beaches_hidden.insert_many(docs, ordered=False)
        await db.beaches.delete_many({"_id": {"$in": [d["_id"] for d in docs]}})
        moved += len(docs)
    if moved:
        logger.info("hid %d non-sea beaches", moved)
        BEACH_COUNT.clear()


AREA_FIXES = [(r"^Territórios? d[aeo]s? [^,]+, ", ""), (r"Noordelijk Territorium", "Northern Territory")]


async def fix_areas() -> None:
    for pat, rep in AREA_FIXES:
        async for b in db.beaches.find({"area": {"$regex": pat}}, {"_id": 1, "area": 1}):
            area = re.sub(pat, rep, b["area"])
            parts = [x.strip() for x in area.split(",")]
            upd = {"area": area}
            if len(parts) >= 2:
                upd.update(region_slug=slugify(parts[-2]), country_slug=slugify(parts[-1]))
            await db.beaches.update_one({"_id": b["_id"]}, {"$set": upd})


ARC = "/FeatureServer/0/query"
EDM_FEEDS = {
    "Thames Water": "https://services2.arcgis.com/g6o32ZDQ33GpCIu3/arcgis/rest/services/Thames_Water_Storm_Overflow_Activity_(Production)_view" + ARC,
    "South West Water": "https://services-eu1.arcgis.com/OMdMOtfhATJPcHe3/arcgis/rest/services/NEH_outlets_PROD" + ARC,
    "Wessex Water": "https://services.arcgis.com/3SZ6e0uCvPROr4mS/arcgis/rest/services/Wessex_Water_Storm_Overflow_Activity" + ARC,
    "United Utilities": "https://services5.arcgis.com/5eoLvR0f8HKb7HWP/arcgis/rest/services/United_Utilities_Storm_Overflow_Activity" + ARC,
    "Yorkshire Water": "https://services-eu1.arcgis.com/1WqkK5cDKUbF0CkH/arcgis/rest/services/Yorkshire_Water_Storm_Overflow_Activity" + ARC,
    "Northumbrian Water": "https://services-eu1.arcgis.com/MSNNjkZ51iVh8yBj/arcgis/rest/services/Northumbrian_Water_Storm_Overflow_Activity_2_view" + ARC,
    "Anglian Water": "https://services3.arcgis.com/VCOY1atHWVcDlvlJ/arcgis/rest/services/stream_service_outfall_locations_view" + ARC,
    "Severn Trent": "https://services1.arcgis.com/NO7lTIlnxRMMG9Gw/arcgis/rest/services/Severn_Trent_Water_Storm_Overflow_Activity" + ARC,
    "Southern Water": "https://services-eu1.arcgis.com/6qJmARkS2dt2IjVA/arcgis/rest/services/SouthernWater_StormOverflowActivity_PROD_view" + ARC,
}
DCWW_FEED = "https://services3.arcgis.com/KLNF7YxtENPLYVey/arcgis/rest/services/Spill_Prod__view" + ARC
SCOTTISH_FEED = "https://api.scottishwater.co.uk/overflow-event-monitoring/v1/near-real-time"
EEA_BW = "https://water.discomap.eea.europa.eu/arcgis/rest/services/BathingWater/BathingWater_Dyna_WM_{year}/MapServer/3/query"
SEPA_BW = "https://map.sepa.org.uk/server/rest/services/Open/Environmental_Monitoring/MapServer/1/query"
DAERA_BW = "https://services-eu1.arcgis.com/kswen6BYexuc1SUk/arcgis/rest/services/Bathing_Water_Monitoring_Points_Public_View_PRD" + ARC
IRELAND_BW = "https://api.beaches.ie/odata/beaches"
SEPA_NOW = "https://bathingwaters.sepa.org.uk/json/currentstatus.json"
WATER_CLASSES = ("Excellent", "Good", "Sufficient", "Poor")
SPILL_KM = 3


def water_class(v) -> Optional[str]:
    v = str(v or "").strip().lower()
    return next((c for c in WATER_CLASSES if v.startswith(c.lower())), None)


def ms_time(v) -> Optional[datetime]:
    if isinstance(v, (int, float)) and v > 0:
        return datetime.fromtimestamp(v / 1000, timezone.utc)
    if isinstance(v, str) and v[:4].isdigit():
        with suppress(ValueError):
            return datetime.fromisoformat(v.replace("Z", "+00:00"))
    return None


async def arcgis_rows(client: httpx.AsyncClient, url: str) -> list:
    rows, off = [], 0
    while off < 60000:
        r = await client.get(url, params={"where": "1=1", "outFields": "*", "outSR": 4326, "f": "json", "resultOffset": off, "resultRecordCount": 2000})
        d = r.json()
        feats = d.get("features") or []
        rows += feats
        if not feats or not (d.get("exceededTransferLimit") or len(feats) == 2000):
            break
        off += len(feats)
    return rows


def overflow_doc(oid: str, company: str, lat, lon, water, status: int, start, end, now) -> tuple:
    doc = {"company": company, "lat": float(lat), "lon": float(lon), "water": (water or "")[:80], "status": status, "start": start, "end": end, "at": now}
    evs = [UpdateOne({"_id": f"{oid}:{int(t.timestamp())}"}, {"$setOnInsert": {"oid": oid, "lat": doc["lat"], "lon": doc["lon"], "start": t}}, upsert=True) for t in start if t]
    return UpdateOne({"_id": oid}, {"$set": {**doc, "start": start[0]}}, upsert=True), evs


async def overflow_sync_once() -> int:
    now = datetime.now(timezone.utc)
    ops, evs = [], []
    async with httpx.AsyncClient(timeout=90, headers=OSM_HEADERS) as client:
        for company, url in EDM_FEEDS.items():
            try:
                feats = await arcgis_rows(client, url)
            except (httpx.HTTPError, ValueError) as exc:
                logger.info("overflows %s: %s", company, exc)
                continue
            for f in feats:
                a = {k.lower(): v for k, v in (f.get("attributes") or {}).items()}
                g = f.get("geometry") or {}
                lat, lon = a.get("latitude") or g.get("y"), a.get("longitude") or g.get("x")
                if lat is None or lon is None or not a.get("id"):
                    continue
                o, e = overflow_doc(f"{company}:{a['id']}", company, lat, lon, a.get("receivingwatercourse"), a.get("status") if a.get("status") in (-1, 0, 1) else -1,
                                    [ms_time(a.get("latesteventstart"))], ms_time(a.get("latesteventend")), now)
                ops.append(o)
                evs += e
        try:
            for f in await arcgis_rows(client, DCWW_FEED):
                a, g = f.get("attributes") or {}, f.get("geometry") or {}
                if g.get("y") is None or not a.get("asset_name"):
                    continue
                st = str(a.get("status") or "").lower()
                o, e = overflow_doc(f"Welsh Water:{a.get('GlobalID') or a['asset_name']}", "Welsh Water", g["y"], g["x"], a.get("Receiving_Water"),
                                    1 if "operating" in st and "not" not in st else 0 if st else -1, [ms_time(a.get("start_date_time_discharge"))], ms_time(a.get("stop_date_time_discharge")), now)
                ops.append(o)
                evs += e
        except (httpx.HTTPError, ValueError) as exc:
            logger.info("overflows wales: %s", exc)
        try:
            for a in (await client.get(SCOTTISH_FEED)).json().get("results") or []:
                lat, lon = a.get("DISCHARGE_OVERFLOW_LOCATION_LATITUDE"), a.get("DISCHARGE_OVERFLOW_LOCATION_LONGITUDE")
                if lat in (None, "") or lon in (None, "") or not a.get("ASSET_ID"):
                    continue
                code = str(a.get("OVERFLOW_STATUS_DESCRIPTION") or "")[:2]
                o, e = overflow_doc(f"Scottish Water:{a['ASSET_ID']}", "Scottish Water", lat, lon, a.get("RECEIVING_WATER"), 1 if code == "OF" else -1 if code == "DA" else 0,
                                    [ms_time(a.get("OVERFLOW_START_DATETIME")), ms_time(a.get("OVERFLOW_START_DATETIME_PREVIOUS"))], ms_time(a.get("OVERFLOW_END_DATETIME")), now)
                ops.append(o)
                evs += e
        except (httpx.HTTPError, ValueError) as exc:
            logger.info("overflows scotland: %s", exc)
    for chunk in range(0, len(ops), 2000):
        await db.overflows.bulk_write(ops[chunk:chunk + 2000], ordered=False)
    for chunk in range(0, len(evs), 2000):
        await db.overflow_events.bulk_write(evs[chunk:chunk + 2000], ordered=False)
    return len(ops)


EA_CLASS_ODS = "https://assets.publishing.service.gov.uk/media/69205a9da0e0fb4c2936ab72/EMBARGOED_EA_National_Bathing_Waters_Classification_Results_2025.ods"
EA_CLASS_PAGE = "https://www.gov.uk/government/publications/bathing-waters-in-england-compliance-reports/bathing-water-classifications-2025"
NRW_CLASS_PDF = "https://northwalestourism.com/wp-content/uploads/2025/11/2025-bathing-water-classifications.pdf"
NRW_CLASS_PAGE = "https://www.gov.wales/bathing-water-classifications"
EEA_UK_2019 = "https://water.discomap.eea.europa.eu/arcgis/rest/services/BathingWater/BathingWater_Dyna_WM_2019/MapServer/3/query"


def bw_norm(t: str) -> str:
    t = fold(str(t or "")).replace("’", "'")
    t = re.sub(r"[^a-z0-9 ]", " ", re.sub(r"\*+|\(.*?\)", " ", t))
    return " ".join(w for w in t.split() if w not in ("beach", "bay", "the", "sands", "sand"))


async def uk_name_place(name: str, country: str) -> Optional[dict]:
    k = bw_norm(name)
    if not k:
        return None
    hits = [d async for d in db.beaches.find({"country_slug": "united-kingdom", "area": {"$regex": country}, "name": {"$regex": re.escape(name.split(",")[0].split("(")[0].strip()[:30]), "$options": "i"}},
                                             {"_id": 0, "lat": 1, "lon": 1, "name": 1}).limit(5)]
    hits = [h for h in hits if bw_norm(h["name"]) == k]
    return hits[0] if len(hits) == 1 else None


async def england_wales_ratings(client: httpx.AsyncClient) -> list:
    import pandas as pd
    import pypdf
    eea = [f["attributes"] for f in (await client.get(EEA_UK_2019, params={"where": "countryCode='UK'", "outFields": "bathingWaterName,bathingWaterIdentifier,latitude,longitude",
                                                                         "f": "json", "resultRecordCount": 2000})).json().get("features") or []]
    byid = {a["bathingWaterIdentifier"]: a for a in eea}
    docs = []
    r = await client.get(EA_CLASS_ODS)
    r.raise_for_status()
    sheet = await asyncio.to_thread(pd.read_excel, io.BytesIO(r.content), engine="odf", sheet_name="Class_Comms", header=None)
    for row in sheet.itertuples(index=False):
        ref = str(row[2]).strip()
        if not re.fullmatch(r"\d{5}", ref):
            continue
        hist = [[y, c] for y, v in ((2025, row[5]), (2024, row[4])) if (c := water_class(v))]
        at = byid.get(f"UK{ref}") or await uk_name_place(str(row[3]), "England")
        if at:
            docs.append({"_id": f"ea:{ref}", "name": str(row[3]).strip(), "lat": at["latitude"] if "latitude" in at else at["lat"], "lon": at["longitude"] if "longitude" in at else at["lon"],
                         "country": "England", "cls": hist[0][1] if hist and hist[0][0] == 2025 else None, "year": 2025, "hist": hist, "url": EA_CLASS_PAGE, "source": "Environment Agency"})
    try:
        r = await client.get(NRW_CLASS_PDF)
        r.raise_for_status()
        text = "\n".join(pg.extract_text() or "" for pg in pypdf.PdfReader(io.BytesIO(r.content)).pages)
    except Exception as exc:
        logger.info("bathing wales: %s", exc)
        return docs
    wales = [a for a in eea if 51.3 < a["latitude"] < 53.5 and -5.5 < a["longitude"] < -2.6]
    for line in text.splitlines():
        m = re.match(r"(.+?)\s+(Excellent|Good|Sufficient|Poor)\s*$", line.strip())
        if not m or line.startswith("Description"):
            continue
        name, k = re.sub(r"\s*\*+\s*", " ", m.group(1)).strip(), bw_norm(m.group(1))
        cands = [a for a in wales if bw_norm(a["bathingWaterName"]) == k] or [a for a in wales if k and (k in bw_norm(a["bathingWaterName"]) or bw_norm(a["bathingWaterName"]) in k)]
        at = cands[0] if cands else await uk_name_place(name, "Wales")
        if at:
            docs.append({"_id": f"nrw:{slugify(name)}", "name": name, "lat": at["latitude"] if "latitude" in at else at["lat"], "lon": at["longitude"] if "longitude" in at else at["lon"],
                         "country": "Wales", "cls": m.group(2), "year": 2025, "hist": [[2025, m.group(2)]], "url": NRW_CLASS_PAGE, "source": "Natural Resources Wales"})
    return docs


async def bathing_sync_once() -> int:
    docs = []
    async with httpx.AsyncClient(timeout=120, headers=OSM_HEADERS) as client:
        year = datetime.now(timezone.utc).year
        for y in (year, year - 1):
            try:
                feats = await arcgis_rows(client, EEA_BW.format(year=y))
            except (httpx.HTTPError, ValueError) as exc:
                logger.info("bathing eea %s: %s", y, exc)
                continue
            if not feats:
                continue
            for f in feats:
                a = f.get("attributes") or {}
                if a.get("latitude") is None or not a.get("bathingWaterIdentifier"):
                    continue
                hist = [[y - i, c] for i, k in enumerate(["qualityStatus"] + [f"qualityStatus_minus{n}" for n in range(1, 4)]) if (c := water_class(a.get(k)))]
                docs.append({"_id": f"eea:{a['bathingWaterIdentifier']}", "name": a.get("bathingWaterName") or "", "lat": a["latitude"], "lon": a["longitude"], "country": a.get("countryName") or "",
                             "cls": hist[0][1] if hist and hist[0][0] == y else None, "year": y, "hist": hist, "url": a.get("bwProfileLink"), "source": "European Environment Agency", "kind": a.get("bwWaterCategory")})
            break
        try:
            docs += await england_wales_ratings(client)
        except Exception as exc:
            logger.info("bathing england/wales: %s", exc)
        sepa_now: dict = {}
        with suppress(httpx.HTTPError, ValueError):
            sepa_now = {str(x.get("location_code")): x.get("current_forecast") for x in (await client.get(SEPA_NOW)).json().get("items") or []}
        try:
            for f in await arcgis_rows(client, SEPA_BW):
                a, g = f.get("attributes") or {}, f.get("geometry") or {}
                if g.get("y") is not None:
                    loc = (re.search(r"location=(\d+)", a.get("bw_url") or "") or [None, None])[1]
                    docs.append({"_id": f"sepa:{a.get('objectid')}", "name": a.get("description") or "", "lat": g["y"], "lon": g["x"], "country": "Scotland", "cls": water_class(a.get("class_description")),
                                 "year": a.get("year"), "hist": [], "url": a.get("bw_url"), "source": "SEPA", **({"rain_flag": loc in sepa_now, "forecast": sepa_now.get(loc)} if sepa_now else {})})
        except (httpx.HTTPError, ValueError) as exc:
            logger.info("bathing sepa: %s", exc)
        try:
            for f in await arcgis_rows(client, DAERA_BW):
                a, g = f.get("attributes") or {}, f.get("geometry") or {}
                if g.get("y") is not None:
                    docs.append({"_id": f"daera:{a.get('Unique_Site_ID_Code')}", "name": a.get("Site_name") or "", "lat": g["y"], "lon": g["x"], "country": "Northern Ireland",
                                 "cls": water_class(a.get("water_quality_indicator")), "year": None, "hist": [], "url": a.get("Profile__URL") or a.get("Poster_URL"), "source": "DAERA",
                                 "latest_sample": True})
        except (httpx.HTTPError, ValueError) as exc:
            logger.info("bathing daera: %s", exc)
        try:
            for a in (await client.get(IRELAND_BW)).json().get("value") or []:
                with suppress(TypeError, ValueError):
                    lat, lon = float(a["EtrsY"]), float(a["EtrsX"])
                    hist = [[int(a[f"AnnualClassification{k}Year"]), c] for k in ("", "Year1", "Year2", "Year3") if str(a.get(f"AnnualClassification{k}Year") or "").isdigit() and (c := water_class(a.get(f"AnnualClassification{k}Name")))]
                    advice = a.get("RestrictionTypeName") if a.get("HasRestrictionInPlace") in (True, "True") and a.get("RestrictionTypeName") not in (None, "None") else None
                    docs.append({"_id": f"ie:{a['Code']}", "name": a.get("Name") or "", "lat": lat, "lon": lon, "country": "Ireland", "cls": hist[0][1] if hist else None,
                                 "year": hist[0][0] if hist else None, "hist": hist, "url": f"https://www.beaches.ie/?bathing-water={a.get('Hashtag')}", "source": "beaches.ie (EPA Ireland)",
                                 "rain_flag": a.get("STPRisk") in (True, "True"), "advice": advice and f"{advice}{'' if a.get('ClosedReason') in (None, 'None') else ': ' + a['ClosedReason']}"[:200]})
        except (httpx.HTTPError, ValueError, KeyError, AttributeError, TypeError) as exc:
            logger.info("bathing ireland: %s", exc)
    for i in range(0, len(docs), 2000):
        await db.bathing_waters.bulk_write([UpdateOne({"_id": d["_id"]}, {"$set": d}, upsert=True) for d in docs[i:i + 2000]], ordered=False)
    return len(docs)


async def water_sync() -> None:
    await db.overflows.create_index([("lat", 1), ("lon", 1)])
    await db.overflow_events.create_index([("lat", 1), ("lon", 1)])
    await db.overflow_events.create_index("start")
    await db.bathing_waters.create_index([("lat", 1), ("lon", 1)])
    await db.bathing_waters.create_index("cls")
    while True:
        try:
            meta = await db.cache.find_one({"_id": "bathing-sync"}) or {}
            if meta.get("at", 0) < time.time() - 86400 or await db.bathing_waters.estimated_document_count() < 1000:
                n = await bathing_sync_once()
                if n > 1000:
                    await db.cache.update_one({"_id": "bathing-sync"}, {"$set": {"at": time.time(), "n": n}}, upsert=True)
                logger.info("bathing waters synced: %s", n)
            n = await overflow_sync_once()
            logger.info("overflows synced: %s", n)
            if n:
                await build_spill_league()
        except Exception as exc:
            logger.info("water sync error: %s", exc)
        await asyncio.sleep(1800)


def near_box(lat: float, lon: float, km: float) -> dict:
    dl = km / 111
    return {"lat": {"$gte": lat - dl, "$lte": lat + dl}, "lon": {"$gte": lon - dl / max(0.2, math.cos(math.radians(lat))), "$lte": lon + dl / max(0.2, math.cos(math.radians(lat)))}}


def iso(t) -> Optional[str]:
    return t.replace(tzinfo=timezone.utc).isoformat() if isinstance(t, datetime) else None


async def water_near(lat: float, lon: float) -> dict:
    now = datetime.now(timezone.utc)
    here = (lat, lon)
    bws = [d for d in await db.bathing_waters.find(near_box(lat, lon, 2), {"_id": 0}).to_list(60) if km_between(here, (d["lat"], d["lon"])) <= 2]
    bw = min(bws, key=lambda d: km_between(here, (d["lat"], d["lon"])), default=None)
    fresh = datetime.now(timezone.utc) - timedelta(hours=6)
    ofs = [o for o in await db.overflows.find({**near_box(lat, lon, SPILL_KM), "at": {"$gte": fresh}}, {"_id": 0}).to_list(500) if km_between(here, (o["lat"], o["lon"])) <= SPILL_KM]
    live = [o for o in ofs if o.get("status") in (0, 1)]
    year0 = datetime(now.year, 1, 1)
    spills = [e for e in await db.overflow_events.find({**near_box(lat, lon, SPILL_KM), "start": {"$gte": year0}}, {"_id": 0, "lat": 1, "lon": 1, "start": 1}).to_list(5000)
              if km_between(here, (e["lat"], e["lon"])) <= SPILL_KM]
    months = [0] * now.month
    for e in spills:
        months[e["start"].month - 1] += 1
    def row(o):
        return {"company": o["company"], "water": o.get("water") or None, "km": round(km_between(here, (o["lat"], o["lon"])), 1), "start": iso(o.get("start")), "end": iso(o.get("end"))}
    spilling = sorted((row(o) for o in ofs if o.get("status") == 1), key=lambda r: r["km"])
    recent = sorted((row(o) for o in ofs if o.get("status") != 1 and isinstance(o.get("end"), datetime) and o["end"].replace(tzinfo=timezone.utc) > now - timedelta(hours=48)), key=lambda r: r["km"])
    monitored = bool(live) or await db.overflows.count_documents({**near_box(lat, lon, 25), "at": {"$gte": fresh}, "status": {"$in": [0, 1]}}, limit=1) > 0
    rated_ok = bool(bw and bw.get("cls") in ("Excellent", "Good"))
    rain = None
    rf = next((d for d in bws if d.get("rain_flag")), None)
    if rf:
        rain = {"flagged": True, "forecast": rf.get("forecast"), **(await recent_rain(lat, lon))}
        rain["warn"] = bool((rain.get("mm24") or 0) >= 5 or (rain.get("mm48") or 0) >= 10 or re.search(r"poor", rain.get("forecast") or "", re.I))
    level = "danger" if spilling or (bw and (bw.get("advice") or bw.get("cls") == "Poor")) else "caution" if recent or (bw and bw.get("cls") == "Sufficient") \
        else "caution" if rain and rain["warn"] else "ok" if rated_ok and live else "rated" if rated_ok else "clear" if live else "unknown"
    return {"level": level, "bathing": bw and {k: bw.get(k) for k in ("name", "country", "cls", "year", "hist", "url", "source", "advice", "latest_sample")},
            "spilling": spilling[:6], "recent": recent[:6], "spills_year": len(spills), "months": months, "overflows": len(ofs), "offline": len(ofs) - len(live), "monitored": monitored, "rain": rain, "year": now.year, "km": SPILL_KM}


RAIN_CACHE: dict = {}


async def recent_rain(lat: float, lon: float) -> dict:
    key = (round(lat, 1), round(lon, 1), datetime.now(timezone.utc).strftime("%Y-%m-%dT%H"))
    if key in RAIN_CACHE:
        return RAIN_CACHE[key]
    try:
        async with httpx.AsyncClient(timeout=8) as client:
            r = await client.get("https://api.open-meteo.com/v1/forecast", params={"latitude": key[0], "longitude": key[1], "hourly": "precipitation", "past_days": 2, "forecast_days": 1, "timezone": "UTC"})
        h = r.json()["hourly"]
        now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:00")
        vals = [v for t, v in zip(h["time"], h["precipitation"]) if t <= now]
        tot = lambda xs: None if len(xs) < 24 or any(v is None for v in xs) else round(sum(xs), 1)
        data = {"mm24": tot(vals[-24:]), "mm48": tot(vals[-48:])}
    except (httpx.HTTPError, ValueError, KeyError):
        return {"mm24": None, "mm48": None}
    if len(RAIN_CACHE) > 3000:
        RAIN_CACHE.clear()
    RAIN_CACHE[key] = data
    return data


@api.get("/beach-pages/{slug}/water-quality")
async def beach_water_quality(slug: str):
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "lat": 1, "lon": 1})
    if not b:
        raise HTTPException(404, "We couldn't find that beach")
    return await water_near(b["lat"], b["lon"])


POLLUTION_WORDS = re.compile(r"sewage|pollut|water quality|e\.? ?coli|bacteria|spill|contaminat|swim(ming)? (ban|warning|advice)|do not swim|bathing (ban|water)|algae|algal|toxic|oil", re.I)
POLLUTION_NEWS: dict = {}


@api.get("/beach-pages/{slug}/pollution-news")
async def beach_pollution_news(slug: str):
    hit = POLLUTION_NEWS.get(slug)
    if hit and hit[0] > time.time() - 6 * 3600:
        return hit[1]
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "name": 1, "area": 1, "unnamed": 1})
    if not b:
        raise HTTPException(404, "We couldn't find that beach")
    if b.get("unnamed"):
        return {"items": []}
    name = re.sub(r"\(.*?\)", " ", b["name"]).strip()
    words = [w for w in re.findall(r"[\w'’-]{3,}", fold(name)) if w not in STORY_GENERIC]
    if not words:
        return {"items": []}
    q = f'"{name}" (sewage OR pollution OR "water quality" OR "E. coli" OR "swimming warning" OR "bathing water")'
    items = []
    try:
        async with httpx.AsyncClient(timeout=12, follow_redirects=True, headers={"User-Agent": "Mozilla/5.0 (compatible; tide.cool/1.0)"}) as client:
            r = await client.get("https://news.google.com/rss/search", params={"q": q, "hl": "en", "gl": "GB", "ceid": "GB:en"})
        for it in ET.fromstring(r.text).iter("item"):
            title, link, source = it.findtext("title") or "", it.findtext("link") or "", it.findtext("source") or ""
            head = fold(title)
            if not link.startswith("http") or not all(w in head for w in words) or not POLLUTION_WORDS.search(title):
                continue
            try:
                day = parsedate_to_datetime(it.findtext("pubDate")).date().isoformat()
            except (TypeError, ValueError):
                day = None
            items.append({"title": re.sub(rf"\s+-\s+{re.escape(source)}$", "", title) if source else title, "url": link, "source": source, "date": day})
    except (httpx.HTTPError, ET.ParseError) as exc:
        logger.info("pollution news %s: %s", slug, exc)
        return {"items": [], "error": "pollution news is out of reach right now"}
    items.sort(key=lambda x: x["date"] or "", reverse=True)
    data = {"items": items[:5]}
    POLLUTION_NEWS[slug] = (time.time(), data)
    return data


async def tide_beach_near(lat: float, lon: float, km: float = 1.5) -> Optional[dict]:
    near = [d for d in await db.beaches.find({**near_box(lat, lon, km), "naturist": {"$ne": True}}, {"_id": 0, "slug": 1, "name": 1, "lat": 1, "lon": 1, "unnamed": 1}).to_list(40)
            if km_between((lat, lon), (d["lat"], d["lon"])) <= km]
    return min(near, key=lambda d: (bool(d.get("unnamed")), km_between((lat, lon), (d["lat"], d["lon"]))), default=None)


async def build_spill_league() -> None:
    year0 = datetime(datetime.now(timezone.utc).year, 1, 1)
    cells: dict = {}
    async for e in db.overflow_events.find({"start": {"$gte": year0}}, {"_id": 0, "lat": 1, "lon": 1, "oid": 1}):
        cells.setdefault((int(e["lat"] * 20), int(e["lon"] * 20)), []).append(e)
    if not cells:
        return
    rows = []
    async for b in db.beaches.find({"country_slug": "united-kingdom", "unnamed": {"$ne": True}, "naturist": {"$ne": True}, "inland": {"$ne": True}},
                                   {"_id": 0, "slug": 1, "name": 1, "area": 1, "lat": 1, "lon": 1}):
        ci, cj = int(b["lat"] * 20), int(b["lon"] * 20)
        hits = [e for di in (-1, 0, 1) for dj in (-2, -1, 0, 1, 2) for e in cells.get((ci + di, cj + dj), []) if km_between((b["lat"], b["lon"]), (e["lat"], e["lon"])) <= SPILL_KM]
        if hits:
            rows.append({"slug": b["slug"], "name": b["name"], "area": b.get("area") or "", "spills": len(hits), "overflows": len({e["oid"] for e in hits}), "lat": b["lat"], "lon": b["lon"]})
    rows.sort(key=lambda r: (-r["spills"], -r["overflows"], r["name"]))
    kept: list = []
    for r in rows:
        if not any(km_between((r["lat"], r["lon"]), (k["lat"], k["lon"])) < 4 for k in kept):
            kept.append(r)
        if len(kept) == 20:
            break
    rows = kept
    since = (await db.cache.find_one({"_id": "spill-tracking"}) or {}).get("since")
    if not since:
        since = datetime.now(timezone.utc).date().isoformat()
        await db.cache.update_one({"_id": "spill-tracking"}, {"$setOnInsert": {"since": since}}, upsert=True)
    await db.cache.update_one({"_id": "spill-league"}, {"$set": {"data": {"items": rows[:20], "year": year0.year, "since": since, "km": SPILL_KM}, "at": time.time()}}, upsert=True)
    WATER_LEAGUE.pop("spills", None)


async def clean_league() -> dict:
    cells: dict = {}
    total = 0
    async for d in db.bathing_waters.find({"cls": "Excellent", "hist.3": {"$exists": True}}, {"_id": 0}):
        h = d["hist"][:4]
        if all(c == "Excellent" for _, c in h) and [y for y, _ in h] == list(range(h[0][0], h[0][0] - 4, -1)):
            total += 1
            cells.setdefault((int(d["lat"] * 50), int(d["lon"] * 50)), []).append(d)
    items, per, used = [], {}, set()
    async for b in db.beaches.find({"unnamed": {"$ne": True}, "naturist": {"$ne": True}, "photo_count": {"$gt": 0}}, {"_id": 0, "slug": 1, "name": 1, "area": 1, "lat": 1, "lon": 1}).sort([("views", -1), ("photo_count", -1)]).limit(30000):
        ci, cj = int(b["lat"] * 50), int(b["lon"] * 50)
        near = [d for di in (-1, 0, 1) for dj in (-1, 0, 1) for d in cells.get((ci + di, cj + dj), []) if km_between((b["lat"], b["lon"]), (d["lat"], d["lon"])) <= 1]
        if not near:
            continue
        d = near[0]
        key = (d["name"], d.get("country"))
        if key in used or per.get(d.get("country"), 0) >= 3:
            continue
        used.add(key)
        per[d.get("country")] = per.get(d.get("country"), 0) + 1
        items.append({"slug": b["slug"], "name": b["name"], "area": b.get("area") or "", "official": d["name"] if not d["name"].isupper() else d["name"].title(), "country": d.get("country"),
                      "years": [y for y, _ in d["hist"][:4]], "source": d.get("source"), "url": d.get("url")})
        if len(items) == 20:
            break
    return {"items": items, "total_clean": total}


WATER_GENERIC = {"river", "brook", "stream", "burn", "beck", "lake", "loch", "the", "and", "tributary", "unnamed", "watercourse", "ditch", "drain", "canal", "estuary",
                 "sea", "coastal", "water", "waters", "trib", "via", "ground", "soakaway", "land", "tidal"}
SEWAGE_NOW: dict = {}


@api.get("/sewage-now")
async def sewage_now():
    if SEWAGE_NOW.get("at", 0) > time.time() - 600:
        return SEWAGE_NOW["data"]
    fresh = datetime.now(timezone.utc) - timedelta(hours=6)
    slugs: set = set()
    async for o in db.overflows.find({"status": 1, "at": {"$gte": fresh}}, {"_id": 0, "lat": 1, "lon": 1, "water": 1}):
        words = [w for w in re.findall(r"[a-z]{3,}", fold(o.get("water") or "")) if w not in WATER_GENERIC]
        async for b in db.beaches.find({**near_box(o["lat"], o["lon"], SPILL_KM), "naturist": {"$ne": True}}, {"_id": 0, "slug": 1, "lat": 1, "lon": 1, "inland": 1, "name": 1, "area": 1}):
            if km_between((o["lat"], o["lon"]), (b["lat"], b["lon"])) > SPILL_KM:
                continue
            if b.get("inland") and not (words and all(re.search(rf"\b{re.escape(w)}\b", fold(f"{b['name']} {b.get('area') or ''}")) for w in words)):
                continue
            slugs.add(b["slug"])
    data = {"slugs": sorted(slugs), "km": SPILL_KM}
    SEWAGE_NOW.update(at=time.time(), data=data)
    return data


PARTY_BEACHES = (
    ("Playa d'en Bossa, Ibiza", 38.884, 1.408, "beach clubs and DJ sets from lunch to sunrise"),
    ("Paradise Beach, Mykonos", 37.4101, 25.3568, "famous beach bars and all-day parties on the Aegean"),
    ("Haad Rin, Koh Phangan", 9.676, 100.068, "home of the monthly Full Moon Party"),
    ("Zrće Beach, Pag", 44.5387, 14.915, "open-air clubs on the sand, Croatia's party beach"),
    ("Copacabana, Rio de Janeiro", -22.971, -43.182, "millions gather for New Year's Eve fireworks and music"),
    ("South Beach, Miami", 25.781, -80.130, "Art Deco nightlife right behind the sand"),
    ("Kuta Beach, Bali", -8.718, 115.169, "surf by day, beach bars and clubs by night"),
    ("Sunny Beach, Bulgaria", 42.693, 27.715, "the Black Sea's biggest party resort"),
    ("Nissi Beach, Ayia Napa", 34.988, 33.973, "foam parties and beach bars in Cyprus"),
    ("Vagator Beach, Goa", 15.603, 73.734, "trance parties on the cliffs above the beach"),
    ("Laganas Beach, Zakynthos", 37.727, 20.871, "a long strip of bars and clubs by the sea"),
    ("White Beach, Boracay", 11.959, 121.925, "sunset sails and beachfront bars on soft white sand"),
)
PARTY_CACHE: dict = {}


@api.get("/party-beaches")
async def party_beaches():
    if PARTY_CACHE.get("at", 0) > time.time() - 6 * 3600:
        return PARTY_CACHE["data"]
    items = []
    for label, lat, lon, what in PARTY_BEACHES:
        b = await tide_beach_near(lat, lon, 3)
        if not b:
            continue
        cover = await beach_cover(b)
        items.append({"slug": b["slug"], "name": b["name"], "label": label, "what": what,
                      "photo": {k: cover[k] for k in ("url", "title", "artist", "license") if cover.get(k)} if cover else None})
    data = {"items": items}
    PARTY_CACHE.update(at=time.time(), data=data)
    return data


INAT_LOCK = asyncio.Lock()
INAT_LAST = [0.0]
PLANT_TAXA = {"Plantae", "Fungi", "Chromista"}


def inat_item(r: dict) -> Optional[dict]:
    t = r.get("taxon") or {}
    ph = t.get("default_photo") or {}
    if not t.get("name"):
        return None
    return {"name": t.get("preferred_common_name") or t["name"], "latin": t["name"], "group": t.get("iconic_taxon_name"), "count": r.get("count", 0),
            "url": f"https://www.inaturalist.org/taxa/{t.get('id')}", "wiki": t.get("wikipedia_url"),
            "photo": {"url": ph.get("medium_url") or ph.get("square_url"), "credit": ph.get("attribution"), "license": (ph.get("license_code") or "").upper() or None}
            if ph.get("license_code") and (ph.get("medium_url") or ph.get("square_url")) else None}


@api.get("/beach-pages/{slug}/nature")
async def beach_nature(slug: str):
    saved = await db.beach_nature.find_one({"slug": slug}, {"_id": 0})
    if saved and saved.get("at", 0) > time.time() - 30 * 86400:
        return saved
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "lat": 1, "lon": 1})
    if not b:
        raise HTTPException(404, "We couldn't find that beach")
    try:
        async with INAT_LOCK:
            await asyncio.sleep(max(0.0, INAT_LAST[0] + 1.1 - time.time()))
            INAT_LAST[0] = time.time()
            async with httpx.AsyncClient(timeout=15, headers=OSM_HEADERS) as client:
                r = await client.get("https://api.inaturalist.org/v1/observations/species_counts", params={
                    "lat": round(b["lat"], 4), "lng": round(b["lon"], 4), "radius": 2, "quality_grade": "research", "per_page": 80, "locale": "en"})
        r.raise_for_status()
        rows = [x for x in (inat_item(r) for r in r.json().get("results") or []) if x and x["group"] != "Homo"]
    except (httpx.HTTPError, ValueError) as exc:
        logger.info("nature %s: %s", slug, exc)
        return saved or {"animals": [], "plants": [], "error": "wildlife sightings are out of reach right now"}
    data = {"slug": slug, "animals": [x for x in rows if x["group"] not in PLANT_TAXA][:12], "plants": [x for x in rows if x["group"] in PLANT_TAXA][:12],
            "km": 2, "at": time.time()}
    await db.beach_nature.update_one({"slug": slug}, {"$set": data}, upsert=True)
    return data


WILD_TAXA = {41687: "seal", 41736: "seal", 41479: "dolphin", 4503: "puffin"}
WILD_CACHE: dict = {}


async def inat_get(path: str, params: dict) -> dict:
    async with INAT_LOCK:
        await asyncio.sleep(max(0.0, INAT_LAST[0] + 1.1 - time.time()))
        INAT_LAST[0] = time.time()
        async with httpx.AsyncClient(timeout=15, headers=OSM_HEADERS) as client:
            r = await client.get(f"https://api.inaturalist.org/v1/{path}", params=params)
    r.raise_for_status()
    return r.json()


def wild_kind(taxon: dict) -> Optional[str]:
    for tid in [taxon.get("id"), *(taxon.get("ancestor_ids") or [])]:
        if tid in WILD_TAXA:
            return WILD_TAXA[tid]
    return None


@api.get("/map/wildlife")
async def map_wildlife(s: float = Query(ge=-90, le=90), w: float = Query(ge=-180, le=180), n: float = Query(ge=-90, le=90), e: float = Query(ge=-180, le=180)):
    if n - s > 12 or (e - w) % 360 > 18:
        return {"items": [], "zoom": True}
    key = tuple(round(v * 2) / 2 for v in (s, w, n, e))
    hit = WILD_CACHE.get(key)
    if hit and hit[0] > time.time() - 3 * 3600:
        return hit[1]
    try:
        d = await inat_get("observations", {"taxon_id": ",".join(map(str, WILD_TAXA)), "swlat": key[0], "swlng": key[1], "nelat": key[2], "nelng": key[3],
                                             "quality_grade": "research", "per_page": 200, "order_by": "observed_on", "order": "desc", "locale": "en", "photos": "true"})
    except (httpx.HTTPError, ValueError) as exc:
        logger.info("wildlife map: %s", exc)
        return {"items": [], "error": True}
    items = []
    for o in d.get("results") or []:
        t, loc = o.get("taxon") or {}, o.get("location")
        kind = wild_kind(t)
        if not kind or not loc:
            continue
        la, lo = map(float, loc.split(","))
        ph = (o.get("photos") or [{}])[0]
        items.append({"id": o["id"], "lat": la, "lon": lo, "kind": kind, "name": t.get("preferred_common_name") or t.get("name"), "latin": t.get("name"),
                      "date": o.get("observed_on"), "url": f"https://www.inaturalist.org/observations/{o['id']}",
                      "photo": {"url": (ph.get("url") or "").replace("square", "small"), "credit": ph.get("attribution")} if ph.get("url") and ph.get("license_code") else None})
    data = {"items": items}
    if len(WILD_CACHE) > 2000:
        WILD_CACHE.clear()
    WILD_CACHE[key] = (time.time(), data)
    return data


@api.get("/species/search")
async def species_search(q: str = Query(min_length=2, max_length=60)):
    try:
        d = await inat_get("taxa/autocomplete", {"q": q, "per_page": 10, "locale": "en", "is_active": "true"})
    except (httpx.HTTPError, ValueError):
        return {"items": [], "error": "species search is out of reach right now"}
    out = []
    for t in d.get("results") or []:
        ph = t.get("default_photo") or {}
        out.append({"id": t["id"], "name": t.get("preferred_common_name") or t["name"], "latin": t["name"], "rank": t.get("rank"), "group": t.get("iconic_taxon_name"),
                    "count": t.get("observations_count", 0), "photo": {"url": ph.get("square_url"), "credit": ph.get("attribution")} if ph.get("square_url") and ph.get("license_code") else None})
    return {"items": out}


SPECIES_CACHE: dict = {}


@api.get("/species/{taxon_id}/beaches")
async def species_beaches(taxon_id: int):
    hit = SPECIES_CACHE.get(taxon_id)
    if hit and hit[0] > time.time() - 12 * 3600:
        return hit[1]
    try:
        t = ((await inat_get(f"taxa/{taxon_id}", {"locale": "en"})).get("results") or [{}])[0]
        obs = []
        for page in (1, 2):
            d = await inat_get("observations", {"taxon_id": taxon_id, "quality_grade": "research", "per_page": 200, "page": page, "order_by": "votes", "geoprivacy": "open"})
            obs += d.get("results") or []
            if len(d.get("results") or []) < 200:
                break
    except (httpx.HTTPError, ValueError) as exc:
        logger.info("species beaches %s: %s", taxon_id, exc)
        return {"taxon": None, "items": [], "error": "species sightings are out of reach right now"}
    found: dict = {}
    for o in obs:
        if not o.get("location"):
            continue
        la, lo = map(float, o["location"].split(","))
        b = await tide_beach_near(la, lo, 2)
        if not b:
            continue
        row = found.setdefault(b["slug"], {"slug": b["slug"], "name": b["name"], "sightings": 0, "last": None, "lat": b["lat"], "lon": b["lon"]})
        row["sightings"] += 1
        row["last"] = max(filter(None, [row["last"], o.get("observed_on")]), default=None)
    areas = {d["slug"]: d.get("area") or "" async for d in db.beaches.find({"slug": {"$in": list(found)}}, {"_id": 0, "slug": 1, "area": 1})}
    items = sorted(({**r, "area": areas.get(r["slug"], "")} for r in found.values()), key=lambda r: (-r["sightings"], r["name"]))[:40]
    ph = t.get("default_photo") or {}
    data = {"taxon": {"id": taxon_id, "name": t.get("preferred_common_name") or t.get("name"), "latin": t.get("name"), "wiki": t.get("wikipedia_summary") and strip_html(t["wikipedia_summary"])[:400],
                      "url": f"https://www.inaturalist.org/taxa/{taxon_id}", "photo": {"url": ph.get("medium_url"), "credit": ph.get("attribution")} if ph.get("medium_url") and ph.get("license_code") else None},
            "items": items, "checked": len(obs)}
    SPECIES_CACHE[taxon_id] = (time.time(), data)
    return data


SEASON_TAXA = (("seals", "41687,41736"), ("dolphins", "41479"), ("puffins", "4503"))


@api.get("/beach-pages/{slug}/wildlife-season")
async def wildlife_season(slug: str):
    saved = await db.beach_season.find_one({"slug": slug}, {"_id": 0})
    if saved and saved.get("at", 0) > time.time() - 30 * 86400:
        return saved
    b = await db.beaches.find_one({"slug": slug}, {"_id": 0, "lat": 1, "lon": 1})
    if not b:
        raise HTTPException(404, "We couldn't find that beach")
    kinds = {}
    try:
        for kind, taxa in SEASON_TAXA:
            d = await inat_get("observations/histogram", {"taxon_id": taxa, "lat": round(b["lat"], 3), "lng": round(b["lon"], 3), "radius": 25, "quality_grade": "research",
                                                          "date_field": "observed", "interval": "month_of_year"})
            months = [int((d.get("results") or {}).get("month_of_year", {}).get(str(m), 0)) for m in range(1, 13)]
            if sum(months):
                top = max(months)
                kinds[kind] = {"months": months, "total": sum(months), "best": [i + 1 for i, v in enumerate(months) if v >= top * 0.6]}
    except (httpx.HTTPError, ValueError) as exc:
        logger.info("wildlife season %s: %s", slug, exc)
        return saved or {"kinds": {}, "error": "wildlife seasons are out of reach right now"}
    data = {"slug": slug, "kinds": kinds, "km": 25, "at": time.time()}
    await db.beach_season.update_one({"slug": slug}, {"$set": data}, upsert=True)
    return data


HUGE_WAVE_CATS = ("Category:Big wave surfing", "Category:Praia do Norte (Nazaré)", "Category:Mavericks, California", "Category:Peʻahi", "Category:Waimea Bay", "Category:Storm waves")
HUGE_WAVES: dict = {}


async def commons_gallery(cache_id: str, cats: tuple, keep: str, drop: str) -> dict:
    mem = GALLERIES.get(cache_id)
    if mem and mem[0] > time.time() - 7 * 86400:
        return mem[1]
    saved = await db.cache.find_one({"_id": cache_id})
    if saved and saved.get("at", 0) > time.time() - 7 * 86400:
        GALLERIES[cache_id] = (saved["at"], saved["data"])
        return saved["data"]
    items, seen = [], set()
    async with httpx.AsyncClient(timeout=20, headers={"User-Agent": "tide.cool/1.0 (https://tide.cool)"}) as client:
        for cat in cats:
            try:
                r = await client.get("https://commons.wikimedia.org/w/api.php", params={"action": "query", "format": "json", "generator": "categorymembers", "gcmtitle": cat,
                                                                                      "gcmtype": "file", "gcmlimit": 50, "prop": "imageinfo|categories|coordinates", "cllimit": "max", "colimit": "max",
                                                                                      "iiprop": "url|extmetadata|mime|size", "iiurlwidth": 1600})
                pages = ((r.json().get("query") or {}).get("pages") or {}).values()
            except (httpx.HTTPError, ValueError):
                continue
            for pg in pages:
                info = (pg.get("imageinfo") or [{}])[0]
                meta = info.get("extmetadata") or {}
                cats_ = " ".join(c["title"] for c in pg.get("categories") or [])
                if info.get("mime") != "image/jpeg" or (info.get("width") or 0) < 1200 or (info.get("width") or 0) < (info.get("height") or 1) * 1.2 \
                        or pg["title"] in seen or NOT_ADULT_SAFE.search(cats_ + pg["title"]) or not re.search(keep, pg["title"]) or re.search(drop, pg["title"]):
                    continue
                seen.add(pg["title"])
                items.append({"url": info.get("thumburl") or info.get("url"), "title": pg["title"].removeprefix("File:").rsplit(".", 1)[0].replace("_", " "),
                              "artist": strip_html((meta.get("Artist") or {}).get("value", ""))[:120] or None, "license": (meta.get("LicenseShortName") or {}).get("value"),
                              "page": info.get("descriptionurl"), "_co": (pg.get("coordinates") or [None])[0],
                              "_cats": [c["title"].removeprefix("Category:") for c in pg.get("categories") or []] + [cat.removeprefix("Category:")]})
    names = {n for x in items for n in x["_cats"]}
    by_name = {}
    async for b in db.beaches.find({"name": {"$in": list(names)}, "naturist": {"$ne": True}}, {"_id": 0, "slug": 1, "name": 1, "views": 1}):
        if b["name"] not in by_name or (b.get("views") or 0) > (by_name[b["name"]].get("views") or 0):
            by_name[b["name"]] = b
    for x in items:
        co, b = x.pop("_co"), None
        if co:
            d = 0.08
            near = await db.beaches.find({"lat": {"$gte": co["lat"] - d, "$lte": co["lat"] + d}, "lon": {"$gte": co["lon"] - d * 2, "$lte": co["lon"] + d * 2},
                                          "naturist": {"$ne": True}}, {"_id": 0, "slug": 1, "name": 1, "lat": 1, "lon": 1, "unnamed": 1}).to_list(300)
            near = [(km_between((co["lat"], co["lon"]), (n["lat"], n["lon"])) + (3 if n.get("unnamed") else 0), n) for n in near]
            b = min(near, key=lambda t: t[0])[1] if near else None
        b = b or next((by_name[n] for n in x["_cats"] if n in by_name), None)
        x.pop("_cats")
        if b:
            x.update(slug=b["slug"], beach=b["name"])
    items = [x for x in items if x.get("slug")] or items
    random.Random(7).shuffle(items)
    data = {"items": items[:40]}
    if items:
        GALLERIES[cache_id] = (time.time(), data)
        await db.cache.update_one({"_id": cache_id}, {"$set": {"data": data, "at": time.time()}}, upsert=True)
    return data


GALLERIES: dict = {}


@api.get("/huge-waves")
async def huge_waves():
    return await commons_gallery("huge-waves-v2", HUGE_WAVE_CATS, r"(?i)^File:.*(wave|swell|storm|nazar|maverick|jaws|breaker|vague|onda|\bola)", r"(?i)lifesav|beach\b|calm")


SURF_CATS = ("Category:Surfing in Hawaii", "Category:Surfing in Australia", "Category:Surfing in California", "Category:Surfing in Portugal",
             "Category:Surfing in France", "Category:Surfing in Indonesia", "Category:Surfing in South Africa", "Category:Big wave surfing")


@api.get("/surf-images")
async def surf_images():
    return await commons_gallery("surf-images-v2", SURF_CATS, r"(?i)surf|wave|board", r"(?i)shop|museum|sign|logo|map|poster|results|portrait|nipper|junior|club")

WATER_LEAGUE: dict = {}


@api.get("/water-league")
async def water_league(kind: str = Query(default="ratings", pattern="^(ratings|spills|clean)$")):
    hit = WATER_LEAGUE.get(kind)
    if hit and hit[0] > time.time() - 1800:
        return hit[1]
    if kind == "clean":
        data = await clean_league()
    elif kind == "spills":
        data = (await db.cache.find_one({"_id": "spill-league"}) or {}).get("data") or {"items": [], "pending": True}
    else:
        poor = await db.bathing_waters.find({"cls": "Poor"}).to_list(2000)
        for d in poor:
            d["poor_years"] = sum(1 for _, c in d.get("hist") or [] if c == "Poor")
            d["spilling"] = await db.overflows.count_documents({**near_box(d["lat"], d["lon"], SPILL_KM), "status": 1}) if d.get("country") in ("Scotland", "Northern Ireland") else 0
        poor.sort(key=lambda d: (not (d.get("advice") or d["spilling"]), -d["poor_years"], random.Random(d["_id"]).random()))
        items, per = [], {}
        for d in poor:
            if len(items) == 20:
                break
            if per.get(d.get("country"), 0) >= 3:
                continue
            b = await tide_beach_near(d["lat"], d["lon"])
            if not b:
                continue
            per[d.get("country")] = per.get(d.get("country"), 0) + 1
            nm = d["name"] if not d["name"].isupper() else d["name"].title()
            items.append({"name": nm, "beach": None if b.get("unnamed") else b["name"], "country": d.get("country"), "year": d.get("year"), "poor_years": d["poor_years"],
                          "advice": d.get("advice"), "spilling": d["spilling"], "source": d.get("source"), "url": d.get("url"), "slug": b["slug"]})
        data = {"items": items[:20], "total_poor": len(poor)}
    WATER_LEAGUE[kind] = (time.time(), data)
    return data


async def run_quietly(coro) -> None:
    try:
        await coro
    except Exception as exc:
        logger.warning("background job %s failed: %s", getattr(coro, "__name__", coro), exc)


async def take_lead() -> bool:
    now = time.time()
    try:
        await db.cache.find_one_and_update({"_id": "bg-leader", "$or": [{"owner": INSTANCE}, {"until": {"$lt": now}}]},
                                           {"$set": {"owner": INSTANCE, "until": now + 120}}, upsert=True)
        return True
    except DuplicateKeyError:
        return False


async def keep_lead() -> None:
    while True:
        await asyncio.sleep(45)
        with suppress(Exception):
            if not await take_lead():
                logger.warning("background leader lease lost to another server")


async def run_lead_check() -> bool:
    try:
        return await take_lead()
    except Exception as exc:
        logger.info("leader check: %s", exc)
        return False


async def background_work() -> None:
    # only one server copy runs background jobs, one job at a time, so alerts aren't doubled and pages stay fast
    await asyncio.sleep(30)
    while not await run_lead_check():
        await asyncio.sleep(60)
    logger.info("this server runs the background jobs (%s)", INSTANCE[:8])
    spawn(keep_lead())
    spawn(surf_alert_loop())
    spawn(insights_email_loop())
    await asyncio.sleep(30)
    for loop in (fill_town_slugs, hide_non_beaches, restore_inland, tide_check_sweep, water_sync, indexnow_sync, refresh_sea_grid):
        spawn(run_quietly(loop()))
        await asyncio.sleep(20)
    for job in (fix_country_names, mark_duplicate_beaches, missing_country_beaches_once, seed_zimbabwe_beaches, fix_areas,
                tag_naturist_names, secret_story_sweep, recheck_stories, indexnow_recrawl, backfill_beach_photos, seed_famous_beaches):
        await run_quietly(job())
        await asyncio.sleep(5)


@app.on_event("startup")
async def startup():
    spawn(payments.sync_catalog_on_startup())
    await db.beaches_hidden.create_index([("lat", 1), ("lon", 1)])
    app.state.index_task = asyncio.create_task(ensure_indexes())
    try:
        await seed_samples()
    except Exception as exc:
        logger.error("seed failed: %s", exc)
    app.state.beach_task = asyncio.create_task(background_work())
    try:
        await remove_qa_accounts()
    except Exception as exc:
        logger.error("QA account removal failed: %s", exc)


@app.on_event("shutdown")
async def shutdown_db_client():
    app.state.beach_task.cancel()
    app.state.index_task.cancel()
    with suppress(asyncio.CancelledError):
        await app.state.index_task
    client.close()
    health_client.close()
