// The app's name, shown next to the logo (the browser tab's title is in client/index.html).
export const APP_NAME = "Ticket Management";

// The app's mark: a tilted ticket stub with a check, a question that got its answer. Decorative:
// the name is always next to it. `ink` is for marigold surfaces (login page). Keep in sync with client/public/favicon.svg.
export function Logo({ className, ink = false }: { className?: string; ink?: boolean }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={className}>
      <g transform="rotate(-10 16 16)">
        <path
          className={ink ? "fill-brand" : "fill-sidebar-marker"}
          d="M5 6.5h22a2.5 2.5 0 0 1 2.5 2.5v3.5a3.5 3.5 0 0 0 0 7V23a2.5 2.5 0 0 1-2.5 2.5H5A2.5 2.5 0 0 1 2.5 23v-3.5a3.5 3.5 0 0 0 0-7V9A2.5 2.5 0 0 1 5 6.5z"
        />
        <path
          className={ink ? "stroke-sidebar-marker" : "stroke-sidebar-primary-foreground"}
          d="m10.8 16.3 3.6 3.6 7-7.6"
          fill="none"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}
