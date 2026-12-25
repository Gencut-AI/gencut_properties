/**
 * Where the proxy sends a page request before anything renders, or null to let it through (D-041).
 *
 * The landing page is a static file and the app's frame is sent before the session is read, so these checks sit in
 * front of both. They only save a wait: every page still verifies the session itself.
 */
import { AUTH_CALLBACK_PARAMS } from './site-url.ts';

const APP_SECTIONS = ['home', 'leads', 'opportunities', 'buyers', 'campaigns', 'profile', 'onboarding'];

export function entryRedirect(path: string, params: URLSearchParams, signedIn: boolean): string | null {
  if (path === '/') {
    // If Supabase falls back to the Site URL, finish the sign-in instead of showing the landing page.
    if (params.has('code') || params.has('token_hash') || params.has('error_code')) {
      const forward = new URLSearchParams({ next: '/home' });
      for (const key of AUTH_CALLBACK_PARAMS) {
        const v = params.get(key);
        if (v !== null) forward.set(key, v);
      }
      return `/auth/confirm?${forward.toString()}`;
    }
    return signedIn ? '/home' : null;
  }
  return !signedIn && APP_SECTIONS.includes(path.split('/')[1] ?? '') ? '/sign-in' : null;
}
