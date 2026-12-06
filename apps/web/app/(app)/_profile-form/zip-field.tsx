'use client';

import type { ZipHomes } from '@gencut/services';
import { useEffect, useRef, useState } from 'react';
import { checkZipsAction } from './actions.ts';

const count = new Intl.NumberFormat('en-US');
const MARKET_LABELS: Record<string, string> = { 'miami-dade': 'Miami-Dade', broward: 'Broward', 'palm-beach': 'Palm Beach' };

/**
 * The ZIP-code input with live feedback: each complete ZIP code shows how many homes it has on the
 * county roll, so a P.O.-box ZIP or one in another county is caught before saving, not after.
 * The market is read from the form's market select, so the counts follow it.
 */
export function ZipField({ defaultValue, className, invalid, describedBy }: { defaultValue: string; className: string; invalid: boolean; describedBy?: string | undefined }) {
  const [text, setText] = useState(defaultValue);
  const [market, setMarket] = useState('miami-dade');
  const [result, setResult] = useState<ZipHomes[]>([]);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const select = input.current?.form?.elements.namedItem('market');
    if (!(select instanceof HTMLSelectElement)) return;
    setMarket(select.value);
    const onChange = () => setMarket(select.value);
    select.addEventListener('change', onChange);
    return () => select.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const zips = text.split(/[\s,;]+/).filter((z) => /^\d{5}$/.test(z));
    if (zips.length === 0) {
      setResult([]);
      return;
    }
    let live = true;
    const t = setTimeout(() => {
      checkZipsAction(market, zips.join(' '))
        .then((r) => live && setResult(r))
        .catch(() => live && setResult([]));
    }, 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [text, market]);

  const homes = result.reduce((n, r) => n + (r.homes ?? 0), 0);
  const empty = result.filter((r) => r.homes === 0);

  return (
    <>
      <input
        ref={input}
        id="focusZips"
        name="focusZips"
        inputMode="numeric"
        autoComplete="postal-code"
        placeholder="33139 33140"
        value={text}
        onChange={(e) => setText(e.target.value)}
        className={className}
        aria-invalid={invalid}
        aria-describedby={[describedBy, 'focusZips-check'].filter(Boolean).join(' ')}
      />
      <div id="focusZips-check" aria-live="polite" className="flex flex-wrap gap-2 empty:hidden">
        {result.map((r) => (
          <span
            key={r.zip}
            className={`chip-in inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm ${
              r.homes === 0 ? 'bg-[#fde7ec] text-[#7d1830]' : 'bg-glass text-bay-deep'
            }`}
          >
            <span className="font-semibold tabular-nums">{r.zip}</span>
            {r.homes === null
              ? ' · checked when you save'
              : r.homes > 0
                ? ` · ${count.format(r.homes)} homes`
                : r.otherMarket
                  ? ` · in ${MARKET_LABELS[r.otherMarket] ?? r.otherMarket}, not here`
                  : ' · no homes (P.O. boxes?)'}
          </span>
        ))}
      </div>
      {homes > 0 && empty.length === 0 && (
        <p className="text-sm text-bay-deep">GenCut will check {count.format(homes)} homes for owners likely to sell.</p>
      )}
    </>
  );
}
