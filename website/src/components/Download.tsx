import styles from './Download.module.css';
import { LINKS } from '../links';

// The only thing to install: Lapwing on each computer you want to reach. Everything else is the website.
const COMPUTER = [
  { label: 'Mac', href: LINKS.macDownload, detail: 'Apple silicon · 238 MB' },
  { label: 'Windows', href: LINKS.windowsDownload, detail: '64-bit · 254 MB' },
];

export function Download() {
  return (
    <section id="download" className={styles.download} aria-labelledby="download-title" data-nav="ink" data-nav-link="Set up">
      <div className={styles.head}>
        <h2 id="download-title" className={`${styles.title} trim`}>
          Set up <em>Lapwing.</em>
        </h2>
        <p className={styles.lead}>
          Install it on each computer you want to reach. On everything else, open lapwing.club and sign in. Start on a
          local model or free keys, and add your Claude key whenever you like.
        </p>
        <a className={styles.guide} href={LINKS.keysGuide}>
          How to set up AI keys <span aria-hidden>→</span>
        </a>
      </div>
      <div className={styles.steps}>
        <div className={styles.step}>
          <span className={styles.stepTitle}>On the computer you want to reach</span>
          <div className={styles.options}>
            {COMPUTER.map((o) => (
              <a key={o.label} className={styles.option} href={o.href} download>
                {o.label}
                <small>{o.detail}</small>
                <span aria-hidden>↓</span>
              </a>
            ))}
          </div>
          <p className={styles.note}>
            Needs macOS 13 or later on an M1 or newer Mac, or Windows 10 or 11. It isn't signed by Apple or Microsoft
            yet: on a Mac, open Lapwing once from System Settings › Privacy &amp; Security › Open Anyway; on Windows,
            choose More info › Run anyway. Then, in Lapwing on that computer, choose Devices › Pair a browser.
          </p>
        </div>
        <div className={styles.step}>
          <span className={styles.stepTitle}>On your phone, tablet or any other computer</span>
          <a className={styles.open} href={LINKS.webApp}>
            <span>
              lapwing.club<b>/app</b>
            </span>
            <span aria-hidden>→</span>
          </a>
          <p className={styles.note}>
            Nothing to install. On a phone you can{' '}
            <a className={styles.inline} href={LINKS.iphoneGuide}>
              add it to your Home Screen
            </a>{' '}
            so it opens like an app.
          </p>
        </div>
      </div>
    </section>
  );
}
