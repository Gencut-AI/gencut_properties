import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mdcTransfer } from '../src/index.ts';

// Synthetic folios; not real parcels.
describe('Miami-Dade parcel transfers', () => {
  it('reads the folio, month and price', () => {
    assert.deepEqual(mdcTransfer({ FOLIO: '9900000000010', DOS_1: '20040315', PRICE_1: 400000 }), {
      parcelId: '9900000000010', transfer: { year: 2004, month: 3, price: 400000 },
    });
    assert.equal(mdcTransfer({ FOLIO: '99-0000-000-0010', DOS_1: '20040315', PRICE_1: 0 })?.transfer.price, null);
  });
  it('drops records without a usable folio or date', () => {
    for (const r of [{}, { FOLIO: '99', DOS_1: '20040315' }, { FOLIO: '9900000000010', DOS_1: '' }, { FOLIO: '9900000000010', DOS_1: '20041315' }, { FOLIO: '9900000000010', DOS_1: null }]) {
      assert.equal(mdcTransfer(r), null);
    }
  });
});
