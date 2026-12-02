import { materials, type MaterialId } from '@/content/materials';

// What anything built or bought at the village costs: gold plus any banked
// materials (the workshop's timber, the renovations' stone). One helper checks
// a cost and one charges it, shared by startBuilding, renovateInn and the
// shop's upgrade. Pure; the store actions wrap these.

/** A price in gold plus any materials. */
export type Cost = { gold: number } & Partial<Record<MaterialId, number>>;

/** How much of a cost's part the profile holds. */
const held = (profile: { gold: number; materials: Partial<Record<MaterialId, number>> }, id: keyof Cost): number =>
  id === 'gold' ? profile.gold : (profile.materials[id as MaterialId] ?? 0);

/** Whether the profile can pay every part of the cost. */
export const canAfford = (profile: { gold: number; materials: Partial<Record<MaterialId, number>> }, cost: Cost): boolean =>
  (Object.entries(cost) as [keyof Cost, number][]).every(([id, n]) => held(profile, id) >= (n ?? 0));

/** Charges every part of the cost. Refuses (returns the profile unchanged) when any part is short. */
export function pay<P extends { gold: number; materials: Partial<Record<MaterialId, number>> }>(profile: P, cost: Cost): P {
  if (!canAfford(profile, cost)) return profile;
  const materialsPaid = { ...profile.materials };
  for (const [id, n] of Object.entries(cost) as [keyof Cost, number][]) {
    if (id === 'gold') continue;
    materialsPaid[id as MaterialId] = (materialsPaid[id as MaterialId] ?? 0) - (n ?? 0);
  }
  return { ...profile, gold: profile.gold - (cost.gold ?? 0), materials: materialsPaid };
}

/** One part of a cost, as a row shows it. */
export type CostPart = { label: string; short: boolean };

/** The cost's parts, every non-zero one, each marked when the profile is short of it. */
export function costParts(profile: { gold: number; materials: Partial<Record<MaterialId, number>> }, cost: Cost): CostPart[] {
  return (Object.entries(cost) as [keyof Cost, number][])
    .filter(([, n]) => (n ?? 0) > 0)
    .map(([id, n]) => ({ label: id === 'gold' ? `${n}g` : `${n} ${materials[id as MaterialId].name.toLowerCase()}`, short: held(profile, id) < (n ?? 0) }));
}

/** The cost's price line, e.g. "80g · 10 stone". */
export const costLine = (cost: Cost): string => costParts({ gold: Number.MAX_SAFE_INTEGER, materials: {} }, cost).map((p) => p.label).join(' · ');
