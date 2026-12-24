/** Latest recorded transfer per parcel from the county's open parcel layer (D-040). Reads folio, date and price only. */
import { type LastTransfer, mdcTransfer } from '@gencut/core';

export interface OwnershipSource {
  /** Transfers by parcel id for the ZIP codes, or null when the county has no such source. Throws when it cannot be read. */
  transfers(countyCode: string, zips: readonly string[]): Promise<Map<string, LastTransfer> | null>;
}

const LAYER = 'https://services.arcgis.com/8Pc9XBTAsYuxx9Ny/arcgis/rest/services/PaGISView_gdb/FeatureServer/0/query';
const PAGE = 2000;

export class MdcOwnershipSource implements OwnershipSource {
  private readonly fetchImpl: typeof fetch;
  constructor(fetchImpl: typeof fetch = fetch) {
    this.fetchImpl = fetchImpl;
  }

  async transfers(countyCode: string, zips: readonly string[]): Promise<Map<string, LastTransfer> | null> {
    if (countyCode !== '23') return null;
    const found = new Map<string, LastTransfer>();
    for (const zip of zips) {
      if (!/^\d{5}$/.test(zip)) continue;
      let last = 0;
      for (;;) {
        const rows = await this.page(zip, last);
        for (const r of rows) {
          const t = mdcTransfer(r);
          if (t) found.set(t.parcelId, t.transfer);
        }
        const next = Number(rows.at(-1)?.OBJECTID);
        if (rows.length === 0 || !(next > last)) break;
        last = next;
      }
    }
    return found;
  }

  private async page(zip: string, after: number): Promise<Record<string, unknown>[]> {
    const q = new URLSearchParams({
      f: 'json', where: `TRUE_SITE_ZIP_CODE LIKE '${zip}%' AND OBJECTID > ${after}`, outFields: 'OBJECTID,FOLIO,DOS_1,PRICE_1',
      orderByFields: 'OBJECTID', resultRecordCount: String(PAGE), returnGeometry: 'false',
    });
    const res = await this.fetchImpl(`${LAYER}?${q}`, { signal: AbortSignal.timeout(60_000) });
    if (!res.ok) throw new Error(`county parcel layer returned ${res.status}`);
    // The service reports query errors in the body of a 200.
    const body = (await res.json()) as { error?: { code?: number }; features?: { attributes: Record<string, unknown> }[] };
    if (body.error || !body.features) throw new Error(`county parcel layer returned error ${body.error?.code ?? 'without records'}`);
    return body.features.map((f) => f.attributes);
  }
}
