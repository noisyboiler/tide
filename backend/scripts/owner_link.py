import asyncio
import os
import sys
from pathlib import Path

from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient

load_dotenv(Path(__file__).resolve().parent.parent / ".env")


async def main() -> None:
    db = AsyncIOMotorClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
    doc = await db.cache.find_one({"_id": "owner-insights-token"})
    if not doc:
        sys.exit("No owner token yet. Start the backend once, open /owner and tap 'email the owner link' (it creates the token), then run this again.")
    site = sys.argv[1].rstrip("/") if len(sys.argv) > 1 else "http://localhost:3000"
    print(f"{site}/owner?token={doc['token']}")


asyncio.run(main())
