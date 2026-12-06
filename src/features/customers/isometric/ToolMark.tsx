import { FITTING_LETTER, type IsometricItem } from "./isometric";

/** Small version of the symbol a tool draws on the sheet, for the tool buttons. Uses the text colour. */
export function ToolMark({ kind, size = 18 }: { kind: IsometricItem | "pipe" | "select"; size?: number }) {
  const common = { width: size, height: size, viewBox: "0 0 20 20", fill: "none", stroke: "currentColor", "aria-hidden": true } as const;
  const letter = kind === "pipe" || kind === "select" ? undefined : FITTING_LETTER[kind];
  if (letter) {
    return (
      <svg {...common} strokeWidth={1.5}>
        <rect x="3" y="3" width="14" height="14" rx="2" />
        <text x="10" y="14" textAnchor="middle" fontSize="10" fontWeight="700" fill="currentColor" stroke="none">
          {letter}
        </text>
      </svg>
    );
  }
  switch (kind) {
    case "select":
      // The plain mouse pointer.
      return (
        <svg {...common} strokeWidth={1.5} strokeLinejoin="round">
          <path d="M4 2.5v13.5l3.6-3.4 2.5 5.6 2.4-1.1-2.5-5.5h5z" fill="currentColor" fillOpacity={0.15} />
        </svg>
      );
    case "pipe":
      // A run going right, then up: like the pipe on the sheet.
      return (
        <svg {...common} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          <polyline points="2,16 11,11 11,3 18,0" transform="translate(0 2)" />
        </svg>
      );
    case "valve":
      return (
        <svg {...common} strokeWidth={1.5} strokeLinejoin="round">
          <line x1="1" y1="10" x2="4" y2="10" />
          <line x1="16" y1="10" x2="19" y2="10" />
          <polygon points="10,10 4,5 4,15" />
          <polygon points="10,10 16,5 16,15" />
        </svg>
      );
    case "regulator":
      return (
        <svg {...common} strokeWidth={1.5}>
          <circle cx="10" cy="10" r="7.5" />
          <text x="10" y="13.5" textAnchor="middle" fontSize="10" fontWeight="700" fill="currentColor" stroke="none">
            R
          </text>
        </svg>
      );
    case "meter":
      // The tilted box the meter is drawn as.
      return (
        <svg {...common} strokeWidth={1.5} strokeLinejoin="round">
          <polygon points="1,9 17,1 17,11 1,19" />
          <line x1="5" y1="11" x2="13" y2="7" strokeWidth={1.2} />
        </svg>
      );
    case "appliance":
      return (
        <svg {...common} strokeWidth={1.5}>
          <rect x="1.5" y="5" width="17" height="10" rx="1.5" />
          <circle cx="6.5" cy="10" r="2.3" />
          <circle cx="13.5" cy="10" r="2.3" />
        </svg>
      );
  }
}
