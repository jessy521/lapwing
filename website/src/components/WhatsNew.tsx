import styles from './WhatsNew.module.css';

// Dated from the git history. Keep it to things a user notices, newest first.
const CHANGES = [
  {
    date: 'Dec 28',
    title: 'All of Lapwing, in the browser',
    text: 'No phone app to wait for: lapwing.club is the whole thing, on phones, tablets and computers.',
    isNew: true,
  },
  {
    date: 'Dec 24',
    title: 'Made to fit your phone',
    text: 'A phone layout with touch control, an on-screen keyboard with the keys phones lack, and a choice of AI model.',
  },
  {
    date: 'Dec 4',
    title: 'Your computers in any browser',
    text: 'Sign in, pair with a link or your webcam, and get the live screen with sound, take-over, chat, approvals, files and clipboard. Nothing to install.',
  },
  {
    date: 'Dec 1–3',
    title: 'Access per device',
    text: 'Set folders and apps from none to write for each browser, at the computer. Repeated refusals pause the device.',
  },
  {
    date: 'Nov 28',
    title: 'Wake a sleeping Mac',
    text: 'If your Mac has gone to sleep, wake it and carry on.',
  },
  {
    date: 'Nov 27',
    title: 'Sound, files and clipboard',
    text: 'Hear the computer on the live screen, send files both ways, and copy on one device to paste on the other.',
  },
  {
    date: 'Nov 21',
    title: 'Talk to it',
    text: 'Say what you need instead of typing it.',
  },
];

export function WhatsNew() {
  return (
    <section className={styles.news} aria-labelledby="news-title" data-nav="paper" data-nav-link="Features">
      <div className={styles.head}>
        <h2 id="news-title" className={`${styles.title} trim`}>
          What’s <em>new.</em>
        </h2>
        <p className={styles.lead}>Lapwing is in active development. The latest changes, newest first.</p>
      </div>
      <ol className={styles.list}>
        {CHANGES.map((c) => (
          <li key={c.title} className={styles.item}>
            <span className={styles.meta}>
              <time>{c.date}</time>
              {c.isNew ? <span className={styles.newPill}>New</span> : null}
            </span>
            <span className={styles.itemTitle}>{c.title}</span>
            <span className={styles.itemText}>{c.text}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
