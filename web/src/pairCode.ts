/**
 * Pairing by the short code Lapwing shows on the computer: three digits that lead to it through the server, and
 * five the server never sees. The two sides run CPace (cpace.ts) over those five, so a wrong code, or a server in
 * the middle, gets one guess per exchange. Then someone at the computer allows this browser, and it gets the
 * ordinary pairing link, encrypted with the exchanged key.
 * The other side is desktop/deskpilot_agent/paircode.py, where the messages are listed.
 */
import { pairingCode } from './api'
import { generator, multiply, sessionKey } from './cpace'
import { b64ud, b64ue, hkdf, hmacSha256, unseal } from './e2ee'
import { browserName, type PairingLink, parsePairing } from './pair'

const te = new TextEncoder()
const ROOM = 3
export const CODE_LENGTH = 8
/** The computer answers by itself, so a silence this long means it isn't there. */
const ANSWER_MS = 20_000

export class PairCodeError extends Error {}

/** The digits of what was typed or pasted ("4827 1936"), at most a whole code. */
export const codeDigits = (typed: string) => typed.replace(/\D/g, '').slice(0, CODE_LENGTH)

/** As the computer shows it: two groups of four. */
export const showCode = (digits: string) => (digits.length > 4 ? `${digits.slice(0, 4)} ${digits.slice(4)}` : digits)

/** Proof of having the exchanged key, i.e. of having used the right code. */
export const confirmTag = async (key: Uint8Array, who: string) => hmacSha256(await hkdf(key, 'pair code confirm'), te.encode(who))
const equal = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i])

interface Reply {
  t: string
  y?: string
  tag?: string
  box?: string
}

const WRONG = 'That code isn’t right. Check it on the computer and type it again.'

/** Exchanges a typed code for the computer's pairing link. `onAsking` is called once the code was right and the
 * computer is asking whether to allow this browser. Stops (with null) soon after `stopped()` turns true. */
export async function linkForCode(
  digits: string,
  onAsking: () => void,
  stopped: () => boolean = () => false,
): Promise<PairingLink | null> {
  const room = digits.slice(0, ROOM)
  const name = browserName()
  const sid = crypto.getRandomValues(new Uint8Array(16))
  const own = (await crypto.subtle.generateKey({ name: 'X25519' }, false, ['deriveBits'])) as CryptoKeyPair
  const g = await generator(te.encode(digits.slice(ROOM)), te.encode(`lapwing pair code v1|${room}`), sid)
  const ya = await multiply(own.privateKey, g)
  const { id } = await pairingCode.start(room, { t: 'start', sid: b64ue(sid), y: b64ue(ya), name })

  let seen = 0
  const next = async (until: number): Promise<Reply | null> => {
    while (!stopped() && Date.now() < until) {
      const { msgs } = await pairingCode.wait(id, seen)
      if (msgs.length) {
        seen++
        return msgs[0] as Reply
      }
    }
    return null
  }

  const answer = await Promise.race([next(Date.now() + ANSWER_MS), new Promise<null>((r) => setTimeout(r, ANSWER_MS, null))])
  if (stopped()) return null
  if (!answer) throw new PairCodeError('The computer didn’t answer. Check that Lapwing there is still showing this code.')
  if (answer.t === 'spent') throw new PairCodeError('That code was tried too many times. Make a new one on the computer.')
  let key: Uint8Array
  try {
    const yb = b64ud(answer.y ?? '')
    key = await sessionKey(sid, await multiply(own.privateKey, yb), ya, te.encode(name), yb, new Uint8Array())
    if (!equal(b64ud(answer.tag ?? ''), await confirmTag(key, 'computer'))) throw new Error('wrong')
  } catch {
    throw new PairCodeError(WRONG)
  }

  await pairingCode.say(id, { t: 'confirm', tag: b64ue(await confirmTag(key, 'browser')) })
  onAsking()
  const last = await next(Infinity) // until the code expires: the server says so
  if (!last) return null
  if (last.t === 'refused') throw new PairCodeError('The computer didn’t allow this browser.')
  const box = await unseal(await hkdf(key, 'pair code link'), b64ud(last.box ?? ''), te.encode('link')).catch(() => null)
  const link = box && parsePairing(new TextDecoder().decode(box))
  if (!link) throw new PairCodeError('The computer’s answer didn’t check out, so nothing was paired.')
  return link
}
