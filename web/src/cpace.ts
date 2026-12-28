/**
 * CPace (CPACE-X25519-SHA512, draft-irtf-cfrg-cpace-14): turns a short code both sides know into a strong shared
 * key. Someone in the middle, the server included, gets one guess at the code per exchange and learns nothing to
 * try offline. Used for pairing by code (pairCode.ts). Mirrors desktop/deskpilot_agent/cpace.py exactly; both are
 * tested with the draft's own vectors.
 *
 * Only the generator (Elligator 2) is computed here; the scalar multiplications are WebCrypto's X25519 with that
 * generator as the "public key".
 */
import { concat, x25519Shared } from './e2ee'

const P = 2n ** 255n - 19n
const A = 486662n
const te = new TextEncoder()
const DSI = te.encode('CPace255')
const DSI_ISK = te.encode('CPace255_ISK')
const BLOCK = 128 // SHA-512's input block

const mod = (x: bigint) => ((x % P) + P) % P

function pow(base: bigint, exp: bigint): bigint {
  let out = 1n
  for (let b = mod(base), e = exp; e > 0n; e >>= 1n, b = (b * b) % P) if (e & 1n) out = (out * b) % P
  return out
}

const sha512 = async (b: Uint8Array<ArrayBuffer>) => new Uint8Array(await crypto.subtle.digest('SHA-512', b))

/** Each part with its length in front (LEB128). */
export function lvCat(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  return concat(
    ...parts.flatMap((p) => {
      const len: number[] = []
      let n = p.length
      for (; n >= 0x80; n >>= 7) len.push((n & 0x7f) | 0x80)
      return [new Uint8Array([...len, n]), p]
    }),
  )
}

function elligator2(r: bigint): bigint {
  const v = mod(-A * pow(1n + 2n * r * r, P - 2n))
  const square = pow(v * v * v + A * v * v + v, (P - 1n) / 2n) === 1n
  return square ? v : mod(-v - A)
}

export async function generator(code: Uint8Array, ci: Uint8Array, sid: Uint8Array): Promise<Uint8Array<ArrayBuffer>> {
  const pad = Math.max(0, BLOCK - 1 - lvCat(code).length - lvCat(DSI).length)
  const h = (await sha512(lvCat(DSI, code, new Uint8Array(pad), ci, sid))).slice(0, 32)
  let r = 0n
  for (let i = 31; i >= 0; i--) r = (r << 8n) | BigInt(i === 31 ? h[i] & 0x7f : h[i])
  let x = elligator2(mod(r))
  const out = new Uint8Array(32)
  for (let i = 0; i < 32; i++, x >>= 8n) out[i] = Number(x & 0xffn)
  return out
}

/** X25519(priv, point). Throws for a point that isn't usable (low order: an all-zero result). */
export async function multiply(priv: CryptoKey, point: Uint8Array): Promise<Uint8Array<ArrayBuffer>> {
  if (point.length !== 32) throw new Error('bad point')
  const out = await x25519Shared(priv, point)
  if (out.every((b) => b === 0)) throw new Error('bad point')
  return out
}

/** 64 bytes, the same on both sides only if both used the same code. a started, b answered. */
export const sessionKey = (
  sid: Uint8Array,
  k: Uint8Array,
  ya: Uint8Array,
  ada: Uint8Array,
  yb: Uint8Array,
  adb: Uint8Array,
) => sha512(concat(lvCat(DSI_ISK, sid, k), lvCat(ya, ada), lvCat(yb, adb)))
