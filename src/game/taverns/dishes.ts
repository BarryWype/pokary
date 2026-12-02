import { dishesRules, type GrimeKind, type PlateKind } from '@/content/dishes';
import { larderTeaseLine } from '@/content/story';
import { squadSize } from '@/content/roster';

import { createRng } from '../generation/rng';
import type { Profile } from '../profile';
import { teaseLine } from '../story';
import { healAllCost, healAllProvisionsCost, woundsOf } from './heal';

/**
 * A plate to wash: its kind, the grime per grid cell (0 outside the plate's
 * circle, 0..1 on it), what blob kind each dirty cell is, and the grime sum at
 * the start. The plate is the grid's inscribed circle.
 */
export type Plate = { kind: PlateKind; dirt: number[]; grime: GrimeKind[]; initial: number };

export type GridPos = { x: number; y: number };

const kinds: PlateKind[] = ['trencher', 'pewter', 'clay'];

const cellIndex = (x: number, y: number) => y * dishesRules.grid + x;
/** Whether a grid cell is on the plate (the inscribed circle). */
export const onPlate = (x: number, y: number) => {
  const c = (dishesRules.grid - 1) / 2;
  const dx = x - c;
  const dy = y - c;
  return dx * dx + dy * dy <= (dishesRules.grid / 2) ** 2;
};
const inCircle = onPlate;

/** Deals the stack of dirty plates for a seed: the same seed always gives the same stack. */
export function dealPlates(seed: string): Plate[] {
  const rng = createRng(`${seed}|dishes`);
  const g = dishesRules.grid;
  return Array.from({ length: dishesRules.plates }, () => {
    const kind = kinds[rng.int(0, kinds.length - 1)];
    const dirt = new Array<number>(g * g).fill(0);
    const grime = new Array<GrimeKind>(g * g).fill('crumb');
    const c = (g - 1) / 2;
    const blobCount = rng.int(dishesRules.blobs[0], dishesRules.blobs[1]);
    for (let b = 0; b < blobCount; b++) {
      // A blob's centre, kept inside the plate's well so every blob counts.
      const cx = c + rng.int(-Math.floor(g / 4), Math.floor(g / 4));
      const cy = c + rng.int(-Math.floor(g / 4), Math.floor(g / 4));
      const roll = rng.next();
      if (roll < 0.45) {
        // Sauce smear: an elongated ellipse, dirt 0.6..1.
        const rx = 2 + rng.next() * 2;
        const ry = 0.9 + rng.next() * 0.7;
        const angle = rng.next() * Math.PI;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        for (let y = Math.max(0, Math.floor(cy - rx)); y <= Math.min(g - 1, Math.ceil(cy + rx)); y++) {
          for (let x = Math.max(0, Math.floor(cx - rx)); x <= Math.min(g - 1, Math.ceil(cx + rx)); x++) {
            if (!inCircle(x, y)) continue;
            const dx = x - cx;
            const dy = y - cy;
            const u = (dx * cos + dy * sin) / rx;
            const v = (-dx * sin + dy * cos) / ry;
            if (u * u + v * v > 1) continue;
            const i = cellIndex(x, y);
            const amount = 0.6 + rng.next() * 0.4 * (1 - (u * u + v * v) * 0.5);
            dirt[i] = Math.min(1, Math.max(dirt[i], amount));
            grime[i] = 'sauce';
          }
        }
      } else if (roll < 0.8) {
        // Grease ring: a thin arc, dirt 1 — needs more passes.
        const r = 2.5 + rng.next() * 2.5;
        const arc = Math.PI / 2 + rng.next() * Math.PI;
        const start = rng.next() * Math.PI * 2;
        for (let y = Math.max(0, Math.floor(cy - r - 1)); y <= Math.min(g - 1, Math.ceil(cy + r + 1)); y++) {
          for (let x = Math.max(0, Math.floor(cx - r - 1)); x <= Math.min(g - 1, Math.ceil(cx + r + 1)); x++) {
            if (!inCircle(x, y)) continue;
            const d = Math.hypot(x - cx, y - cy);
            if (Math.abs(d - r) > 0.6) continue;
            let a = Math.atan2(y - cy, x - cx) - start;
            a = ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
            if (a > arc) continue;
            const i = cellIndex(x, y);
            dirt[i] = Math.min(1, Math.max(dirt[i], 1));
            grime[i] = 'grease';
          }
        }
      } else {
        // Crumb: a single cell, dirt 0.4.
        if (inCircle(cx, cy)) {
          const i = cellIndex(cx, cy);
          dirt[i] = Math.min(1, Math.max(dirt[i], 0.4));
          grime[i] = 'crumb';
        }
      }
    }
    return { kind, dirt, grime, initial: dirt.reduce((sum, d) => sum + d, 0) };
  });
}

/**
 * Wipes a stroke segment (in grid units) off the plate: every cell within the
 * brush of the segment loses `wipePerCell` per cell of travel. A zero-length
 * segment removes nothing — holding still cleans nothing. Returns a new plate.
 */
export function wipe(plate: Plate, from: GridPos, to: GridPos): Plate {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  if (length === 0) return plate;
  const steps = Math.max(1, Math.ceil(length / 0.5));
  const dirt = [...plate.dirt];
  const g = dishesRules.grid;
  const r = dishesRules.brush;
  for (let s = 0; s < steps; s++) {
    const t = (s + 0.5) / steps;
    const px = from.x + (to.x - from.x) * t;
    const py = from.y + (to.y - from.y) * t;
    const stepLength = length / steps;
    for (let y = Math.max(0, Math.floor(py - r)); y <= Math.min(g - 1, Math.ceil(py + r)); y++) {
      for (let x = Math.max(0, Math.floor(px - r)); x <= Math.min(g - 1, Math.ceil(px + r)); x++) {
        if (!inCircle(x, y)) continue;
        const d = Math.hypot(x - px, y - py);
        if (d > r) continue;
        const i = cellIndex(x, y);
        dirt[i] = Math.max(0, dirt[i] - dishesRules.wipePerCell * stepLength);
      }
    }
  }
  return { ...plate, dirt };
}

/** The share of grime removed, 0..1. */
export function cleanliness(plate: Plate): number {
  if (plate.initial <= 0) return 1;
  const left = plate.dirt.reduce((sum, d) => sum + d, 0);
  return Math.max(0, Math.min(1, 1 - left / plate.initial));
}

/** A plate is done when it reaches the clean target. */
export const isClean = (plate: Plate) => cleanliness(plate) >= dishesRules.cleanTarget;

/**
 * Whether the kitchen's offer stands: some hero is wounded, and the guild can
 * afford neither Odda's gold healing nor a hot meal in provisions — the
 * dishwashing is the broke guild's way out, not a coupon. Provisions only
 * count as a way to pay once the kitchen is open; before that there are no
 * hot meals, and larder provisions must not lock a broke guild out.
 */
export const canWashUp = (profile: Profile) => {
  if (!profile.roster.heroes.some((h) => woundsOf(profile, h.id) > 0)) return false;
  if (profile.gold >= healAllCost(profile).price) return false;
  if (profile.story.flags.kitchenOpen && (profile.materials.provisions ?? 0) >= healAllProvisionsCost(profile)) return false;
  return true;
};

/**
 * Odda's line at the sink when the guild could pay but taps the kitchen
 * anyway: the larder line when it's the provisions that could pay for a hot
 * meal (only possible once the kitchen is open), else one of her usual lines
 * by seed.
 */
export const sinkTeaseLine = (profile: Profile): string => {
  const goldPays = profile.gold >= healAllCost(profile).price;
  const provisionsPay = profile.story.flags.kitchenOpen && (profile.materials.provisions ?? 0) >= healAllProvisionsCost(profile);
  if (!goldPays && provisionsPay) return larderTeaseLine;
  return teaseLine(profile.seed);
};

/** Whether any hero is wounded at all (the tavern's "Help in the kitchen" row stays visible). */
export const anyWounded = (profile: Profile) => profile.roster.heroes.some((h) => woundsOf(profile, h.id) > 0);

/**
 * Washing up at the inn: every hero's wounds cleared for free. If the wipe
 * emptied the squad, the healed heroes go back in (up to the squad size, the
 * first in front) so the guild can set out at once; a non-empty squad is
 * untouched.
 */
export function washUpHeal(profile: Profile): Profile {
  const wounds: Record<string, number> = {};
  let squad = profile.squad;
  if (squad.length === 0) {
    squad = profile.roster.heroes.slice(0, squadSize).map((h, i) => ({ heroId: h.id, row: i === 0 ? ('front' as const) : ('back' as const) }));
  }
  return { ...profile, wounds, squad };
}
