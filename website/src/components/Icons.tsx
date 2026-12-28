/** Small inline marks. The Lapwing mark is the menu bar icon: a laptop with a paper plane taking off. */

export function LapwingMark({ className, stroke = 1.4 }: { className?: string; stroke?: number }) {
  return (
    <svg className={className} viewBox="0 0 22 16" fill="none" aria-hidden>
      <g stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round">
        <rect x="1.2" y="3.2" width="14" height="9.6" rx="1.6" />
        <path d="M0.7 14.8 L15.7 14.8" />
        <path d="M8.4 9.6 L20.8 1.2 L17.6 11.2 L14.6 8.6 Z" />
        <path d="M14.6 8.6 L20.8 1.2" />
      </g>
    </svg>
  );
}

export function PlusIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 23 23" fill="none" aria-hidden>
      <rect x="0.5" y="0.5" width="22" height="22" rx="11" fill="none" stroke="currentColor" strokeWidth="1" />
      <path
        d="M11.5 6.63438V11.1344M11.5 11.1344V15.6344M11.5 11.1344H7M11.5 11.1344H16"
        strokeWidth="1"
        strokeLinecap="round"
        stroke="currentColor"
      />
    </svg>
  );
}

/** The Lapwing wordmark: the name in Instrument Serif, spaced to a 1400 × 400 box, in currentColor. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 1400 400" aria-hidden>
      <text
        x="0"
        y="300"
        textLength="1400"
        lengthAdjust="spacing"
        fill="currentColor"
        style={{ font: '400 420px "Instrument Serif", Georgia, serif', letterSpacing: '-0.02em' }}
      >
        Lapwing
      </text>
    </svg>
  );
}
