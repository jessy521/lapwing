"""Pairing by a short code typed in the browser, next to the link and QR code (pair.py).

The code is three digits from the server (they lead a browser to this offer) and five made here that the server
never sees. The browser and this computer run CPace (cpace.py) over those five through the server's relay, so
the server, or anyone else in the middle, gets one guess per exchange, and this computer stops after MAX_TRIES.
Once the browser has proved it knows the code, whoever is at the computer is asked to allow it; then it gets the
ordinary pairing link, encrypted with the exchanged key, and pairs as if it had opened that link.

Messages (web/src/pairCode.ts is the other side):
  browser  → {t: "start", sid, y, name}
  computer → {t: "answer", y, tag}      or {t: "spent"}
  browser  → {t: "confirm", tag}
  computer → {t: "link", box}           or {t: "refused"}
"""
from __future__ import annotations

import asyncio
import hashlib
import hmac
import logging
import os
import secrets
import threading
from collections.abc import Awaitable, Callable

import httpx
from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey

from . import cpace, e2ee

log = logging.getLogger(__name__)

MAX_TRIES = 5
SECRET_DIGITS = 5
CONTEXT = b"lapwing pair code v1|"

Allow = Callable[[str, str], Awaitable[bool]]  # (browser's name, account it's signed in with)


class Refused(Exception):
    """The person at the computer said no."""


def new_secret() -> str:
    return f"{secrets.randbelow(10 ** SECRET_DIGITS):0{SECRET_DIGITS}d}"


def tag(key: bytes, who: str) -> bytes:
    """Proof of having the exchanged key, i.e. of having used the right code."""
    return hmac.new(e2ee.hkdf(key, "pair code confirm"), who.encode(), hashlib.sha256).digest()


def box_key(key: bytes) -> bytes:
    return e2ee.hkdf(key, "pair code link")


def answer(room: str, secret: str, msg: dict) -> tuple[bytes, dict, str]:
    """The computer's half of the exchange: (key, the answer to send, the browser's name)."""
    sid, ya = e2ee.b64ud(str(msg["sid"])), e2ee.b64ud(str(msg["y"]))
    raw_name = str(msg.get("name") or "")
    if len(sid) != 16 or len(raw_name) > 200:
        raise ValueError("bad start")
    own = X25519PrivateKey.generate()
    g = cpace.generator(secret.encode(), CONTEXT + room.encode(), sid)
    yb = cpace.multiply(own, g)
    key = cpace.session_key(sid, cpace.multiply(own, ya), ya, raw_name.encode(), yb, b"")
    # printable, one line: it's shown in the question at this computer
    name = " ".join("".join(c if c.isprintable() else " " for c in raw_name).split())[:60] or "A browser"
    return key, {"t": "answer", "y": e2ee.b64ue(yb), "tag": e2ee.b64ue(tag(key, "computer"))}, name


async def serve(http: httpx.AsyncClient, offer_url: str, token: str, room: str, secret: str, link: str,
                allow: Allow, on_spent: Callable[[], None]) -> None:
    """Answers browsers that typed the code until one has the link, the code is spent or the offer is gone.
    Raises Refused when the person at the computer says no."""
    headers = {"Authorization": f"Bearer {token}"}
    seen = tries = 0
    keys: dict[str, tuple[bytes, str]] = {}

    async def reply(conv: str, msg: dict) -> None:
        r = await http.post(f"{offer_url}/code/{conv}", json={"msg": msg}, headers=headers)
        if r.status_code >= 500:
            r.raise_for_status()

    async def handle(conv: str, account: str, msg: dict) -> bool:
        nonlocal tries
        if msg.get("t") == "start":
            if tries >= MAX_TRIES:
                await reply(conv, {"t": "spent"})
                return False
            tries += 1  # counted before answering: the answer is what lets a guess be checked
            key, out, name = answer(room, secret, msg)
            keys[conv] = (key, name)
            await reply(conv, out)
            if tries == MAX_TRIES:
                on_spent()
        elif msg.get("t") == "confirm" and conv in keys:
            key, name = keys.pop(conv)  # one confirmation each
            if not hmac.compare_digest(e2ee.b64ud(str(msg.get("tag") or "")), tag(key, "browser")):
                return False
            if not await allow(name, account):
                await reply(conv, {"t": "refused"})
                raise Refused(name)
            await reply(conv, {"t": "link", "box": e2ee.b64ue(e2ee.seal(box_key(key), link.encode(), b"link"))})
            return True
        return False

    while True:
        try:
            r = await http.get(f"{offer_url}/code", params={"after": seen}, headers=headers)
            if r.status_code == 404:
                return  # claimed or expired; the poll in pair.py says which
            r.raise_for_status()
            msgs = r.json()["msgs"]
        except (httpx.HTTPError, ValueError, KeyError) as e:
            log.info("pairing code: %s", e.__class__.__name__)
            await asyncio.sleep(2)
            continue
        for m in msgs:
            seen += 1
            try:
                if await handle(str(m["conv"]), str(m.get("account") or "")[:200], m["msg"]):
                    return
            except (ValueError, KeyError, TypeError, AttributeError, httpx.HTTPError) as e:
                log.info("pairing code: ignored a message (%s)", e.__class__.__name__)


async def ask_on_stdin() -> bool:
    """Waits for "yes" on stdin (the panel, the tray window or a person in the terminal); a closed stdin is a no.
    Reads the descriptor from a daemon thread, so an answer that never comes can't hold up the exit."""
    loop = asyncio.get_running_loop()
    got: asyncio.Future[bool] = loop.create_future()

    def finish(ok: bool) -> None:
        if not got.done():
            got.set_result(ok)

    def read() -> None:
        try:
            line = os.read(0, 1024).decode(errors="replace").strip().lower()
        except OSError:
            line = ""
        try:
            loop.call_soon_threadsafe(finish, line in ("y", "yes"))
        except RuntimeError:
            pass  # pairing ended meanwhile

    threading.Thread(target=read, daemon=True).start()
    return await got
