import type { DoseRelation } from '@/lib/types/database';

export const INJECTION_ROUTES = [
  'IV',
  'IM',
  'IV / IM',
  'Slow IV Infusion',
  'IV Infusion',
  'IV (Diluted)',
  'IM / Intra-articular',
  'SC',
] as const;

export type InjectionRoute = (typeof INJECTION_ROUTES)[number];

/**
 * Formats boolean morning/afternoon/night schedule into clear human-readable words
 * (e.g. "Morning & Night") instead of numeric "1-0-1" shorthand.
 */
export function formatDosageTimingWords(
  morning: boolean,
  afternoon: boolean,
  night: boolean,
  drugType?: string,
  days?: number
): string {
  const slots: string[] = [];
  if (morning) slots.push('Morning');
  if (afternoon) slots.push('Afternoon');
  if (night) slots.push('Night');

  const isInjection = drugType?.toLowerCase() === 'injection';

  if (isInjection) {
    if (slots.length === 0) return 'STAT (Single Dose)';
    if (slots.length === 1 && (days === undefined || days <= 1) && morning) {
      return 'STAT (Single Dose)';
    }
    if (slots.length === 1) return `${slots[0]} (Once Daily)`;
    if (slots.length === 2) return `${slots[0]} & ${slots[1]}`;
    return 'Morning, Afternoon & Night';
  }

  if (slots.length === 0) return 'As Needed (SOS)';
  if (slots.length === 1) return `${slots[0]} Only`;
  if (slots.length === 2) return `${slots[0]} & ${slots[1]}`;
  return 'Morning, Afternoon & Night';
}

/**
 * Packs an injection's base unit & administration route into `custom_unit`
 * so route persists cleanly without requiring database column migrations.
 */
export function encodeCustomUnitWithRoute(unit?: string, route?: string): string | undefined {
  const cleanUnit = unit?.trim();
  const cleanRoute = route?.trim();
  if (!cleanUnit && !cleanRoute) return undefined;
  if (!cleanRoute) return cleanUnit;
  return `${cleanUnit || 'vial'}|${cleanRoute}`;
}

export function decodeCustomUnitAndRoute(customUnit?: string): { unit?: string; route?: string } {
  if (!customUnit) return {};
  const [unitPart, routePart] = customUnit.split('|').map((s) => s.trim());
  return {
    unit: unitPart || undefined,
    route: routePart || undefined,
  };
}

export function inferInjectionRoute(drugName: string, customUnit?: string): string {
  const decoded = decodeCustomUnitAndRoute(customUnit);
  if (decoded.route) return decoded.route;

  const lower = drugName.toLowerCase();
  if (lower.includes('intra-articular')) return 'IM / Intra-articular';
  if (lower.includes('slow infusion') || lower.includes('in 100ml') || lower.includes('infusion')) {
    return 'Slow IV Infusion';
  }
  if (lower.includes('dilution')) return 'IV (Diluted)';
  if (lower.includes('iv/im') || lower.includes('iv / im')) return 'IV / IM';
  if (/\bim\b/.test(lower)) return 'IM';
  if (/\biv\b/.test(lower)) return 'IV';
  if (/\bsc\b/.test(lower)) return 'SC';
  return 'IV / IM';
}

export function formatPrescriptionUnit(
  drugType: string,
  drugName: string,
  customUnit?: string
): string {
  const type = drugType?.toLowerCase() || 'tablet';
  const decoded = decodeCustomUnitAndRoute(customUnit);

  if (type === 'syrup') return '5 ml (Syrup)';
  if (type === 'capsule') return '1 Cap';
  if (type === 'injection') {
    const u = (decoded.unit || '').toLowerCase();
    const lower = drugName.toLowerCase();
    if (u === 'infusion' || lower.includes('100ml') || lower.includes('infusion')) return '1 Infusion';
    if (u === 'ampoule' || lower.includes('ampoule') || lower.includes('ketorolac') || lower.includes('piroxicam') || lower.includes('emeset') || lower.includes('tramadol') || lower.includes('perinorm') || lower.includes('lasix') || lower.includes('deriphylline') || lower.includes('clonidine') || lower.includes('gentamicin')) {
      return '1 Ampoule';
    }
    return '1 Vial';
  }
  if (type === 'other') {
    if (decoded.unit) return `1 ${decoded.unit.charAt(0).toUpperCase()}${decoded.unit.slice(1)}`;
    const lower = drugName.toLowerCase();
    if (lower.includes('sachet')) return '1 Sachet';
    if (lower.includes('inhaler')) return '2 Puffs';
    return '1 Unit';
  }
  return '1 Tab';
}

export function formatFoodOrRouteLabel(
  drugType: string,
  relation: DoseRelation,
  drugName: string,
  customUnit?: string
): string {
  if (drugType?.toLowerCase() === 'injection') {
    return `Route: ${inferInjectionRoute(drugName, customUnit)}`;
  }
  return relation === 'before_food' ? 'Before Food' : 'After Food';
}

export function formatDurationLabel(days: number, drugType?: string, morning?: boolean, afternoon?: boolean, night?: boolean): string {
  const count = (morning ? 1 : 0) + (afternoon ? 1 : 0) + (night ? 1 : 0);
  if (drugType?.toLowerCase() === 'injection' && days <= 1 && count <= 1) {
    return 'Single Dose (STAT)';
  }
  return `${days} ${days === 1 ? 'Day' : 'Days'}`;
}
