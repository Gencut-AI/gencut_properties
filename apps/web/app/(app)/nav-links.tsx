'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { type IconName, NavIcon } from './nav-icons.tsx';

export interface NavItem {
  readonly href: string;
  readonly label: string;
  readonly short: string;
  readonly icon: IconName;
}

/** The tab a path belongs to: its own tab, or the one whose section it is in (an opportunity page is under Sellers). */
function activeIndex(items: readonly NavItem[], path: string): number {
  return items.findIndex((n) => path === n.href || path.startsWith(`${n.href}/`));
}

/** Desktop sidebar links: icon and label, the current one on a soft teal pill. */
export function SideNav({ items }: { items: readonly NavItem[] }) {
  const active = activeIndex(items, usePathname());
  return (
    <nav aria-label="Main" className="flex flex-col gap-1">
      {items.map((n, i) => (
        <Link
          key={n.href}
          href={n.href}
          aria-current={i === active ? 'page' : undefined}
          className="nav-pill flex h-11 items-center gap-3 rounded-xl px-3.5 text-[0.95rem] font-medium text-ink-soft hover:bg-glass/60 hover:text-ink aria-[current=page]:bg-glass aria-[current=page]:font-semibold aria-[current=page]:text-bay-deep"
        >
          <NavIcon name={n.icon} size={20} />
          {n.label}
        </Link>
      ))}
    </nav>
  );
}

/** The phone tab bar: icon over label, the current tab's icon on a soft teal pill. */
export function TabBar({ items }: { items: readonly NavItem[] }) {
  const active = activeIndex(items, usePathname());
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-6 border-t border-glass bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      {items.map((n, i) => (
        <Link
          key={n.href}
          href={n.href}
          aria-current={i === active ? 'page' : undefined}
          className="group flex h-16 flex-col items-center justify-center gap-0.5 text-[0.65rem] font-medium text-ink-soft aria-[current=page]:font-bold aria-[current=page]:text-bay-deep"
        >
          <span className="nav-pill flex h-7 w-11 items-center justify-center rounded-full group-aria-[current=page]:bg-glass">
            <NavIcon name={n.icon} size={21} />
          </span>
          {n.short}
        </Link>
      ))}
    </nav>
  );
}
