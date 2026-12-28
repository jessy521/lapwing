import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import styles from './HeroCopy.module.css';
import { Words } from './Words';
import { LINKS } from '../links';

// The headline's last word cycles through the places you can open it.
const DOORWAYS = ['browser.', 'phone.', 'tablet.', 'desktop.'];
const HOLD = 2.4; // seconds each word stays
const ROUNDS = 2; // then it settles back on the first word and stops, so the hero doesn't move forever

export function HeroCopy() {
  const word = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = word.current!;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let i = 0;
    const ctx = gsap.context(() => {
      const swap = () => {
        i = (i + 1) % DOORWAYS.length;
        const tl = gsap.timeline();
        if (reduced) {
          tl.to(el, { opacity: 0, duration: 0.2 }).call(() => void (el.textContent = DOORWAYS[i])).to(el, { opacity: 1, duration: 0.2 });
        } else {
          tl.to(el, { opacity: 0, yPercent: -30, filter: 'blur(8px)', duration: 0.35, ease: 'power2.in' })
            .call(() => void (el.textContent = DOORWAYS[i]))
            .fromTo(
              el,
              { opacity: 0, yPercent: 30, filter: 'blur(8px)' },
              { opacity: 1, yPercent: 0, filter: 'blur(0px)', duration: 0.45, ease: 'power2.out', clearProps: 'filter,transform' },
            );
        }
      };
      // Start once the intro has finished (Page sends 'lapwing:intro'), so the first word gets its full time.
      let next: gsap.core.Tween | null = null;
      let swaps = 0;
      const loop = () => {
        swap();
        if (++swaps < ROUNDS * DOORWAYS.length) next = gsap.delayedCall(HOLD, loop);
      };
      const start = () => void (next = gsap.delayedCall(HOLD, loop));
      window.addEventListener('lapwing:intro', start, { once: true });
      return () => {
        window.removeEventListener('lapwing:intro', start);
        next?.kill();
      };
    });
    return () => ctx.revert();
  }, []);

  return (
    <div className={styles.hero} data-hero>
      <div className={styles.column}>
        <div className={styles.badge} data-intro="badge">
          <span className={styles.square} />
          <span className={`${styles.badgeText} trim`}>No app to install · End-to-end encrypted</span>
        </div>
        <h1
          className={`${styles.headline} trim`}
          aria-label="Access your laptop from any browser."
          data-intro="headline"
        >
          <span className={styles.line} aria-hidden>
            <Words text="Access your laptop" />
          </span>
          <span className={styles.line} aria-hidden>
            <Words text="from any" />{' '}
            <span ref={word} className={styles.accent} data-word style={{ display: 'inline-block' }}>
              {DOORWAYS[0]}
            </span>
          </span>
        </h1>
      </div>

      <div className={styles.buttons} data-intro="buttons">
        <a href={LINKS.webApp} className={`${styles.button} ${styles.solid}`}>
          <span className="trim">Open Lapwing</span>
        </a>
        <a href="#download" className={`${styles.button} ${styles.outline}`}>
          <span className="trim">Set up a computer</span>
        </a>
      </div>

      <p className={`${styles.lead} trim`} data-intro="lead">
        Remote desktop that runs in the browser. Sign in at lapwing.club from any phone, tablet or computer, and
        your own Mac or PC is there, with an AI assistant built in.
      </p>
    </div>
  );
}
