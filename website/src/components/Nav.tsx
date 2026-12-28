import styles from './Nav.module.css';
import { LapwingMark } from './Icons';
import { LINKS as OUT } from '../links';

/** 'ink': dark type for paper backgrounds. 'paper': light type for ink backgrounds. */
export type NavTheme = 'ink' | 'paper';

// Each nav item jumps to its section on this page.
const LINKS: [string, string][] = [
  ['Product', '#top'],
  ['Features', '#features'],
  ['Security', '#access'],
  ['FAQ', '#faq'],
  ['Set up', '#download'],
];

export function Nav({ theme, active }: { theme: NavTheme; active: string }) {
  return (
    <header className={styles.nav} data-theme={theme} data-intro="nav">
      <a href="#top" className={styles.logo} aria-label="Lapwing home">
        <LapwingMark className={styles.mark} />
        <span className={`${styles.logoText} trim`}>Lapwing</span>
      </a>
      <nav className={styles.links} aria-label="Main">
        {LINKS.map(([l, href]) => (
          <a key={l} href={href} className={styles.link} data-active={l === active || undefined} aria-current={l === active ? 'true' : undefined}>
            <span className="trim">{l}</span>
          </a>
        ))}
      </nav>
      <div className={styles.right}>
        <a href="#download" className={styles.account}>
          <span className="trim">Get started</span>
        </a>
        <a href={OUT.webApp} className={styles.cta}>
          <span className="trim">Sign in</span>
        </a>
      </div>
    </header>
  );
}
