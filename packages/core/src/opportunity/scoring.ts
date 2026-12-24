/**
 * Seller-opportunity scoring, version 5.
 *
 * Inputs are property facts from public assessment rolls — never personal or
 * protected characteristics (race, religion, national origin, sex, familial
 * status, disability, age…). The types below have no field for them, and the
 * scorer must not be extended with any proxy for them (Fair Housing Act). The
 * importer does not even read the roll's personal exemptions (seniors,
 * widows, disability, veterans).
 *
 * A score RANKS signals found in public records. It is not a probability that
 * an owner will sell, and its weights have not been validated against
 * outcomes yet (see docs/scoring.md). Every point comes with a plain-language
 * reason and the fact fields it rests on.
 *
 * Tenure: the roll has no purchase date. Florida caps yearly increases in
 * assessed value (3% for homesteads, 10% for other residential) and resets the
 * assessment to market value after a change of ownership, so assessed value
 * far below market value means no sale reset it. One roll cannot tell years of
 * ownership from one sharp revaluation (found in the 14 Oct 2026 cross-check,
 * docs/validation), so v3 claims ownership tenure only when the gap appears in
 * two consecutive rolls.
 *
 * v5 (D-040) uses the county's latest recorded transfer date where it is known, and
 * falls back to the assessment gap where it is not. Ten years earns the full points and
 * more years earn nothing extra: very long ownership goes with an owner's age, which
 * must not steer the ranking.
 */
export const SCORING_VERSION = 'seller-v5';

import { type LastTransfer, MIN_SALE_PRICE } from '../sources/mdc-parcels.ts';

export const PROPERTY_USES = ['single_family', 'condo', 'townhouse', 'multifamily', 'vacant_land', 'other'] as const;
export type PropertyUse = (typeof PROPERTY_USES)[number];

/** Who the owner of record is, read from the name only. */
export const OWNER_KINDS = ['individual', 'company', 'trust', 'estate'] as const;
export type OwnerKind = (typeof OWNER_KINDS)[number];

export interface RecentSale {
  readonly year: number;
  /** 1–12 when known. */
  readonly month?: number;
  readonly price?: number;
  /** Arm's-length sale per the roll's qualification code. */
  readonly qualified: boolean;
}

export interface PriorAssessment {
  readonly year: number;
  readonly justValue?: number;
  readonly assessedValue?: number;
  readonly homestead: boolean;
}

/** Normalized parcel facts. Field names are what reasons cite as provenance. */
export interface ParcelFacts {
  readonly parcelId: string;
  readonly countyCode: string;
  readonly situsAddress: string;
  readonly situsCity?: string;
  readonly situsZip: string;
  readonly ownerName: string;
  readonly ownerKind?: OwnerKind;
  readonly ownerMailingAddress: string;
  readonly ownerMailingCity?: string;
  readonly ownerMailingState: string;
  readonly ownerMailingZip?: string;
  /** Homestead exemption on this parcel: the owner declared it their permanent residence. */
  readonly homestead: boolean;
  readonly propertyUse: PropertyUse;
  /** A building of 10 or more residential units. */
  readonly largeBuilding?: boolean;
  /** Market ("just") value. */
  readonly justValue?: number;
  /** Non-school assessed value, after Florida's assessment caps. */
  readonly assessedValue?: number;
  /** The same parcel on the previous year's final roll, when it was read. */
  readonly priorAssessment?: PriorAssessment;
  /** Latest recorded transfer, from the county's parcel data. */
  readonly lastTransfer?: LastTransfer;
  /** Sales recorded on the current and previous rolls, newest first. */
  readonly recentSales?: readonly RecentSale[];
  readonly units?: number;
  readonly yearBuilt?: number;
  readonly livingArea?: number;
  /** Owner record is confidential under Fla. Stat. 119.071; never surfaced. */
  readonly confidential?: boolean;
}

/** What the agent told GenCut about their business. */
export interface AgentFocus {
  readonly zips: readonly string[];
  readonly propertyUses: readonly PropertyUse[];
  readonly minValue?: number;
  readonly maxValue?: number;
  /** Buildings of 10+ units are left out unless the agent asks for them. */
  readonly includeLargeBuildings?: boolean;
  /** Where "out of state" is measured from. Defaults to FL. */
  readonly homeState?: string;
}

export interface ScoreReason {
  readonly code: string;
  readonly points: number;
  readonly text: string;
  readonly facts: readonly (keyof ParcelFacts)[];
}

export type ScoreResult =
  | {
      readonly eligible: true;
      readonly score: number;
      readonly confidence: number;
      readonly reasons: readonly ScoreReason[];
      readonly version: string;
    }
  | { readonly eligible: false; readonly why: string; readonly version: string };

/** Reason codes, for filters and labels. */
export const SIGNAL_CODES = [
  'absentee_owner',
  'out_of_state_owner',
  'owned_10_years',
  'owned_5_years',
  'long_held_strong',
  'long_held',
  'assessment_gap',
  'estate_owner',
] as const;
export type SignalCode = (typeof SIGNAL_CODES)[number];

/**
 * The state roll does not separate townhouses from single-family homes, so a
 * townhouse focus matches single-family parcels.
 */
export function matchesPropertyFocus(use: PropertyUse, focus: readonly PropertyUse[]): boolean {
  return focus.includes(use) || (use === 'single_family' && focus.includes('townhouse'));
}

// A life estate (LIFE EST, LE) is a living owner's interest, not a deceased owner's estate.
const ESTATE = /\b(ESTATE OF|EST OF)\b|(?<!LIFE |REAL )\bESTATE$/;
const COMPANY =
  /\b(LLC|L L C|INC|CORP|CORPORATION|COMPANY|LTD|LP|LLP|PLLC|HOLDINGS?|PROPERT(Y|IES)|INVESTMENTS?|GROUP|PARTNERS(HIP)?|ASSOC(IATION)?|ENTERPRISES?|REALTY|DEVELOPMENT|VENTURES?|FUND|BANK|MANAGEMENT|CAPITAL|TRUST CO|CONDOMINIUM|ASSN)\b/;
const TRUST = /\b(TRUST|TRUSTS|TR|TRS|TRUSTEE|TRUSTEES|TRSTEE)\b/;

/** Classify the owner of record from the name alone. Never a person's traits. */
export function ownerKindOf(name: string): OwnerKind {
  const n = name.toUpperCase().replace(/[.,]/g, ' ').replace(/\s+/g, ' ').trim();
  if (ESTATE.test(n)) return 'estate';
  if (COMPANY.test(n)) return 'company';
  if (TRUST.test(n)) return 'trust';
  return 'individual';
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const pct = (r: number) => `${Math.round(r * 100)}%`;
/** Homes built within this many years earn no tenure points from the assessment gap. */
export const RECENT_BUILD_YEARS = 10;
const ratio = (assessed?: number, just?: number) =>
  assessed && just && just > 0 && assessed > 0 ? Math.min(1, assessed / just) : undefined;

export function scoreSellerOpportunity(p: ParcelFacts, focus: AgentFocus, asOf: Date): ScoreResult {
  if (p.confidential || !p.ownerName.trim()) {
    return { eligible: false, why: 'Owner record is confidential under Florida law.', version: SCORING_VERSION };
  }
  if (!focus.zips.includes(p.situsZip)) {
    return { eligible: false, why: `ZIP ${p.situsZip} is outside the agent's focus area.`, version: SCORING_VERSION };
  }
  if (!matchesPropertyFocus(p.propertyUse, focus.propertyUses)) {
    return {
      eligible: false,
      why: `Property type ${p.propertyUse} is outside the agent's specialty.`,
      version: SCORING_VERSION,
    };
  }
  if (p.largeBuilding && !focus.includeLargeBuildings) {
    return {
      eligible: false,
      why: 'Building with 10 or more units; turn on large buildings in the profile to include these.',
      version: SCORING_VERSION,
    };
  }

  const reasons: ScoreReason[] = [];
  const add = (code: string, points: number, text: string, facts: (keyof ParcelFacts)[]) =>
    reasons.push({ code, points, text, facts });

  add('in_focus', 20, `In the agent's focus area (${p.situsZip}) and property type.`, ['situsZip', 'propertyUse']);

  const mailingDiffers = normalizeAddress(p.ownerMailingAddress) !== normalizeAddress(p.situsAddress);
  if (p.ownerMailingAddress.trim() && mailingDiffers && !p.homestead) {
    add('absentee_owner', 25, 'Owner receives tax mail at another address and claims no homestead here.', [
      'ownerMailingAddress',
      'situsAddress',
      'homestead',
    ]);
    const home = (focus.homeState ?? 'FL').toUpperCase();
    const state = p.ownerMailingState.trim().toUpperCase();
    if (state && state !== home) {
      add('out_of_state_owner', 10, `Owner's mailing address is outside Florida (${state}).`, ['ownerMailingState']);
    }
  }

  if ((p.ownerKind ?? ownerKindOf(p.ownerName)) === 'estate') {
    add('estate_owner', 15, 'Owner of record is listed as an estate.', ['ownerName']);
  }

  if (!addOwnershipLength(p, add, asOf)) addTenure(p, add, asOf);

  const sale = p.recentSales?.find((s) => s.qualified || (s.price ?? 0) >= MIN_SALE_PRICE) ?? recentTransfer(p.lastTransfer);
  if (sale) {
    const soldAt = new Date(Date.UTC(sale.year, (sale.month ?? 6) - 1, 15));
    if (asOf.getTime() - soldAt.getTime() < 3 * 365.25 * 24 * 3600 * 1000) {
      const when = sale.month ? `${MONTHS[sale.month - 1]} ${sale.year}` : String(sale.year);
      add('recent_purchase', -30, `Sold in ${when}; a sale is unlikely soon.`, ['recentSales']);
    }
  }

  if (p.justValue !== undefined && (focus.minValue !== undefined || focus.maxValue !== undefined)) {
    const aboveMin = focus.minValue === undefined || p.justValue >= focus.minValue;
    const belowMax = focus.maxValue === undefined || p.justValue <= focus.maxValue;
    if (aboveMin && belowMax) add('value_in_band', 10, "Market value is within the agent's price range.", ['justValue']);
    else add('value_out_of_band', -15, "Market value is outside the agent's price range.", ['justValue']);
  }

  const raw = reasons.reduce((sum, r) => sum + r.points, 0);
  return {
    eligible: true,
    score: Math.max(0, Math.min(100, raw)),
    confidence: completeness(p),
    reasons,
    version: SCORING_VERSION,
  };
}

/** The county's transfer date as a sale, for one too new to be on the roll. */
function recentTransfer(t: LastTransfer | undefined): RecentSale | undefined {
  return t && (t.price ?? 0) >= MIN_SALE_PRICE ? { year: t.year, month: t.month, price: t.price ?? 0, qualified: false } : undefined;
}

/** Years owned that earn the full and the smaller long-ownership points. */
export const LONG_HELD_YEARS = 10;
export const HELD_YEARS = 5;

/**
 * Ownership length from the latest recorded transfer. Returns true when the date
 * settles the question, so the assessment gap is not read as well. A transfer
 * without a sale price (into a trust, between relatives) still sets a minimum:
 * the owner of record has held the home at least that long. A recent one says
 * nothing about how long the family has had it, so the gap decides.
 */
function addOwnershipLength(
  p: ParcelFacts,
  add: (code: string, points: number, text: string, facts: (keyof ParcelFacts)[]) => void,
  asOf: Date,
): boolean {
  const t = p.lastTransfer;
  if (!t) return false;
  const years = Math.floor((asOf.getUTCFullYear() * 12 + asOf.getUTCMonth() - (t.year * 12 + t.month - 1)) / 12);
  const sold = (t.price ?? 0) >= MIN_SALE_PRICE;
  if (!sold && years < HELD_YEARS) return false;
  const when = `${MONTHS[t.month - 1]} ${t.year}`;
  const text = sold ? `Last sold in ${when}, about ${years} years ago.` : `Last changed hands in ${when}, without a sale price: held at least ${years} years.`;
  if (years >= LONG_HELD_YEARS) add('owned_10_years', 30, text, ['lastTransfer']);
  else if (years >= HELD_YEARS) add('owned_5_years', 15, text, ['lastTransfer']);
  return true;
}

/** Long-ownership reasons from the assessment gap, claimed only as far as the rolls support. */
function addTenure(
  p: ParcelFacts,
  add: (code: string, points: number, text: string, facts: (keyof ParcelFacts)[]) => void,
  asOf: Date,
): void {
  const now = ratio(p.assessedValue, p.justValue);
  if (now === undefined) return;
  // seller-v4 (D-035): in a home built in the last 10 years the gap says nothing about how long it has been owned
  // (a 2020 condo assessed at 39% scored as long-held); new construction joins the roll in stages.
  if (p.yearBuilt !== undefined && asOf.getUTCFullYear() - p.yearBuilt < RECENT_BUILD_YEARS) return;
  // A homestead's 3% cap builds a gap more slowly than the 10% non-homestead cap.
  const deep = p.homestead ? 0.5 : 0.6;
  const wide = p.homestead ? 0.75 : 0.8;
  if (now > wide) return;

  const prior = p.priorAssessment;
  const before = prior ? ratio(prior.assessedValue, prior.justValue) : undefined;
  const facts: (keyof ParcelFacts)[] = ['assessedValue', 'justValue', 'homestead', 'priorAssessment'];
  if (prior && before !== undefined) {
    const both = `Assessed at ${pct(now)} of market value now and ${pct(before)} on the ${prior.year} roll.`;
    const why =
      ' Florida resets the assessment when a property changes hands, so no sale has reset it for at least two years.';
    if (now <= deep && before <= deep + 0.1) add('long_held_strong', 30, both + why, facts);
    else if (before <= wide + 0.1) add('long_held', 15, both + why, facts);
    // A gap that appeared only this year comes from a revaluation, not tenure: no points.
    return;
  }
  if (now <= deep) {
    add(
      'assessment_gap',
      10,
      `Assessed at ${pct(now)} of market value. One roll cannot show how long the owner has held it.`,
      ['assessedValue', 'justValue', 'homestead'],
    );
  }
}

/** Share of the scoring inputs that were present (0–1), rounded to 2 decimals. */
function completeness(p: ParcelFacts): number {
  const inputs = [p.justValue, p.assessedValue, p.ownerMailingAddress.trim() || undefined, p.lastTransfer ?? p.priorAssessment];
  const present = inputs.filter((v) => v !== undefined).length;
  return Math.round((present / inputs.length) * 100) / 100;
}

function normalizeAddress(a: string): string {
  return a
    .toUpperCase()
    .replace(/[.,#]/g, ' ')
    .replace(/\b(APT|UNIT|STE|SUITE)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
