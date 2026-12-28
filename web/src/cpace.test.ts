import { describe, expect, it } from 'vitest'
import { generator, lvCat, multiply, sessionKey } from './cpace'
import { hex, unhex } from './e2ee'

// draft-irtf-cfrg-cpace-14, B.1 (desktop/tests/test_cpace.py checks the same ones)
const te = new TextEncoder()
const sid = unhex('7e4b4791d6a8ef019b936c79fb7f2c57')
const ci = unhex('6f630b425f726573706f6e6465720b415f696e69746961746f72')
const privateKey = (raw: string) =>
  // PKCS#8 around the raw key: WebCrypto doesn't take raw private keys
  crypto.subtle.importKey('pkcs8', unhex(`302e020100300506032b656e04220420${raw}`), { name: 'X25519' }, false, ['deriveBits'])

describe('CPace', () => {
  it('matches the draft’s vectors', async () => {
    const ya = await privateKey('21b4f4bd9e64ed355c3eb676a28ebedaf6d8f17bdc365995b319097153044080')
    const yb = await privateKey('848b0779ff415f0af4ea14df9dd1d3c29ac41d836c7808896c4eba19c51ac40a')
    const g = await generator(te.encode('Password'), ci, sid)
    expect(hex(g)).toBe('64e8099e3ea682cfdc5cb665c057ebb514d06bf23ebc9f743b51b82242327074')
    const a = await multiply(ya, g)
    const b = await multiply(yb, g)
    expect(hex(a)).toBe('1b02dad6dbd29a07b6d28c9e04cb2f184f0734350e32bb7e62ff9dbcfdb63d15')
    expect(hex(b)).toBe('20cda5955f82c4931545bcbf40758ce1010d7db4db2a907013d79c7a8fcf957f')
    const k = await multiply(ya, b)
    expect(hex(k)).toBe('f97fdfcfff1c983ed6283856a401de3191ca919902b323c5f950c9703df7297a')
    expect(hex(await multiply(yb, a))).toBe(hex(k))
    expect(hex(await sessionKey(sid, k, a, te.encode('ADa'), b, te.encode('ADb')))).toBe(
      'a051ee5ee2499d16da3f69f430218b8ea94a18a45b67f9e86495b382c33d14a5c38cecc0cc834f960e39e0d1bf7d76b9ef5d54eecc5e0f386c97ad12da8c3d5f',
    )
  })

  it('writes long lengths in two bytes', () => {
    expect(hex(lvCat(new Uint8Array(127)).slice(0, 1))).toBe('7f')
    expect(hex(lvCat(new Uint8Array(128)).slice(0, 2))).toBe('8001')
  })

  it('refuses points that would give a known key', async () => {
    const ya = await privateKey('21b4f4bd9e64ed355c3eb676a28ebedaf6d8f17bdc365995b319097153044080')
    for (const p of ['00'.repeat(32), `01${'00'.repeat(31)}`, `ec${'ff'.repeat(30)}7f`]) {
      await expect(multiply(ya, unhex(p))).rejects.toThrow()
    }
  })
})
