import { MARKETS, MARKET_LAG_MONTHS, getAgentDashboard, getBusinessProfile, getDiscoveryStatus, getPermissions, homesInZips, outcomeReport } from '@gencut/services';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { db } from '../../../lib/db.ts';
import { formatDay } from '../../../lib/discovery-copy.ts';
import { requireSession } from '../../../lib/session.ts';
import { DashboardTiles, MarketSection, NextActions } from '../_dashboard/dashboard.tsx';
import { DiscoveryStatusPanel } from '../_discovery/status-panel.tsx';
import { formatPriceBand } from '../_profile-form/values.ts';

export const metadata: Metadata = { title: 'Home' };

const TYPE_LABELS: Record<string, string> = {
  single_family: 'Single-family',
  condo: 'Condos',
  townhouse: 'Townhouses',
  multifamily: 'Multifamily',
  vacant_land: 'Land',
  other: 'Other',
};

const focusCount = (zips: readonly string[]) => new Set(zips).size;

function greeting(now: Date): string {
  const hour = Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: 'America/New_York' }).format(now));
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
}

export default async function HomePage() {
  const { ctx, workspace } = await requireSession();
  const profile = await getBusinessProfile(db(), ctx, workspace.workspaceId);
  if (!profile) redirect('/onboarding');
  const [permissions, discovery, dashboard, outcomes, zipHomes] = await Promise.all([
    getPermissions(db(), ctx, workspace.workspaceId),
    getDiscoveryStatus(db(), ctx, workspace.workspaceId),
    getAgentDashboard(db(), ctx, workspace.workspaceId),
    outcomeReport(db(), ctx, workspace.workspaceId),
    homesInZips(db(), profile.market, profile.focusZips),
  ]);
  // Profiles saved before ZIP codes were checked can hold ones with no homes (P.O. boxes); they find nothing.
  const emptyZips = zipHomes.filter((z) => z.homes === 0).map((z) => z.zip);
  const contactOn = Object.entries(permissions.contact).filter(([, on]) => on).map(([c]) => c);
  const firstName = profile.licenseeName.split(' ')[0];
  const market = MARKETS.find((m) => m.key === profile.market)?.label ?? profile.market;
  const band = formatPriceBand(profile.minValue, profile.maxValue);

  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <h1 className="display text-4xl font-bold sm:text-5xl">
            {greeting(new Date())}, {firstName}
          </h1>
          <p className="mt-3 text-ink-soft">
            {profile.brokerageName} · {profile.focusZips.length === 1 ? `ZIP ${profile.focusZips[0]}` : `${profile.focusZips.length} ZIP codes`}
          </p>
        </div>
        <Link href="/leads" className="inline-flex h-11 items-center rounded-full bg-bay px-5 text-sm font-semibold text-paper hover:bg-bay-deep">
          Open your leads
        </Link>
      </section>

      {emptyZips.length > 0 && (
        <section role="alert" className="glow-attention rounded-panel border border-flamingo/40 bg-[#fdf1f4] p-6">
          <h2 className="display text-2xl font-semibold">
            {emptyZips.length === focusCount(profile.focusZips) ? 'Your ZIP codes have no homes to check' : 'Some of your ZIP codes have no homes'}
          </h2>
          <p className="mt-2 max-w-[65ch] text-ink-soft">
            {emptyZips.join(', ')} {emptyZips.length === 1 ? 'has' : 'have'} no homes on the {market} property roll, usually because{' '}
            {emptyZips.length === 1 ? 'it is a P.O.-box ZIP code' : 'they are P.O.-box ZIP codes'}. Add the ZIP codes of the neighborhoods you work
            and GenCut starts looking there within minutes.
          </p>
          <Link href="/profile" className="press mt-4 inline-flex h-11 items-center rounded-full bg-bay px-6 text-sm font-medium text-paper hover:bg-bay-deep">
            Fix my ZIP codes
          </Link>
        </section>
      )}

      {discovery.status !== 'ready' && emptyZips.length < focusCount(profile.focusZips) && <DiscoveryStatusPanel view={discovery} countyName={market.replace(/ County$/, '')} />}

      <DashboardTiles d={dashboard} />

      <NextActions actions={dashboard.actions} />

      <MarketSection d={dashboard} lagMonths={MARKET_LAG_MONTHS} rollLabel={dashboard.rollDate ? formatDay(dashboard.rollDate) : null} />

      <section aria-labelledby="results" className="rounded-panel border border-glass-deep p-6">
        <h2 id="results" className="display text-xl font-semibold">
          Results
        </h2>
        {outcomes.ready ? (
          <>
            <p className="mt-2 text-ink-soft">
              {outcomes.opportunities} opportunities with recorded outcomes, by the score GenCut gave them.
            </p>
            <table className="mt-4 w-full text-left text-[0.95rem]">
              <thead className="text-sm text-ink-soft">
                <tr>
                  <th className="py-1 font-normal">Score</th>
                  <th className="py-1 font-normal">Opportunities</th>
                  <th className="py-1 font-normal">Owner replied</th>
                  <th className="py-1 font-normal">Appointments</th>
                  <th className="py-1 font-normal">Listings</th>
                </tr>
              </thead>
              <tbody>
                {outcomes.bands.map((b) => (
                  <tr key={b.band} className="border-t border-glass">
                    <td className="py-1.5">{b.band}</td>
                    <td className="py-1.5 tabular-nums">{b.opportunities}</td>
                    <td className="py-1.5 tabular-nums">{b.replied}</td>
                    <td className="py-1.5 tabular-nums">{b.appointments}</td>
                    <td className="py-1.5 tabular-nums">{b.listings}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : (
          <p className="mt-2 max-w-[65ch] text-ink-soft">
            {outcomes.opportunities} of {outcomes.minimum} opportunities have recorded outcomes. Once {outcomes.minimum} do, GenCut
            shows how owners responded by score, so the scoring can be checked against what really happened.
          </p>
        )}
      </section>

      <section aria-labelledby="focus" className="grid gap-6 sm:grid-cols-2">
        <div className="rounded-panel border border-glass-deep p-6">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id="focus" className="display text-xl font-semibold">
              Where GenCut will look
            </h2>
            <Link href="/profile" className="min-h-11 text-sm font-medium text-bay-deep underline-offset-4 hover:underline">
              Edit
            </Link>
          </div>
          <dl className="mt-4 grid gap-3 text-[0.95rem]">
            <div>
              <dt className="text-sm text-ink-soft">Market</dt>
              <dd>{market}</dd>
            </div>
            <div>
              <dt className="text-sm text-ink-soft">ZIP codes</dt>
              <dd>{profile.focusZips.join(', ')}</dd>
            </div>
            <div>
              <dt className="text-sm text-ink-soft">Property types</dt>
              <dd>{profile.propertyUses.map((u) => TYPE_LABELS[u] ?? u).join(', ')}</dd>
            </div>
            {band && (
              <div>
                <dt className="text-sm text-ink-soft">Price range</dt>
                <dd>{band}</dd>
              </div>
            )}
          </dl>
        </div>

        <div className="rounded-panel border border-glass-deep p-6">
          <h2 className="display text-xl font-semibold">What GenCut may do</h2>
          <ul className="mt-4 grid gap-3 text-[0.95rem]">
            <li>{permissions.discover ? 'Find opportunities from public records: on' : 'Find opportunities: off'}</li>
            <li>{permissions.generate ? 'Prepare campaigns and media: on' : 'Prepare campaigns: off'}</li>
            <li>
              {contactOn.length
                ? `Contact people for you: ${contactOn.join(', ')}`
                : 'Contact anyone for you: off. GenCut prepares outreach for your approval and sends nothing on its own.'}
            </li>
          </ul>
        </div>
      </section>
    </div>
  );
}
