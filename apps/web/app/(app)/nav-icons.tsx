import type { ReactNode } from 'react';

/** One icon per main tab: 24px grid, 1.8 stroke, round caps (the same set as the design mockups). */
const PATHS = {
  home: <path d="M3 11l9-8 9 8M5 10v10h14V10" />,
  leads: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-4-4" />
    </>
  ),
  sellers: <path d="M6 21V4M6 5h12l2 3-2 3H6" />,
  buyers: (
    <>
      <circle cx="8" cy="15" r="4" />
      <path d="M11 12l9-9M16 7l3 3M14 9l2 2" />
    </>
  ),
  campaigns: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 7l9 6 9-6" />
    </>
  ),
  profile: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
  chat: <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

export function NavIcon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {PATHS[name]}
    </svg>
  );
}

/** The GenCut mark: roof and house in bay teal, a flamingo spark at the top right. */
export function GenCutMark({ size = 30 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 56 56">
      <path d="M8 30 L28 12 L48 30" fill="none" stroke="#0f6e73" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M14 28 V46 H42 V28" fill="none" stroke="#0f6e73" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M47 4 L49 10 L55 12 L49 14 L47 20 L45 14 L39 12 L45 10Z" fill="#ef5f82" />
    </svg>
  );
}
