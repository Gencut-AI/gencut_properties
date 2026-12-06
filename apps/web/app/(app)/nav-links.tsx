'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export interface NavItem {
  readonly href: string;
  readonly label: string;
  readonly short: string;
}

/** The tab a path belongs to: its own tab, or the one whose section it is in (an opportunity page is under Sellers). */
function activeIndex(items: readonly NavItem[], path: string): number {
  return items.findIndex((n) => path === n.href || path.startsWith(`${n.href}/`));
}

/** Header links on wider screens: the current one is marked and underlined. */
export function HeaderNav({ items }: { items: readonly NavItem[] }) {
  const active = activeIndex(items, usePathname());
  return (
    <nav aria-label="Main" className="hidden gap-6 sm:flex">
      {items.map((n, i) => (
        <Link
          key={n.href}
          href={n.href}
          aria-current={i === active ? 'page' : undefined}
          className="nav-underline relative py-1 text-ink-soft hover:text-ink aria-[current=page]:text-ink"
        >
          {n.label}
        </Link>
      ))}
    </nav>
  );
}

/** The phone tab bar: a glowing marker slides to the current tab. */
export function TabBar({ items }: { items: readonly NavItem[] }) {
  const active = activeIndex(items, usePathname());
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-6 border-t border-glass-deep bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden"
    >
      {active >= 0 && (
        <span
          aria-hidden="true"
          className="tab-marker pointer-events-none absolute top-0 left-0 flex h-16 w-[calc(100%/6)] justify-center"
          style={{ transform: `translateX(${active * 100}%)` }}
        >
          <span className="tab-marker-bar h-[3px] w-8 rounded-b-full bg-bay" />
        </span>
      )}
      {items.map((n, i) => (
        <Link
          key={n.href}
          href={n.href}
          aria-current={i === active ? 'page' : undefined}
          className="flex h-16 items-center justify-center text-[0.75rem] font-medium text-ink-soft aria-[current=page]:font-semibold aria-[current=page]:text-bay-deep"
        >
          {n.short}
        </Link>
      ))}
    </nav>
  );
}
