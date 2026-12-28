import { useEffect, useRef, useState } from 'react'
import { usePhone } from './device'
import { Dialog } from './Dialog'
import { parsePairing, pairWith, scannedPairing } from './pair'
import { CODE_LENGTH, codeDigits, linkForCode, showCode } from './pairCode'

type Detector = new (o: object) => { detect(v: HTMLVideoElement): Promise<{ rawValue: string }[]> }

/** Pair this browser with a computer: type the short code its Lapwing panel shows, or use that panel's link or QR
 * code. */
export function PairDialog({ onClose }: { onClose: () => void }) {
  const [pasted, setPasted] = useState('')
  const [error, setError] = useState('')
  const [camera, setCamera] = useState(false)
  // typing a code: checking it, then waiting for someone at the computer to allow this browser
  const [step, setStep] = useState<'type' | 'checking' | 'asking' | 'done'>('type')
  const [code, setCode] = useState('')
  const [codeError, setCodeError] = useState('')
  const [paired, setPaired] = useState('')
  const closed = useRef(false)
  useEffect(() => {
    closed.current = false
    return () => {
      closed.current = true
    }
  }, [])
  const phone = usePhone()
  const canScan = !!navigator.mediaDevices?.getUserMedia

  async function submitCode() {
    setCodeError('')
    setStep('checking')
    try {
      const link = await linkForCode(code, () => !closed.current && setStep('asking'), () => closed.current)
      if (!link) return
      const { name } = await pairWith(link)
      setPaired(name)
      setStep('done')
    } catch (e) {
      setCodeError((e as Error).message)
      setStep('type')
    }
  }

  function submit() {
    const raw = pasted.trim()
    if (!parsePairing(raw) || !raw.includes('#')) {
      setError('That isn’t a whole pairing link. Copy it again with Copy link in Lapwing on the computer.')
      return
    }
    // the pair page reads the fragment once and clears it from the address bar
    history.pushState(null, '', `/app/pair${raw.slice(raw.indexOf('#'))}`)
    location.reload()
  }

  // the list reads this browser's keys when the page loads
  const openComputers = () => {
    history.replaceState(null, '', '/app/')
    location.reload()
  }

  if (step === 'done') {
    return (
      <Dialog title={`${paired} is paired`} onClose={openComputers}>
        <p className="muted">This browser can now reach it, end-to-end encrypted, with the access chosen on the computer.</p>
        <div className="actions">
          <button className="primary" onClick={openComputers}>
            Open my computers
          </button>
        </div>
      </Dialog>
    )
  }
  if (step === 'asking') {
    return (
      <Dialog title="Now allow it on the computer" onClose={onClose}>
        <p className="muted" role="status">
          The code is right. Lapwing on the computer is asking whether to let this browser in: choose <strong>Allow</strong> there.
        </p>
        <div className="actions">
          <button onClick={onClose}>Cancel</button>
        </div>
      </Dialog>
    )
  }

  return (
    <Dialog title="Pair a computer" onClose={onClose}>
      <ol className="steps">
        <li>
          On the computer, open <strong>Lapwing</strong> → <strong>Devices</strong> → <strong>Pair a browser…</strong> and choose
          what this browser may do.
        </li>
        <li>Type the 8 digits it shows.</li>
      </ol>
      <form
        className="paste code-entry"
        onSubmit={(e) => {
          e.preventDefault()
          if (code.length === CODE_LENGTH && step === 'type') void submitCode()
        }}
      >
        <input
          type="text"
          inputMode="numeric"
          autoComplete="off"
          aria-label="Pairing code"
          aria-describedby={codeError ? 'code-error' : undefined}
          placeholder="0000 0000"
          value={showCode(code)}
          readOnly={step === 'checking'}
          onChange={(e) => {
            setCode(codeDigits(e.target.value))
            setCodeError('')
          }}
        />
        <button className="primary" disabled={code.length < CODE_LENGTH || step === 'checking'}>
          {step === 'checking' ? 'Checking…' : 'Pair'}
        </button>
      </form>
      {codeError && (
        <p className="error small" id="code-error" role="alert">
          {codeError}
        </p>
      )}
      <p className="or">No digits there? {phone ? 'Scan its QR code or use its link.' : 'Use its link.'}</p>
      {phone && canScan && !camera && (
        <button onClick={() => setCamera(true)}>
          Scan the QR code
        </button>
      )}
      {phone && camera && <Scanner />}
      <form
        className="paste"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <input
          type="text"
          aria-label="Pairing link"
          placeholder="Paste the pairing link"
          value={pasted}
          onChange={(e) => {
            setPasted(e.target.value)
            setError('')
          }}
        />
        <button disabled={!pasted.trim()}>
          Use link
        </button>
      </form>
      {error && <p className="error small">{error}</p>}
      {phone ? null : camera ? (
        <Scanner />
      ) : (
        canScan && (
          <button className="link" onClick={() => setCamera(true)}>
            Scan its QR code with the camera instead
          </button>
        )
      )}
      <div className="actions">
        <button onClick={onClose}>Close</button>
      </div>
    </Dialog>
  )
}

type Decode = (video: HTMLVideoElement) => Promise<string[]>

/** The browser's own QR reader where it really reads QR codes (Chrome and Edge on Mac, Android), else the bundled
 * one (Windows, Firefox, Safari), loaded only now. */
async function qrDecoder(): Promise<Decode> {
  const D = (globalThis as { BarcodeDetector?: Detector & { getSupportedFormats?: () => Promise<string[]> } }).BarcodeDetector
  const formats = D?.getSupportedFormats ? await D.getSupportedFormats().catch(() => [] as string[]) : []
  if (D && formats.includes('qr_code')) {
    const detector = new D({ formats: ['qr_code'] })
    return async (v) => (await detector.detect(v).catch(() => [])).map((c) => c.rawValue)
  }
  const { default: jsQR } = await import('jsqr')
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  return async (v) => {
    if (!ctx || !v.videoWidth) return []
    // at most 960 px wide: plenty for a code on a screen, and quick to scan
    const scale = Math.min(1, 960 / v.videoWidth)
    canvas.width = Math.round(v.videoWidth * scale)
    canvas.height = Math.round(v.videoHeight * scale)
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height)
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
    const found = jsQR(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' })
    return found ? [found.data] : []
  }
}

/** Reads the pairing QR from the computer's screen with this computer's camera. */
function Scanner() {
  const video = useRef<HTMLVideoElement>(null)
  const [msg, setMsg] = useState('Starting the camera…')

  useEffect(() => {
    let stream: MediaStream | undefined
    let timer: ReturnType<typeof setInterval> | undefined
    let stopped = false
    let busy = false
    Promise.all([
      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } }),
      qrDecoder(),
    ])
      .then(([s, decode]) => {
        stream = s
        if (stopped || !video.current) return
        video.current.srcObject = s
        void video.current.play()
        setMsg('Point the camera at the code on the computer’s screen. Closer is better.')
        timer = setInterval(async () => {
          if (busy || !video.current) return
          busy = true
          try {
            for (const raw of await decode(video.current)) {
              const fields = scannedPairing(raw, location.origin)
              if (fields) {
                clearInterval(timer)
                setMsg('Found it. Pairing…')
                // the pair page reads the fragment once and clears it from the address bar
                history.pushState(null, '', `/app/pair${fields}`)
                location.reload()
                return
              }
              setMsg(
                raw.startsWith('lapwing://')
                  ? 'That\u2019s a different kind of code. On the computer choose Devices \u2192 Pair a browser\u2026 and scan that one.'
                  : 'That code isn\u2019t a Lapwing browser pairing code.',
              )
            }
          } finally {
            busy = false
          }
        }, 250)
      })
      .catch(() => setMsg('No camera, or access was refused. Paste the link instead.'))
    return () => {
      stopped = true
      clearInterval(timer)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  return (
    <div className="scanner">
      <video ref={video} muted playsInline />
      <p className="muted small">{msg}</p>
    </div>
  )
}
