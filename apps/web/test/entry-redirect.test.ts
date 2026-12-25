import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { entryRedirect } from '../lib/entry-redirect.ts';

const none = new URLSearchParams();

describe('entry redirects', () => {
  it('sends a signed-in agent from the landing page to Home, and shows it to everyone else', () => {
    assert.equal(entryRedirect('/', none, true), '/home');
    assert.equal(entryRedirect('/', none, false), null);
  });

  it('finishes a sign-in that lands on the site address, forwarding only the auth parameters', () => {
    const to = entryRedirect('/', new URLSearchParams({ code: 'abc', next: 'https://evil.test', other: 'x' }), false);
    assert.equal(to, '/auth/confirm?next=%2Fhome&code=abc');
    assert.match(entryRedirect('/', new URLSearchParams({ token_hash: 'h', type: 'email' }), true) ?? '', /token_hash=h&type=email$/);
  });

  it('asks a signed-out visitor to sign in before any app screen', () => {
    for (const p of ['/home', '/leads', '/opportunities/123', '/buyers', '/campaigns/1', '/profile', '/onboarding']) {
      assert.equal(entryRedirect(p, none, false), '/sign-in', p);
      assert.equal(entryRedirect(p, none, true), null, p);
    }
  });

  it('leaves public pages alone', () => {
    for (const p of ['/sign-in', '/privacy', '/l/some-agent', '/u/token', '/auth/confirm', '/media/1', '/homestead']) {
      assert.equal(entryRedirect(p, none, false), null, p);
    }
  });
});
