import { getWhatsAppLink, whatsappConfigFromEnv } from '@gencut/services';
import Link from 'next/link';
import { type ReactNode, Suspense } from 'react';
import { db } from '../../lib/db.ts';
import { requireSession } from '../../lib/session.ts';
import { AskGenCut } from './ask-gencut.tsx';
import { GenCutMark } from './nav-icons.tsx';
import { SideNav, TabBar } from './nav-links.tsx';

// Every signed-in screen depends on the request's session; never prerender.
export const dynamic = 'force-dynamic';

// Only screens that exist are linked. Pipeline joins the navigation in the
// milestone that builds it.
const NAV = [
  { href: '/home', label: 'Home', short: 'Home', icon: 'home' },
  { href: '/leads', label: 'Leads', short: 'Leads', icon: 'leads' },
  { href: '/opportunities', label: 'Sellers', short: 'Sellers', icon: 'sellers' },
  { href: '/buyers', label: 'Buyers', short: 'Buyers', icon: 'buyers' },
  { href: '/campaigns', label: 'Campaigns', short: 'Campaigns', icon: 'campaigns' },
  { href: '/profile', label: 'Profile', short: 'Profile', icon: 'profile' },
] as const;

async function WorkspaceName() {
  const { workspace } = await requireSession();
  return workspace.workspaceName;
}

async function Ask() {
  const { ctx } = await requireSession();
  const [whatsapp, config] = [await getWhatsAppLink(db(), ctx), whatsappConfigFromEnv(process.env)];
  // The chat opens only for an agent whose number is linked, and only where a business number is configured.
  return <AskGenCut chatUrl={whatsapp.number && config?.displayNumber ? `https://wa.me/${config.displayNumber}` : null} />;
}

/**
 * The frame waits for nothing, so it and the loading screen appear before any query finishes (D-041).
 * It shows no data of its own: each page checks the session itself, and so do the two parts below.
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-28 md:pl-60">
      {/* Desktop: a fixed sidebar. */}
      <aside className="fixed inset-y-0 left-0 z-10 hidden w-60 flex-col border-r border-glass bg-white px-4 py-7 md:flex">
        <Link href="/home" className="mb-8 flex items-center gap-2.5 px-2">
          <GenCutMark />
          <span className="display text-xl font-bold">GenCut</span>
        </Link>
        <SideNav items={NAV} />
        <div className="mt-auto rounded-2xl border border-glass p-3.5 text-sm">
          <p className="truncate font-semibold">
            <Suspense fallback={<span aria-hidden="true">&nbsp;</span>}>
              <WorkspaceName />
            </Suspense>
          </p>
          <form action="/auth/sign-out" method="post">
            <button type="submit" className="mt-1 min-h-9 text-ink-soft hover:text-ink">
              Sign out
            </button>
          </form>
        </div>
      </aside>

      {/* Phone: a slim top bar. */}
      <header className="sticky top-0 z-10 border-b border-glass bg-white/90 backdrop-blur md:hidden">
        <div className="flex items-center justify-between gap-4 px-5 py-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <Link href="/home" className="flex items-center gap-2">
            <GenCutMark size={26} />
            <span className="display text-xl font-bold">GenCut</span>
          </Link>
          <form action="/auth/sign-out" method="post">
            <button type="submit" className="min-h-11 rounded-lg px-2 text-sm text-ink-soft hover:text-ink">
              Sign out
            </button>
          </form>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-8 md:px-10">{children}</main>

      <TabBar items={NAV} />
      <Suspense>
        <Ask />
      </Suspense>
    </div>
  );
}
