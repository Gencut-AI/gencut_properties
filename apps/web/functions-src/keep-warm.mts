/**
 * Keeps the web app awake (D-041). The host stops an idle server, and starting it again took 6 to 7 seconds in
 * production. Scheduled in netlify.toml, on the published site only.
 *
 * Two calls at once, because one screen asks for several things together. Reads nothing and changes nothing.
 */
const CALLS = 2;

export default async (): Promise<void> => {
  const siteUrl = (process.env.GENCUT_SITE_URL ?? '').replace(/\/+$/, '');
  if (!siteUrl) throw new Error('keep-warm did not start: no site address was set at build time');
  const started = Date.now();
  const results = await Promise.all(
    Array.from({ length: CALLS }, () =>
      fetch(`${siteUrl}/api/warm`, { signal: AbortSignal.timeout(15_000) }).then(
        (r) => r.status,
        () => 0,
      ),
    ),
  );
  console.log(`[keep-warm] ${JSON.stringify({ statuses: results, ms: Date.now() - started })}`);
};
