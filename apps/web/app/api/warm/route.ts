import { db } from '../../../lib/db.ts';

export const dynamic = 'force-dynamic';

/**
 * Called by the keep-warm function (D-041) so an agent's first page does not wait for the server to start. Opens the
 * database connection too. Answers 204 whatever happens: /api/health is the check that reports problems.
 */
export async function GET(): Promise<Response> {
  const connect = async () => {
    await db()`SELECT 1`;
  };
  // Held briefly so calls sent together reach separate server instances instead of one.
  await Promise.all([connect().catch(() => null), new Promise((r) => setTimeout(r, 150))]);
  return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
}
