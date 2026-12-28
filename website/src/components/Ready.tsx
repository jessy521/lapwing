import { forwardRef } from 'react';
import styles from './Ready.module.css';
import { PlusIcon, Wordmark } from './Icons';
import { Words } from './Words';
import { LINKS } from '../links';
import chat from '../assets/proof-chat.webp';
import laptops from '../assets/proof-laptops.webp';

export const Ready = forwardRef<HTMLElement>(function Ready(_, ref) {
  return (
    <section ref={ref} className={styles.ready} data-ready="section" aria-label="On your phone" data-nav="paper" data-nav-link="Product">
      <div className={styles.wordmark} data-ready="wordmark">
        <Wordmark className={styles.wordmarkImg} />
      </div>

      <div className={styles.device} data-ready="device">
        <div className={styles.float} data-ready="float">
          <div className={styles.art} data-ready="art">
            {/* Lapwing's phone layout with sample data: the computer list behind, a session in front. */}
            <div className={styles.stack}>
              <figure className={`${styles.phone} ${styles.back}`}>
                <img
                  src={laptops}
                  alt="Lapwing open in a phone’s browser, listing three computers: a Home PC and a Work laptop online, and a Studio Mac asleep."
                  width={920}
                  height={2000}
                  loading="lazy"
                  decoding="async"
                />
              </figure>
              <figure className={`${styles.phone} ${styles.front}`}>
                <img
                  src={chat}
                  alt="Lapwing in a phone’s browser, connected to a Home PC: its screen at the top, and below, a request to zip last month’s invoices, the assistant’s steps, and its reply that the zip is on the desktop."
                  width={920}
                  height={2000}
                  loading="lazy"
                  decoding="async"
                />
              </figure>
            </div>
          </div>
        </div>
      </div>

      <h2 className={styles.title} aria-label="Your desk, wherever you are.">
        <span className={`${styles.head} ${styles.first} trim`} aria-hidden data-ready="first">
          <Words text="Your desk," />
        </span>
        <span className={`${styles.head} ${styles.second} trim`} aria-hidden data-ready="second">
          <Words text="wherever" /> <Words text="you are." className={styles.accent} />
        </span>
      </h2>

      <a href="#features" className={styles.more} data-ready="item" data-scroll-to="features">
        <PlusIcon className={styles.icon} />
        <span className="trim">More</span>
      </a>

      <p className={`${styles.text} trim`} data-ready="item">
        The same page fits your phone. Tap, scroll and type on the live screen to take over, or ask and watch the
        assistant do the work. There’s no app to download: it’s lapwing.club, in the browser you already have.
        <span className={styles.note}>Lapwing’s own phone layout, with sample data.</span>
      </p>

      <a href={LINKS.webApp} className={styles.button} data-ready="item">
        <span className="trim">Open Lapwing</span>
      </a>

      <a href="#features" className={`${styles.scroll} trim`} data-ready="item" data-scroll-to="features">
        Scroll down for more ↓
      </a>
    </section>
  );
});
