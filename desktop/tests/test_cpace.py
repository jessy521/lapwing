"""CPace against the vectors of draft-irtf-cfrg-cpace-14, B.1 (web/src/cpace.test.ts checks the same ones)."""
import pytest
from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey

from deskpilot_agent import cpace

h = bytes.fromhex
SID = h("7e4b4791d6a8ef019b936c79fb7f2c57")
CI = b"oc\x0bB_responder\x0bA_initiator"
YA = X25519PrivateKey.from_private_bytes(h("21b4f4bd9e64ed355c3eb676a28ebedaf6d8f17bdc365995b319097153044080"))
YB = X25519PrivateKey.from_private_bytes(h("848b0779ff415f0af4ea14df9dd1d3c29ac41d836c7808896c4eba19c51ac40a"))
K = h("f97fdfcfff1c983ed6283856a401de3191ca919902b323c5f950c9703df7297a")
ISK = h("a051ee5ee2499d16da3f69f430218b8ea94a18a45b67f9e86495b382c33d14a5"
        "c38cecc0cc834f960e39e0d1bf7d76b9ef5d54eecc5e0f386c97ad12da8c3d5f")


def test_draft_vectors():
    g = cpace.generator(b"Password", CI, SID)
    assert g == h("64e8099e3ea682cfdc5cb665c057ebb514d06bf23ebc9f743b51b82242327074")
    a, b = cpace.multiply(YA, g), cpace.multiply(YB, g)
    assert a == h("1b02dad6dbd29a07b6d28c9e04cb2f184f0734350e32bb7e62ff9dbcfdb63d15")
    assert b == h("20cda5955f82c4931545bcbf40758ce1010d7db4db2a907013d79c7a8fcf957f")
    assert cpace.multiply(YA, b) == cpace.multiply(YB, a) == K
    assert cpace.session_key(SID, K, a, b"ADa", b, b"ADb") == ISK


def test_length_prefix_of_long_parts():
    assert cpace.lv_cat(bytes(127))[:1] == b"\x7f"
    assert cpace.lv_cat(bytes(128))[:2] == b"\x80\x01"


@pytest.mark.parametrize("point", [
    bytes(32), b"\x01" + bytes(31), h("ecffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff7f"),
    h("e0eb7a7c3b41b8ae1656e3faf19fc46ada098deb9c32b1fd866205165f49b800"), bytes(31)])
def test_unusable_points_are_refused(point):
    with pytest.raises(ValueError):
        cpace.multiply(YA, point)
