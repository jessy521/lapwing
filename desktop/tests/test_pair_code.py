"""Pairing by a typed code (paircode.py) against a small in-memory stand-in for the server's relay."""
import asyncio
import json
import os

import httpx
import pytest
from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey

from deskpilot_agent import cpace, e2ee, pair, paircode, policy
from deskpilot_agent.config import Settings

LAPTOP = X25519PrivateKey.from_private_bytes(bytes(range(1, 33)))
BROWSER = X25519PrivateKey.from_private_bytes(bytes(range(101, 133)))
SID = bytes(range(16))


class Relay:
    """What backend/internal/pairing/codes.go does, and the offer's own poll."""

    def __init__(self, room: str | None = "482"):
        self.room, self.offer, self.claim = room, {}, None
        self.inbox: list[dict] = []
        self.replies: dict[str, asyncio.Queue] = {}

    async def handle(self, r: httpx.Request) -> httpx.Response:
        path = r.url.path
        if path.endswith("/offer"):
            self.offer = json.loads(r.content)
            return httpx.Response(200, json={"offer_id": "off-1", **({"code_room": self.room} if self.room else {})})
        if path.endswith("/off-1"):
            await asyncio.sleep(0.01)
            return httpx.Response(200, json=self.claim or {"status": "open"})
        if path.endswith("/code"):
            await asyncio.sleep(0.01)
            return httpx.Response(200, json={"msgs": self.inbox[int(r.url.params["after"]):]})
        self.replies[path.rsplit("/", 1)[1]].put_nowait(json.loads(r.content)["msg"])
        return httpx.Response(200, json={"ok": True})

    def say(self, conv: str, msg: dict) -> None:
        self.replies.setdefault(conv, asyncio.Queue())
        self.inbox.append({"conv": conv, "account": "me@example.com", "msg": msg})

    async def hear(self, conv: str) -> dict:
        return await asyncio.wait_for(self.replies[conv].get(), 5)


async def browser_types(relay: Relay, conv: str, code: str, name: str = "Chrome on Mac"):
    """The browser's half; returns the key, or None if the computer's proof shows the code was wrong."""
    own = X25519PrivateKey.generate()
    ya = cpace.multiply(own, cpace.generator(code[3:].encode(), paircode.CONTEXT + code[:3].encode(), SID))
    relay.say(conv, {"t": "start", "sid": e2ee.b64ue(SID), "y": e2ee.b64ue(ya), "name": name})
    a = await relay.hear(conv)
    if a["t"] != "answer":
        return a["t"]
    yb = e2ee.b64ud(a["y"])
    key = cpace.session_key(SID, cpace.multiply(own, yb), ya, name.encode(), yb, b"")
    return key if e2ee.b64ud(a["tag"]) == paircode.tag(key, "computer") else None


@pytest.fixture
def world(monkeypatch):
    phones: dict = {}
    monkeypatch.setattr(e2ee, "load_identity", lambda create=True: LAPTOP)
    monkeypatch.setattr(e2ee, "load_phones", lambda: dict(phones))
    monkeypatch.setattr(e2ee, "save_phones", lambda p: (phones.clear(), phones.update(p)))
    monkeypatch.setattr(pair, "device_token", lambda: "device-token")
    monkeypatch.setattr(pair, "laptop_name", lambda: "MacBook Pro")
    return phones


def run(relay: Relay, browser, allow=True):
    """Pairs at the computer while `browser(codes)` plays the other side. Returns (paired or error, codes, asked)."""
    codes, asked = [], []

    async def allowed(name, account):
        asked.append((name, account))
        return allow

    async def main():
        http = httpx.AsyncClient(transport=httpx.MockTransport(relay.handle))
        settings = Settings(server_url="https://lapwing.test", device_id="dev-1")
        shown = asyncio.Event()
        task = asyncio.create_task(pair.pair(settings, lambda *_: shown.set(), http, kind="browser",
                                             rules=policy.presets()["guest"], on_code=codes.append, allow=allowed))
        await shown.wait()
        await browser(codes)
        try:
            return await asyncio.wait_for(task, 5)
        except pair.PairingError as e:
            return e

    return asyncio.run(main()), codes, asked


def test_the_right_code_gets_the_link_after_a_yes_and_pairs(world):
    relay = Relay()

    async def browser(codes):
        code = codes[0]
        assert len(code) == 8 and code.startswith("482")
        key = await browser_types(relay, "c1", code)
        relay.say("c1", {"t": "confirm", "tag": e2ee.b64ue(paircode.tag(key, "browser"))})
        got = await relay.hear("c1")
        link = e2ee.unseal(paircode.box_key(key), e2ee.b64ud(got["box"]), b"link").decode()
        assert link.startswith("https://lapwing.test/app/pair#v=1&")
        fields = httpx.QueryParams(link.split("#")[1])
        pub = e2ee.raw_pub(BROWSER)
        mac = e2ee.claim_mac(e2ee.b64ud(fields["x"]), "off-1", e2ee.b64ud(fields["k"]), pub)
        relay.claim = {"status": "claimed", "device_id": "dev-1",
                       "phone": {"pub": e2ee.b64e(pub), "mac": e2ee.b64e(mac), "name": "Chrome on Mac"}}

    paired, codes, asked = run(relay, browser)
    assert paired.name == "Chrome on Mac" and list(world) == [paired.id]
    assert asked == [("Chrome on Mac", "me@example.com")]
    # the server is told a code is wanted, never the digits made here
    assert relay.offer["code"] is True and codes[0][3:] not in json.dumps(relay.offer)


def test_a_no_at_the_computer_pairs_nothing(world):
    relay = Relay()

    async def browser(codes):
        key = await browser_types(relay, "c1", codes[0])
        relay.say("c1", {"t": "confirm", "tag": e2ee.b64ue(paircode.tag(key, "browser"))})
        assert (await relay.hear("c1")) == {"t": "refused"}

    err, _, asked = run(relay, browser, allow=False)
    assert "didn't allow Chrome on Mac" in str(err) and len(asked) == 1 and not world


def test_wrong_codes_are_never_asked_about_and_run_out(world):
    relay = Relay()

    async def browser(codes):
        right = codes[0]
        wrong = right[:3] + f"{(int(right[3:]) + 1) % 100000:05d}"
        for i in range(paircode.MAX_TRIES):
            assert await browser_types(relay, f"c{i}", wrong) is None
            relay.say(f"c{i}", {"t": "confirm", "tag": e2ee.b64ue(bytes(32))})
        assert await browser_types(relay, "late", right) == "spent"  # even the right one, by then
        assert codes == [right, None]
        relay.claim = {"status": "claimed", "device_id": "dev-1", "phone": {"pub": "", "mac": "", "name": ""}}

    err, _, asked = run(relay, browser)
    assert isinstance(err, pair.PairingError) and not asked and not world


def test_nonsense_messages_are_ignored(world):
    relay = Relay()

    async def browser(codes):
        for i, bad in enumerate(["text", None, {"t": "start"}, {"t": "confirm", "tag": "x"},
                                 {"t": "start", "sid": e2ee.b64ue(SID), "y": e2ee.b64ue(bytes(32)), "name": "zero"}]):
            relay.say(f"bad{i}", bad)
        assert isinstance(await browser_types(relay, "good", codes[0], "Fire\nfox"), bytes)
        relay.claim = {"status": "claimed", "device_id": "dev-1", "phone": {"pub": "", "mac": "", "name": ""}}

    run(relay, browser)


def test_a_server_without_codes_still_gives_the_link(world):
    relay = Relay(room=None)

    async def browser(codes):
        assert codes == []
        relay.claim = {"status": "claimed", "device_id": "dev-1", "phone": {"pub": "", "mac": "", "name": ""}}

    run(relay, browser)


def test_names_are_one_printable_line():
    msg = {"sid": e2ee.b64ue(SID), "name": "Chrome\n\x1b[2J on  Mac",
           "y": e2ee.b64ue(cpace.multiply(BROWSER, cpace.generator(b"1", b"", SID)))}
    assert paircode.answer("482", "00000", msg)[2] == "Chrome [2J on Mac"


@pytest.mark.parametrize(("typed", "expected"), [(b"yes\n", True), (b"Y\r\n", True), (b"no\n", False), (b"", False)])
def test_the_answer_comes_on_stdin(monkeypatch, typed, expected):
    monkeypatch.setattr(paircode.os, "read", lambda fd, n: typed if fd == 0 else os.read(fd, n))
    assert asyncio.run(paircode.ask_on_stdin()) is expected


def test_proofs_and_link_key_match_the_browsers():
    """The same values as web/src/pairCode.test.ts."""
    k = bytes(range(64))
    assert paircode.tag(k, "computer").hex() == "fcc3ddd6221e3162247a5ba300ba3fe00f3e2520fbdf90262fb2b71a7977de50"
    assert paircode.tag(k, "browser").hex() == "7da040966861b14a5537e6c7e533d56674296ea1d52c881a4c544c2ffdff9263"
    assert paircode.box_key(k).hex() == "82d4b62250ed7465596d780ed00319219297e983ca5b67473ce9e75cb1e91efc"
