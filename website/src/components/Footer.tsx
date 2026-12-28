import styles from './Footer.module.css';
import { Wordmark } from './Icons';
import { LINKS } from '../links';

const COLUMNS: { title: string; links: [string, string][] }[] = [
  { title: 'Product', links: [['Features', '#features'], ['Security', '#access'], ['FAQ', '#faq'], ['Set up a computer', '#download']] },
  { title: 'Use it', links: [['Sign in', LINKS.webApp], ['Set up AI keys', LINKS.keysGuide], ['Use it on your phone', LINKS.iphoneGuide]] },
  {
    title: 'Guides',
    links: [
      ['Control a laptop from your phone', LINKS.laptopGuide],
      ['AI computer control', LINKS.aiGuide],
      ['Compare remote desktops', LINKS.compareGuide],
    ],
  },
  { title: 'Legal', links: [['Privacy', LINKS.privacy], ['Delete account', LINKS.deleteAccount]] },
];

export function Footer() {
  return (
    <footer className={styles.footer} data-nav="paper" data-nav-link="Set up">
      <div className={styles.top}>
        <p className={`${styles.tagline} trim`}>
          Your computers, <em>a browser tab away.</em>
        </p>
        <div className={styles.columns}>
          {COLUMNS.map((c) => (
            <div key={c.title} className={styles.column}>
              <span className={`${styles.colTitle} trim`}>{c.title}</span>
              {c.links.map(([l, href]) => (
                <a key={l} href={href} className={`${styles.link} trim`}>
                  {l}
                </a>
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className={styles.wordmark}>
        <Wordmark />
      </div>
      <div className={styles.bottom}>
        <span className="trim">© 2026 Lapwing</span>
        <span className="trim">Made for people who leave their desk</span>
      </div>
    </footer>
  );
}
