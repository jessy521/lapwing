"""CPace (CPACE-X25519-SHA512, draft-irtf-cfrg-cpace-14): turns a short code both sides know into a strong shared
key. Someone in the middle, the server included, gets one guess at the code per exchange and learns nothing to
try offline. Used for pairing by code (see pair.py). web/src/cpace.ts is the same thing; both are tested with the
draft's own vectors.

Only the generator (Elligator 2) is computed here; the scalar multiplications are the X25519 we already use, with
that generator as the "public key". The big-integer steps aren't constant-time: a code lives for minutes, on the
computer that shows it.
"""
from __future__ import annotations

import hashlib

from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey, X25519PublicKey

P = 2**255 - 19
A = 486662
DSI = b"CPace255"
BLOCK = 128  # SHA-512's input block


def lv_cat(*parts: bytes) -> bytes:
    """Each part with its length in front (LEB128)."""
    out = b""
    for p in parts:
        n = len(p)
        while n >= 0x80:
            out += bytes([n & 0x7F | 0x80])
            n >>= 7
        out += bytes([n]) + p
    return out


def _elligator2(r: int) -> int:
    v = -A * pow(1 + 2 * r * r, -1, P) % P
    square = pow((v * v * v + A * v * v + v) % P, (P - 1) // 2, P) == 1
    return v if square else (-v - A) % P


def generator(code: bytes, ci: bytes, sid: bytes) -> bytes:
    pad = max(0, BLOCK - 1 - len(lv_cat(code)) - len(lv_cat(DSI)))
    h = hashlib.sha512(lv_cat(DSI, code, bytes(pad), ci, sid)).digest()[:32]
    r = int.from_bytes(h, "little") & (2**255 - 1)
    return _elligator2(r % P).to_bytes(32, "little")


def multiply(private: X25519PrivateKey, point: bytes) -> bytes:
    """X25519(private, point). Raises ValueError for a point that isn't usable (low order: an all-zero result)."""
    if len(point) != 32:
        raise ValueError("bad point")
    return private.exchange(X25519PublicKey.from_public_bytes(point))


def session_key(sid: bytes, k: bytes, ya: bytes, ada: bytes, yb: bytes, adb: bytes) -> bytes:
    """64 bytes, the same on both sides only if both used the same code. a started, b answered."""
    return hashlib.sha512(lv_cat(DSI + b"_ISK", sid, k) + lv_cat(ya, ada) + lv_cat(yb, adb)).digest()
