import Link from 'next/link';
import { NavIcon } from './nav-icons.tsx';

/**
 * The way into GenCut's assistant. The assistant lives in WhatsApp (same services as the web app);
 * there is no chat box on the web yet, so this is a link, never a fake input. Linked agents open the
 * GenCut chat; everyone else goes to the profile section that links their number.
 */
export function AskGenCut({ chatUrl }: { chatUrl: string | null }) {
  const href = chatUrl ?? '/profile#whatsapp';
  const external = chatUrl !== null;
  const label = external ? 'Ask GenCut on WhatsApp' : 'Link WhatsApp to ask GenCut';
  const props = external ? { target: '_blank', rel: 'noopener noreferrer' } : {};
  return (
    <>
      {/* Desktop: a prompt bar centered under the content. */}
      <div className="pointer-events-none fixed inset-x-0 bottom-6 z-10 hidden justify-center px-6 md:flex md:pl-[calc(15rem+1.5rem)]">
        <Link
          href={href}
          {...props}
          className="press pointer-events-auto flex h-14 w-full max-w-xl items-center gap-3 rounded-full border border-glass-deep bg-white pr-2 pl-5 text-ink-soft shadow-[0_8px_28px_rgb(15_110_115/0.12)] hover:border-bay"
        >
          <NavIcon name="chat" size={20} />
          <span className="flex-1">{label}</span>
          <span aria-hidden="true" className="grid size-10 place-items-center rounded-full bg-bay text-paper">
            →
          </span>
        </Link>
      </div>
      {/* Phone: a small ribbon on the right edge, above the tab bar. */}
      <Link
        href={href}
        {...props}
        aria-label={label}
        className="press fixed right-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-10 flex h-11 items-center gap-2 rounded-l-3xl bg-bay pr-4 pl-4 text-sm font-semibold text-paper shadow-[0_6px_20px_rgb(15_110_115/0.25)] md:hidden"
      >
        <NavIcon name="chat" size={20} />
        Ask
      </Link>
    </>
  );
}
