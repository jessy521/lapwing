"""Pair this laptop with a phone or a browser via a QR code or link (see e2ee.py for why this is safe
against the backend).

  lapwing pair           → shows a code to type at lapwing.club, and a link (with its QR code) to open instead
  lapwing pair --json    → the same as JSON lines, for the Windows tray's own window
  lapwing pair --phone   → a code for the Lapwing phone app instead

Used for the first phone (which also puts this laptop on that phone's account) and for adding more phones.
A browser offer (kind="browser") gives a https link to the web app instead of a lapwing:// one, with the
secret and the laptop's key in the fragment (never sent to the server). Browsers are added next to phones;
the rules chosen at the computer are in force before the browser can connect. A browser can also get that link
by typing a short code (paircode.py).
"""
from __future__ import annotations

import asyncio
import hashlib
import hmac
import logging
import os
import platform
import socket
import time
from collections.abc import Callable
from urllib.parse import quote, urlencode

import httpx

from . import e2ee, paircode
from .config import Settings, device_token, set_secret

log = logging.getLogger(__name__)


class PairingError(Exception):
    pass


def _sha(s: str) -> str:
    return hashlib.sha256(s.encode()).hexdigest()


def laptop_name() -> str:
    name = socket.gethostname().removesuffix(".local")
    if platform.system() == "Darwin":
        try:
            import subprocess

            out = subprocess.run(["scutil", "--get", "ComputerName"], capture_output=True, text=True, timeout=3)
            name = out.stdout.strip() or name
        except (OSError, subprocess.SubprocessError):
            pass
    return name[:60]


def pairing_link(kind: str, server: str, offer_id: str, claim_token: str, secret: bytes, laptop_pub: bytes,
                 name: str) -> str:
    """What the QR code shows. Phones: lapwing://pair?…; browsers: <server>/app/pair#… (the fragment stays in
    the browser, so the secret and key never reach the server)."""
    fields = urlencode({"v": 1, "u": server, "o": offer_id, "t": claim_token, "x": e2ee.b64ue(secret),
                        "k": e2ee.b64ue(laptop_pub), "n": name}, quote_via=quote)
    return f"{server}/app/pair#{fields}" if kind == "browser" else f"lapwing://pair?{fields}"


async def pair(settings: Settings, on_qr: Callable[[str, float], None],
               http: httpx.AsyncClient | None = None, *, kind: str = "phone", rules=None,
               on_code: Callable[[str | None], None] | None = None,
               allow: paircode.Allow | None = None) -> e2ee.Phone:
    """Show a QR (via on_qr(url, expires_at)) and wait until a phone or browser claims it. Returns the new
    client. `rules` (a policy.Policy) are set for it as soon as it's paired.

    With `on_code` and `allow`, a browser can also type a code: on_code(code) comes before on_qr (not at all if the
    server has none to give), on_code(None) when it was tried too often, and allow(browser, account) asks the
    person here before that browser gets in."""
    if kind not in ("phone", "browser"):
        raise ValueError(f"unknown kind {kind!r}")
    identity = e2ee.load_identity()
    laptop_pub = e2ee.raw_pub(identity)
    claim_token = e2ee.b64ue(os.urandom(18))
    secret = os.urandom(16)
    existing = device_token() if settings.device_id else None
    new_token = None if existing else e2ee.b64ue(os.urandom(32))
    name = laptop_name()
    server = settings.server_url.rstrip("/")

    body = {"token_hash": _sha(claim_token), "name": name, "os": platform.system().lower()}
    by_code = kind == "browser" and on_code is not None and allow is not None
    if by_code:
        body["code"] = True
    headers = {}
    if new_token:
        body["device_token_hash"] = _sha(new_token)
    else:
        headers["Authorization"] = f"Bearer {existing}"

    own = http is None
    http = http or httpx.AsyncClient(timeout=40)
    typed: asyncio.Task | None = None
    try:
        r = await http.post(f"{server}/api/pairing/offer", json=body, headers=headers)
        if r.status_code != 200:
            raise PairingError(r.json().get("error", r.text) if r.content else f"HTTP {r.status_code}")
        offer = r.json()
        offer_id = offer["offer_id"]
        # Everything the phone needs. The secret (x) and laptop key (k) never go to the backend.
        url = pairing_link(kind, server, offer_id, claim_token, secret, laptop_pub, name)
        expires = time.time() + 600
        poll_token = new_token or existing
        offer_url = f"{server}/api/pairing/offer/{offer_id}"
        room = str(offer.get("code_room") or "")
        if by_code and room:
            digits = paircode.new_secret()
            on_code(room + digits)
            typed = asyncio.create_task(paircode.serve(http, offer_url, poll_token, room, digits, url, allow,
                                                       lambda: on_code(None)))
        on_qr(url, expires)

        while time.time() < expires:
            poll = asyncio.create_task(http.get(offer_url, headers={"Authorization": f"Bearer {poll_token}"}))
            try:
                if typed is not None:
                    await asyncio.wait({poll, typed}, return_when=asyncio.FIRST_COMPLETED)
                    if typed.done():
                        done, typed = typed, None
                        done.result()  # raises if the browser was refused here
                r = await poll
            finally:
                poll.cancel()
            if r.status_code == 404:
                raise PairingError("the pairing code expired; run pairing again")
            r.raise_for_status()
            res = r.json()
            if res.get("status") == "claimed":
                return _finish(settings, identity, laptop_pub, secret, offer_id, res, new_token, kind, rules)
        raise PairingError("nobody used the code in time; run pairing again")
    except paircode.Refused as e:
        raise PairingError(f"you didn't allow {e}, so nothing was paired") from e
    finally:
        if typed is not None:
            typed.cancel()
        if own:
            await http.aclose()


def _finish(settings: Settings, identity, laptop_pub: bytes, secret: bytes, offer_id: str, res: dict,
            new_token: str | None, kind: str = "phone", rules=None) -> e2ee.Phone:
    p = res["phone"]
    phone_pub, mac = e2ee.b64d(p["pub"]), e2ee.b64d(p["mac"])
    if len(phone_pub) != 32 or not hmac.compare_digest(mac, e2ee.claim_mac(secret, offer_id, laptop_pub, phone_pub)):
        # only something that saw the QR could make this MAC: refuse anything else
        raise PairingError("the phone's proof didn't match — pairing refused (the code may have been tampered with)")
    key = e2ee.pair_key(e2ee.x25519_shared(identity, phone_pub), secret, offer_id, laptop_pub, phone_pub)
    pid = e2ee.phone_id(phone_pub)
    if rules is not None:  # in force before the client is known here, so it never connects with more
        from . import policy

        policy.change(pid, rules, confirm=lambda _why: True)  # chosen at the computer
    # One phone per laptop: pairing a new one replaces the old, whose key is forgotten here, so it can't
    # connect any more (it's told "not paired"). Browsers are kept, and a browser is added next to the rest.
    # A phone can still pair with as many laptops as it likes.
    phones = e2ee.load_phones()
    if kind == "phone":
        old = [ph.name for k, ph in phones.items() if k != pid and ph.kind == "phone"]
        if old:
            log.info("pairing replaced %s", ", ".join(old))
        phones = {k: ph for k, ph in phones.items() if ph.kind != "phone"}
    phones[pid] = e2ee.Phone(id=pid, name=(p.get("name") or ("Browser" if kind == "browser" else "Phone"))[:60],
                             pub=p["pub"], key=e2ee.b64e(key), added=int(time.time()), kind=kind)
    e2ee.save_phones(phones)
    if new_token:  # first phone: this laptop is now on that phone's account
        set_secret("device_token", new_token)
        settings.device_id = res["device_id"]
        settings.save()
    return phones[pid]


# ---- a browser the phone adds (docs/superpowers/specs/2026-12-09-pair-browser-with-phone-design.md) ----

def _intro_fields(p: dict) -> tuple[str, bytes, bytes, str]:
    request = str(p.get("request") or "")
    if not (8 <= len(request) <= 64) or not all(c.isalnum() or c in "-_" for c in request):
        raise PairingError("that browser code isn't valid")
    try:
        pub, secret = e2ee.b64ud(str(p.get("pub") or "")), e2ee.b64ud(str(p.get("secret") or ""))
    except ValueError as e:
        raise PairingError("that browser code isn't valid") from e
    if len(pub) != 32 or len(secret) != 16:
        raise PairingError("that browser code isn't valid")
    name = " ".join(str(p.get("name") or "").split())[:60] or "Browser"
    return request, pub, secret, name


async def add_browser(settings: Settings, phone_id: str, p: dict, http: httpx.AsyncClient | None = None) -> dict:
    """The phone `phone_id` vouches for a browser (its key and the secret from the browser's QR, sent over
    the phone's encrypted channel). Pairs it with a copy of the phone's rules, then answers the browser's
    mailbox with this computer's key and a proof only the secret can make. Returns {name, already};
    raises PairingError with the reason the phone is shown."""
    from . import policy
    from .approvals import audit

    phones = e2ee.load_phones()
    phone = phones.get(phone_id)
    if phone is None or phone.kind != "phone":
        raise PairingError("only the Lapwing phone app can add a browser")
    rules = await asyncio.to_thread(policy.for_phone, phone_id)
    if rules.paused:
        raise PairingError("this phone is paused here; resume it at the computer first")
    request, browser_pub, secret, name = _intro_fields(p)
    identity = e2ee.load_identity()
    laptop_pub = e2ee.raw_pub(identity)
    key = e2ee.pair_key(e2ee.x25519_shared(identity, browser_pub), secret, request, laptop_pub, browser_pub)
    pid = e2ee.phone_id(browser_pub)
    old = phones.get(pid)
    if old is not None and old.kind != "browser":
        raise PairingError("that key belongs to something else paired here")
    already = old is not None
    if already:  # the same browser again (it lost its copy, or asked twice): new key, its rules unchanged
        phones[pid] = e2ee.Phone(**{**old.__dict__, "key": e2ee.b64e(key)})
    else:
        # in force before the browser is known here, so it never connects with more than the phone has
        copy = rules.model_copy(update={"paused": False, "paused_reason": ""})
        await asyncio.to_thread(policy.change, pid, copy, lambda _why: False)
        phones[pid] = e2ee.Phone(id=pid, name=name, pub=e2ee.b64e(browser_pub), key=e2ee.b64e(key),
                                 added=int(time.time()), kind="browser", added_by=phone_id,
                                 added_by_name=phone.name)
    e2ee.save_phones(phones)

    body = {"laptop_pub": e2ee.b64ue(laptop_pub), "name": laptop_name(),
            "mac": e2ee.b64ue(e2ee.intro_mac(secret, request, laptop_pub, browser_pub))}
    server = settings.server_url.rstrip("/")
    own = http is None
    http = http or httpx.AsyncClient(timeout=20)
    try:
        r = await http.post(f"{server}/api/pairing/requests/{request}/answer", json=body,
                            headers={"Authorization": f"Bearer {device_token()}"})
        ok, why = r.status_code == 200, (r.json().get("error") if r.content else "") or f"HTTP {r.status_code}"
    except httpx.HTTPError as e:
        ok, why = False, f"couldn't reach the server ({e.__class__.__name__})"
    finally:
        if own:
            await http.aclose()
    if not ok:
        if not already:  # the browser never learnt of it: take it back
            phones.pop(pid, None)
            e2ee.save_phones(phones)
            await asyncio.to_thread(policy.forget, pid)
        raise PairingError(why)

    audit({"pairing": "browser added by phone", "phone": phone_id, "browser": pid, "name": name,
           "already": already, "preset": rules.preset})
    log.info("browser added by %s: %s", phone.name, name)
    return {"name": name, "already": already}


def forget_pairing(settings: Settings) -> None:
    """This laptop is no longer on an account: forget its phones and device token (its own identity key
    stays, so pairing again is just scanning a new code)."""
    import keyring

    for name in (e2ee.PHONES, "device_token"):
        try:
            keyring.delete_password("deskpilot", name)
        except keyring.errors.PasswordDeleteError:
            pass
    settings.device_id = None
    settings.save()


def first_preset() -> str:
    """What a browser may do unless someone chooses: the first one paired is the owner's own (Trusted); later
    ones start as Guest."""
    return "guest" if any(p.kind != "guest" for p in e2ee.load_phones().values()) else "trusted"


def run_cli(settings: Settings, as_json: bool = False, kind: str = "browser") -> None:
    import json
    import sys

    from . import policy

    rules = policy.presets()[first_preset()] if kind == "browser" else None

    code: str | None = None

    def on_code(c: str | None) -> None:
        nonlocal code
        code = c
        if c is None:
            print(json.dumps({"event": "code_spent"}) if as_json else
                  "\nThe code was typed wrong too often, so it no longer works. Use the link, or run this again.",
                  flush=True)

    async def allow(name: str, account: str) -> bool:
        if as_json:
            print(json.dumps({"event": "ask", "name": name, "account": account}), flush=True)
        else:
            print(f"\nAllow {name}, signed in as {account}, to use this computer? [y/N] ", end="", flush=True)
        return await paircode.ask_on_stdin()

    def show(url: str, expires: float) -> None:
        if as_json:
            print(json.dumps({"event": "qr", "url": url, "code": code, "expires_at": expires}), flush=True)
            return
        try:
            import segno

            segno.make(url, error="m").terminal(compact=True)
        except ImportError:
            pass
        if kind == "browser":
            if code:
                print(f"\nOn the other computer, sign in at {settings.server_url.rstrip('/')}/app, choose Pair a "
                      f"computer and type this code:\n\n    {code[:4]} {code[4:]}\n\nOr use the link instead.")
            print("\nOpen this link in the browser you want to use, or scan the code with your phone's camera. "
                  f"It works once and expires in 10 minutes:\n{url}\n", flush=True)
        else:
            print("\nScan this with the Lapwing app (Pair laptop → Scan). It expires in 10 minutes.")
            print(f"No camera? Paste this link in the app instead:\n{url}\n", flush=True)

    try:
        phone = asyncio.run(pair(settings, show, kind=kind, rules=rules, on_code=on_code, allow=allow))
    except (PairingError, httpx.HTTPError) as e:
        if as_json:
            print(json.dumps({"event": "error", "message": str(e)}), flush=True)
        else:
            print(f"Pairing failed: {e}", file=sys.stderr)
        raise SystemExit(1) from e
    if as_json:
        print(json.dumps({"event": "paired", "phone": phone.name, "phone_id": phone.id}), flush=True)
    else:
        print(f"Paired ✓  {phone.name} can now reach this laptop, end-to-end encrypted.")
