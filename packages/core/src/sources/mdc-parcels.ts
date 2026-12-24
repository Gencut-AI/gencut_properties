/**
 * Miami-Dade Property Appraiser parcel layer ("Property Point View", county open
 * data, updated weekly): the latest recorded transfer of each parcel (D-040).
 *
 * The state roll lists only the last two years of sales, so it cannot say how
 * long a home has been owned. This layer can. Only the folio, transfer date and
 * price are read: owner names and everything else stay on the server.
 */
export const MDC_PARCELS_NAME = 'Miami-Dade County Property Appraiser parcel data';

/** The latest recorded transfer of a parcel. A price under $10,000 is a transfer without a market sale (family, trust, correction). */
export interface LastTransfer {
  readonly year: number;
  readonly month: number;
  readonly price: number | null;
}

/** Below this, a recorded price is a formality ($10, $100), not a sale. Same threshold as the roll's sales. */
export const MIN_SALE_PRICE = 10_000;

/** Read one record of the layer; null when it has no usable date. `DOS_1` is YYYYMMDD text. */
export function mdcTransfer(row: { FOLIO?: unknown; DOS_1?: unknown; PRICE_1?: unknown }): { parcelId: string; transfer: LastTransfer } | null {
  const parcelId = String(row.FOLIO ?? '').replace(/\D/g, '');
  const m = /^(\d{4})(\d{2})\d{2}/.exec(String(row.DOS_1 ?? '').trim());
  if (parcelId.length !== 13 || !m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  if (year < 1900 || month < 1 || month > 12) return null;
  const price = Number(row.PRICE_1);
  return { parcelId, transfer: { year, month, price: Number.isFinite(price) && price > 0 ? price : null } };
}
