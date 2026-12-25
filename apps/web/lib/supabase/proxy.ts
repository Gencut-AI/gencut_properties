import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';
import { entryRedirect } from '../entry-redirect.ts';
import { supabaseConfig } from './config.ts';

/**
 * Refresh the auth session on every matched request so Server Components see
 * a valid token, and send people to the right entry page (entry-redirect.ts). Follows Supabase's Next.js server-side auth guide.
 */
export async function updateSession(request: NextRequest): Promise<NextResponse> {
  let response = NextResponse.next({ request });
  const config = supabaseConfig();
  if (!config) return response;

  const supabase = createServerClient(config.url, config.publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        for (const [key, value] of Object.entries(headers ?? {})) response.headers.set(key, value);
      },
    },
  });

  // Must run immediately after creating the client: it refreshes the token.
  const { data, error } = await supabase.auth.getClaims();

  // Pages only: a server action (POST) reports a lost session itself.
  const to = request.method === 'GET' ? entryRedirect(request.nextUrl.pathname, request.nextUrl.searchParams, !error && Boolean(data?.claims.sub)) : null;
  if (!to) return response;
  const redirect = NextResponse.redirect(new URL(to, request.nextUrl), 307);
  // Keep any session cookies refreshed above, and never let a cache store a redirect that depends on them.
  for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
  redirect.headers.set('cache-control', 'private, no-store');
  return redirect;
}
