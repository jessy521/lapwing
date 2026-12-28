import { beforeEach, describe, expect, it, vi } from 'vitest'
import { generator, multiply, sessionKey } from './cpace'
import { b64ud, b64ue, hex, hkdf, hmacSha256, rawPub, seal } from './e2ee'

const te = new TextEncoder()
type Msg = Record<string, string>

/** The computer's half (paircode.py), behind a stand-in for the server's relay. */
const computer = { secret: '71936', last: { t: 'link' } as Msg, silent: false, link: '' }
let replies: Msg[] = []
let key: Uint8Array = new Uint8Array()
const heard: Msg[] = []

const tag = async (k: Uint8Array, who: string) => b64ue(await hmacSha256(await hkdf(k, 'pair code confirm'), te.encode(who)))

vi.mock('./api', () => ({
  claimPairing: vi.fn(),
  pairingCode: {
    start: async (room: string, m: Msg) => {
      heard.push({ room, ...m })
      if (computer.silent) return { id: 'c' }
      const own = (await crypto.subtle.generateKey({ name: 'X25519' }, false, ['deriveBits'])) as CryptoKeyPair
      const sid = b64ud(m.sid)
      const g = await generator(te.encode(computer.secret), te.encode(`lapwing pair code v1|${room}`), sid)
      const yb = await multiply(own.privateKey, g)
      const ya = b64ud(m.y)
      key = await sessionKey(sid, await multiply(own.privateKey, ya), ya, te.encode(m.name), yb, new Uint8Array())
      replies.push({ t: 'answer', y: b64ue(yb), tag: await tag(key, 'computer') })
      return { id: 'c' }
    },
    say: async (_id: string, m: Msg) => {
      heard.push(m)
      expect(m.tag).toBe(await tag(key, 'browser'))
      if (computer.last.t !== 'link') replies.push(computer.last)
      else {
        const box = await seal(await hkdf(key, 'pair code link'), te.encode(computer.link), te.encode('link'))
        replies.push({ t: 'link', box: b64ue(box) })
      }
    },
    wait: async (_id: string, after: number) => {
      await new Promise((r) => setTimeout(r, 1))
      return { msgs: replies.slice(after) }
    },
  },
}))
vi.mock('./store', () => ({ identity: vi.fn(), saveComputer: vi.fn() }))

const { codeDigits, confirmTag, linkForCode, showCode } = await import('./pairCode')

beforeEach(async () => {
  replies = []
  heard.length = 0
  Object.assign(computer, { last: { t: 'link' }, silent: false })
  const pair = (await crypto.subtle.generateKey({ name: 'X25519' }, false, ['deriveBits'])) as CryptoKeyPair
  const q = new URLSearchParams({ v: '1', u: 'https://lapwing.club', o: 'off-1', t: 'claim-1', x: b64ue(new Uint8Array(16)), k: b64ue(await rawPub(pair.publicKey)), n: 'Home PC' })
  computer.link = `https://lapwing.club/app/pair#${q}`
})

describe('typing a pairing code', () => {
  it('takes digits however they are typed', () => {
    expect(codeDigits(' 4827-1936 ')).toBe('48271936')
    expect(codeDigits('482719367')).toBe('48271936')
    expect(showCode('4827')).toBe('4827')
    expect(showCode('48271')).toBe('4827 1')
  })

  it('derives the same proofs and link key as the computer (desktop/tests/test_pair_code.py)', async () => {
    const k = Uint8Array.from({ length: 64 }, (_, i) => i)
    expect(hex(await confirmTag(k, 'computer'))).toBe('fcc3ddd6221e3162247a5ba300ba3fe00f3e2520fbdf90262fb2b71a7977de50')
    expect(hex(await confirmTag(k, 'browser'))).toBe('7da040966861b14a5537e6c7e533d56674296ea1d52c881a4c544c2ffdff9263')
    expect(hex(await hkdf(k, 'pair code link'))).toBe('82d4b62250ed7465596d780ed00319219297e983ca5b67473ce9e75cb1e91efc')
  })

  it('gets the pairing link for the right code, and never sends the secret digits', async () => {
    const asking = vi.fn()
    const link = await linkForCode('48271936', asking)
    expect(link).toMatchObject({ offerId: 'off-1', claimToken: 'claim-1', laptopName: 'Home PC' })
    expect(asking).toHaveBeenCalledOnce()
    expect(heard[0].room).toBe('482')
    expect(Object.keys(heard[0]).sort()).toEqual(['name', 'room', 'sid', 't', 'y'])
  })

  it('says a wrong code is wrong without confirming anything', async () => {
    const asking = vi.fn()
    await expect(linkForCode('48271937', asking)).rejects.toThrow('isn’t right')
    expect(asking).not.toHaveBeenCalled()
    expect(heard).toHaveLength(1)
  })

  it('reports a refusal at the computer', async () => {
    computer.last = { t: 'refused' }
    await expect(linkForCode('48271936', () => {})).rejects.toThrow('didn’t allow')
  })

  it('ignores a link that was changed on the way', async () => {
    computer.last = { t: 'link!', box: b64ue(new Uint8Array(60)) }
    await expect(linkForCode('48271936', () => {})).rejects.toThrow('didn’t check out')
  })

  it('stops when the dialog closes', async () => {
    computer.silent = true
    let closed = false
    setTimeout(() => (closed = true), 20)
    expect(await linkForCode('48271936', () => {}, () => closed)).toBeNull()
  })
})
