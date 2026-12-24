import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MdcOwnershipSource } from '../src/ownership.ts';

// Synthetic records; not real parcels.
const rec = (id: number, dos = '20040315') => ({ attributes: { OBJECTID: id, FOLIO: String(9900000000000 + id), DOS_1: dos, PRICE_1: 400000 } });

describe('county ownership dates', () => {
  it('pages through a ZIP by record id and asks for no owner names', async () => {
    const urls: URL[] = [];
    const pages = [[rec(1), rec(2)], [rec(3), rec(4, '')], []];
    const source = new MdcOwnershipSource((async (u: string) => {
      urls.push(new URL(u));
      return Response.json({ features: pages[urls.length - 1] });
    }) as unknown as typeof fetch);
    const got = await source.transfers('23', ['33501']);
    assert.deepEqual([...(got ?? new Map()).keys()], ['9900000000001', '9900000000002', '9900000000003']);
    assert.match(urls[1]?.searchParams.get('where') ?? '', /OBJECTID > 2$/);
    assert.ok(urls.every((u) => !/OWNER/i.test(u.searchParams.get('outFields') ?? '')));
  });
  it('has nothing for other counties, and throws on an error reported inside a 200', async () => {
    const source = new MdcOwnershipSource((async () => Response.json({ error: { code: 400 } })) as unknown as typeof fetch);
    assert.equal(await source.transfers('16', ['33301']), null);
    await assert.rejects(source.transfers('23', ['33501']), /error 400/);
  });
});
