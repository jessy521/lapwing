// Answers are limited to what Lapwing does today (see docs/SECURITY.md and the browser client design).
export const QUESTIONS = [
  {
    q: 'Is it safe to let an AI control my computer?',
    a: 'You decide what each browser can reach, per folder and per app, and anything that changes your computer waits for your OK. The rules are checked in Lapwing’s own code before every action, not left to the AI, and a browser that keeps hitting them is paused.',
  },
  {
    q: 'Which AI models can it use?',
    a: 'Run it on a local Ollama model, with free Gemini or Groq keys, or add your own Claude key for the most capable assistant. Your keys stay in your computer’s keychain.',
  },
  {
    q: 'Can anyone else see my screen or messages?',
    a: 'No. Chat, commands, approvals, the live screen and your input are end-to-end encrypted from the first message. Our server only passes along data it can’t read, and each browser has to be paired at the computer before it can connect.',
  },
  {
    q: 'Do I need to install an app?',
    a: 'Not on the device in your hand: Lapwing is a website, so you open lapwing.club and sign in. You do install Lapwing once on each computer you want to reach, so it can share its screen and carry out what you ask.',
  },
  {
    q: 'Which computers and browsers does it work with?',
    a: 'You can reach Macs with Apple silicon and 64-bit Windows 10 or 11 PCs. Open them from a current version of Chrome, Edge, Firefox or Safari (17 or later) on a phone, tablet or computer. You can’t reach Linux computers yet.',
  },
  {
    q: 'Can I use it on someone else’s computer?',
    a: 'Yes, but pair that browser with limited access, and when you’re done choose Settings, then Sign out and forget this browser. You can also remove it from your own computer’s Lapwing panel at any time.',
  },
  {
    q: 'Does it work when I’m away from home?',
    a: 'Yes. It works over any network, including mobile data in another city. If the connection drops, Lapwing reconnects and catches you up, and you can wake a sleeping Mac.',
  },
  {
    q: 'Can I let someone else in for a one-off session?',
    a: 'Not yet. Guest invites are next: a link that lets someone watch, or control only the apps you pick, after you let them in at the computer.',
  },
];
