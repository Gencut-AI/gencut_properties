import type { BusinessProfile } from '@gencut/services';
import type { ProfileFormValues } from './actions.ts';

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

export function profileToFormValues(p: BusinessProfile | null): ProfileFormValues {
  return {
    licenseeName: p?.licenseeName ?? '',
    brokerageName: p?.brokerageName ?? '',
    licenseNumber: p?.licenseNumber ?? '',
    officeAddress: p?.officeAddress ?? '',
    phone: p?.phone ?? '',
    market: p?.market ?? 'miami-dade',
    specialty: p?.specialty ?? '',
    focusZips: p?.focusZips.join(' ') ?? '',
    // A new agent starts with the common residential types ticked; one less thing to work out.
    propertyUses: p ? [...p.propertyUses] : ['single_family', 'condo', 'townhouse'],
    minValue: p?.minValue != null ? usd.format(p.minValue) : '',
    maxValue: p?.maxValue != null ? usd.format(p.maxValue) : '',
    includeLargeBuildings: p?.includeLargeBuildings ?? false,
  };
}

export function formatPriceBand(min: number | null, max: number | null): string | null {
  if (min == null && max == null) return null;
  if (min != null && max != null) return `${usd.format(min)} to ${usd.format(max)}`;
  return min != null ? `From ${usd.format(min)}` : `Up to ${usd.format(max as number)}`;
}
