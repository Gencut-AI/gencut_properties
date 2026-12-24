// One-off probe: does the county's free parcel layer hold last sale dates good enough for ownership length?
// Aggregates only: no owner names, addresses or folios are printed.
const S = 'https://services.arcgis.com/8Pc9XBTAsYuxx9Ny/arcgis/rest/services/PaGISView_gdb/FeatureServer/0';
const j = async (u, q) => { const r = await fetch(`${u}?${new URLSearchParams({ f: 'json', ...q })}`); return r.json(); };
const meta = await j(S, {});
console.log('LICENSE', JSON.stringify({ c: meta.copyrightText, d: (meta.description ?? '').slice(0, 400), max: meta.maxRecordCount, edit: meta.editingInfo }));
const names = meta.fields.map((f) => f.name);
console.log('FIELDS', names.join(','));
const want = ['FOLIO', 'TRUE_SITE_ZIP_CODE', 'DOR_CODE_CUR', 'DOS_1', 'PRICE_1', 'DOS_2', 'PRICE_2', 'DOS_3', 'PRICE_3', 'TOTAL_VAL_CUR', 'ASSESSED_VAL_CUR', 'YEAR_BUILT', 'CONDO_FLAG'].filter((f) => names.includes(f));
const yr = (d) => (/^\d{8}/.test(d ?? '') ? Number(d.slice(0, 4)) + (Number(d.slice(4, 6)) - 1) / 12 : null);
const band = (t) => (t < 2 ? '00-02' : t < 5 ? '02-05' : t < 8 ? '05-08' : t < 12 ? '08-12' : t < 17 ? '12-17' : t < 25 ? '17-25' : '25+');
const own = {}, sold = {}; let total = 0, dated = 0, noPrior = 0, soldN = 0;
for (const zip of ['33143', '33156', '33180']) {
  const rows = []; let last = 0;
  for (;;) {
    const r = await j(`${S}/query`, { where: `TRUE_SITE_ZIP_CODE LIKE '${zip}%' AND OBJECTID > ${last}`, outFields: ['OBJECTID', ...want].join(','), orderByFields: 'OBJECTID', resultRecordCount: '2000', returnGeometry: 'false' });
    if (r.error) { console.log('ERR', JSON.stringify(r.error)); break; }
    const f = r.features ?? []; if (!f.length) break;
    for (const x of f) rows.push(x.attributes); last = f.at(-1).attributes.OBJECTID;
  }
  const res = rows.filter((r) => /^0[0-4]/.test(String(r.DOR_CODE_CUR ?? '')));
  const d = res.filter((r) => yr(r.DOS_1) !== null);
  console.log('ZIP', zip, 'rows', rows.length, 'residential', res.length, 'with DOS_1', d.length, 'with DOS_2', res.filter((r) => yr(r.DOS_2) !== null).length, 'DOS_1 with price>=10k', d.filter((r) => r.PRICE_1 >= 10000).length);
  for (const r of res) {
    total++; const a = yr(r.DOS_1), b = yr(r.DOS_2); if (a === null) continue; dated++;
    const isSold = a >= 2025 && a < 2026.67 && r.PRICE_1 >= 10000;
    // The owner on 1 Jan 2025 and how long they had held it: the seller if it sold since, today's owner otherwise.
    const start = a >= 2025 ? b : a; if (start === null || start >= 2025) { noPrior++; continue; }
    const k = band(2025 - start); own[k] = (own[k] ?? 0) + 1; if (isSold) { sold[k] = (sold[k] ?? 0) + 1; soldN++; }
  }
}
console.log('TOTAL', total, 'dated', dated, 'unusable', noPrior, 'sold', soldN);
for (const k of Object.keys(own).sort()) console.log('TENURE', k, 'homes', own[k], 'sold', sold[k] ?? 0, 'rate%', ((100 * (sold[k] ?? 0)) / own[k]).toFixed(2));
