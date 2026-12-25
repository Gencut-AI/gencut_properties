import Link from 'next/link';

// Built once and served from the CDN: a first visit never waits for the server or the database. proxy.ts sends
// signed-in agents to /home and finishes sign-ins that land here (D-041).
export const dynamic = 'force-static';

const steps = [
  { title: 'Find', body: 'Homeowners likely to sell and companies that keep buying in your area, from public records, with the reasons spelled out.' },
  { title: 'Produce', body: 'A complete campaign for each one: strategy, letter, email, a social post with a neighborhood picture, and follow-ups.' },
  { title: 'Approve', body: 'Nothing goes out until you say so. Every message is checked against Florida and federal rules first.' },
] as const;

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col px-5 pb-10 pt-[max(1.5rem,env(safe-area-inset-top))] sm:px-10">
      <header className="flex items-center justify-between py-4">
        <span className="display text-xl font-semibold">GenCut</span>
        <Link href="/sign-in" className="flex min-h-11 items-center rounded-lg px-3 font-medium text-bay-deep hover:bg-glass">
          Sign in
        </Link>
      </header>

      <section className="mt-10 sm:mt-20">
        <h1 className="display max-w-[14ch] text-[clamp(2.6rem,9vw,5.75rem)] font-bold">
          Your marketing department, on call.
        </h1>
        <p className="mt-6 max-w-[56ch] text-lg text-ink-soft">
          GenCut finds the Miami homeowners likely to sell and the investors buying near you, prepares the campaign to reach
          them, and waits for your yes.
        </p>
        <Link
          href="/sign-in"
          className="mt-8 inline-flex h-14 items-center rounded-xl bg-bay px-8 text-lg font-semibold text-paper hover:bg-bay-deep"
        >
          Get started
        </Link>
      </section>

      <ol className="mt-14 grid gap-px overflow-hidden rounded-panel bg-glass-deep sm:grid-cols-3">
        {steps.map((s) => (
          <li key={s.title} className="bg-glass p-6">
            <h2 className="display text-2xl font-semibold text-bay-deep">{s.title}</h2>
            <p className="mt-2 text-[0.95rem] text-ink-soft">{s.body}</p>
          </li>
        ))}
      </ol>

      <footer className="mt-auto pt-14 text-sm text-ink-soft">
        <p>
          <Link href="/privacy" className="underline underline-offset-4 hover:text-ink">
            Privacy
          </Link>
          <span className="ml-3 text-xs">
            Version {process.env.GENCUT_VERSION}
            {process.env.GENCUT_COMMIT ? ` (${process.env.GENCUT_COMMIT.slice(0, 12)})` : ''}
          </span>
        </p>
      </footer>
    </main>
  );
}
