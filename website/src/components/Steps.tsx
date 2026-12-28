import styles from './Steps.module.css';
import { LapwingMark } from './Icons';
import { Words } from './Words';
import { LINKS } from '../links';

/** Getting started, in order. Each step has a small drawing of what you see. */
export function Steps() {
  return (
    <section id="how" className={styles.section} aria-labelledby="how-title" data-nav="ink" data-nav-link="Product">
      <h2 id="how-title" className={`${styles.title} trim`} data-reveal-words aria-label="Set up once. Then just sign in.">
        <span aria-hidden>
          <Words text="Set up once. Then" /> <Words text="just sign in." className={styles.accent} />
        </span>
      </h2>

      <ol className={styles.steps}>
        <li className={styles.step} data-reveal>
          <div className={styles.art} aria-hidden>
            <div className={styles.computer}>
              <LapwingMark className={styles.mark} />
              <span>Lapwing is running</span>
            </div>
          </div>
          <h3 className={styles.name}>Put Lapwing on your computer</h3>
          <p className={styles.text}>
            Install it on the Mac or Windows PC you want to reach. That is the only thing you ever install.
          </p>
          <a className={styles.link} href="#download" data-scroll-to="download">
            Get it for Mac or Windows
          </a>
        </li>

        <li className={styles.step} data-reveal>
          <div className={styles.art} aria-hidden>
            <div className={styles.window}>
              <span className={styles.url}>lapwing.club/app</span>
              <span className={styles.signIn}>Sign in</span>
            </div>
          </div>
          <h3 className={styles.name}>Open lapwing.club anywhere</h3>
          <p className={styles.text}>
            Use the browser on a phone, a tablet or another computer, and sign in with the same account.
          </p>
          <a className={styles.link} href={LINKS.webApp}>
            Open Lapwing
          </a>
        </li>

        <li className={styles.step} data-reveal>
          <div className={styles.art} aria-hidden>
            <div className={styles.list}>
              <span className={styles.row}>
                <i className={styles.on} /> Home PC <b>Online</b>
              </span>
              <span className={styles.row}>
                <i className={styles.on} /> Work laptop <b>Online</b>
              </span>
              <span className={styles.row}>
                <i /> Studio Mac <b>Asleep</b>
              </span>
            </div>
          </div>
          <h3 className={styles.name}>Pair, and it’s on your list</h3>
          <p className={styles.text}>
            Scan the code your computer shows, or open its link. You do it once per browser, so nobody gets in with
            only your password.
          </p>
        </li>
      </ol>
    </section>
  );
}
