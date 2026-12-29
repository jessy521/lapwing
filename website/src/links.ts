// Every place the site links out to, in one file.
const SERVER = 'https://lapwing.club';
// installers: github.com/jessy521/lapwing-releases (free downloads; a new version is a new release there)
const RELEASES = 'https://github.com/jessy521/lapwing-releases/releases/download/v0.1.3';

export const LINKS = {
  /** Lapwing itself: sign in and reach your computers from any web browser. There are no phone apps. */
  webApp: `${SERVER}/app`,
  privacy: `${SERVER}/privacy`,
  deleteAccount: `${SERVER}/delete-account`,
  /** Using Lapwing on a phone, and adding it to an iPhone's Home Screen. */
  iphoneGuide: `${SERVER}/iphone/`,
  /** Getting a Gemini, Groq, OpenRouter or Claude key, or using Ollama, and adding it in the panel. */
  keysGuide: `${SERVER}/keys/`,

  /** Guide pages (public/<name>/index.html), written for what people search for. */
  laptopGuide: `${SERVER}/control-laptop-from-phone/`,
  aiGuide: `${SERVER}/ai-computer-control/`,
  compareGuide: `${SERVER}/remote-desktop-alternatives/`,

  /** What runs on each computer you want to reach, from the public release repo on GitHub (Apple silicon; 64-bit Windows 10 and 11). */
  macDownload: `${RELEASES}/Lapwing-0.1.3.dmg`,
  windowsDownload: `${RELEASES}/LapwingSetup-0.1.3.exe`,
};
