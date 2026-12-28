import { Icon } from './icons'

/** Where the installers are; the marketing site is the same address without /app. */
const SETUP = `${(import.meta.env.DEV && import.meta.env.VITE_LAPWING_SERVER) || ''}/#download`

/** No computers on the account yet: what to do, in order. Lapwing runs on the computer you want to reach; this
 * browser only needs pairing with it. */
export function FirstRun({ onPair }: { onPair: () => void }) {
  return (
    <section className="first-run" aria-labelledby="first-run-title">
      <h2 id="first-run-title">Add your first computer</h2>
      <ol>
        <li>
          <strong>Install Lapwing on the computer you want to reach</strong>
          <p>A Mac with an M1 chip or newer, or a Windows 10 or 11 PC. On that computer, open lapwing.club and choose Set up.</p>
          <a href={SETUP} target="_blank" rel="noreferrer">
            Get Lapwing for Mac or Windows
          </a>
        </li>
        <li>
          <strong>Show its pairing code</strong>
          <p>In Lapwing on that computer, choose Devices, then Pair a browser.</p>
        </li>
        <li>
          <strong>Pair this browser</strong>
          <p>Type the code here, then choose Allow on the computer. It then stays on your list.</p>
          <button className="primary" onClick={onPair}>
            <Icon name="qr" size={18} />
            Pair a computer
          </button>
        </li>
      </ol>
    </section>
  )
}
