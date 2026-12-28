import { useState, useSyncExternalStore } from 'react'
import { isIOS, isStandalone, isTouch } from './device'
import { Icon } from './icons'
import { install } from './install'

const KEY = 'lapwing.installHintClosed'

/** On an iPhone in Safari: how to get the app's icon and full screen. It comes before pairing on purpose: iOS gives
 * the Home Screen app its own storage, so a computer paired in Safari isn't paired there. On an Android phone or
 * tablet, a button that adds it (same storage there, so the order doesn't matter). */
export function InstallHint() {
  const [closed, setClosed] = useState(() => {
    try {
      return localStorage.getItem(KEY) === '1'
    } catch {
      return false
    }
  })
  const { available } = useSyncExternalStore(install.subscribe, install.get)
  const ios = isIOS()
  if (closed || isStandalone() || !(ios || (available && isTouch()))) return null
  return (
    <aside className="install-hint">
      <button
        className="icon-btn"
        aria-label="Hide this tip"
        onClick={() => {
          setClosed(true)
          try {
            localStorage.setItem(KEY, '1')
          } catch {
            /* fine */
          }
        }}
      >
        <Icon name="close" />
      </button>
      <strong>Put Lapwing on your Home Screen</strong>
      {!ios ? (
        <>
          <p>It opens full-screen from its own icon. There is nothing to download from a store.</p>
          <button className="primary" onClick={() => void install.prompt()}>
            Add it
          </button>
        </>
      ) : (
      <p>
        Tap <b>⋯</b>, <Icon name="share" /> <b>Share</b>, <b>View More</b>, then <b>Add to Home Screen</b>. It opens full-screen, like an app.
        Do this before pairing: the Home Screen app is paired separately from Safari.
      </p>
      )}
    </aside>
  )
}
