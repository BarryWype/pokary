import { actOneFx, dungeonFx, fightFx } from '@/content/fx';
import type { FxName } from '@/content/fx.generated';
import type { Element } from '@/game/elements';
import type { FightEvent } from '@/game/expeditions/simulate';

/** What sets a token's effect when a round has several for it: a fall over a heal over a special's hit over a hit. */
const RANK = { dodge: 1, hit: 2, special: 3, heal: 4, down: 5 };

type Round = {
  /** The hero's element (the infused weapon's or the class's), which colours their specials' hits. */
  elementOf: (hero: number) => Element | undefined;
  isBoss: (enemy: number) => boolean;
  /** A blast mob (the mine's sappers), for the Blastmaster lighting every fuse. */
  isBlast?: (enemy: number) => boolean;
  /** A story ally among the heroes (Tamsin): his knock-out poofs like an enemy's fall. */
  isAlly?: (hero: number) => boolean;
  enemyCount: number;
  heroCount: number;
};

/**
 * The effects a round's events play, one per token (`e0` for the first
 * enemy, `h2` for the third hero), and the heroes whose token shakes.
 * Read only from the events the round already returned: nothing here draws
 * from the fight's randomness.
 */
export function fxOfRound(events: FightEvent[], round: Round): { plays: [string, FxName][]; shakes: number[] } {
  // What each hero's hits look like this round: a special's element, a firebomb's fire.
  const hitsOf = new Map<number, { name: FxName; rank: number }>();
  for (const e of events) {
    if (e.kind === 'special') {
      const element = round.elementOf(e.hero);
      hitsOf.set(e.hero, { name: element ? fightFx.element[element] : fightFx.hit, rank: RANK.special });
    } else if (e.kind === 'consumable' && e.itemId === 'firebomb') hitsOf.set(e.hero, { name: fightFx.firebomb, rank: RANK.special });
  }

  const best = new Map<string, { name: FxName; rank: number }>();
  const put = (anchor: string, name: FxName, rank: number) => {
    if ((best.get(anchor)?.rank ?? 0) <= rank) best.set(anchor, { name, rank });
  };
  const shakes = new Set<number>();
  for (const e of events) {
    if (e.kind === 'hit') {
      const own = e.hero === null ? undefined : hitsOf.get(e.hero);
      put(`e${e.enemy}`, own?.name ?? fightFx.hit, own?.rank ?? RANK.hit);
    } else if (e.kind === 'hurt') {
      put(`h${e.hero}`, fightFx.hurt, RANK.hit);
      shakes.add(e.hero);
    } else if (e.kind === 'dodge') put(`h${e.hero}`, fightFx.dodge, RANK.dodge);
    else if (e.kind === 'heal') put(`h${e.hero}`, fightFx.heal, RANK.heal);
    else if (e.kind === 'revive') put(`h${e.hero}`, fightFx.revive, RANK.heal);
    else if (e.kind === 'enemyDown') put(`e${e.enemy}`, round.isBoss(e.enemy) ? fightFx.bossDown : fightFx.enemyDown, RANK.down);
    else if (e.kind === 'heroDown') put(`h${e.hero}`, round.isAlly?.(e.hero) ? actOneFx.tamsinDown : fightFx.heroDown, RANK.down);
    else if (e.kind === 'consumable' && e.itemId === 'smokeBomb') for (let i = 0; i < round.enemyCount; i++) put(`e${i}`, fightFx.smokeBomb, RANK.hit);
    else if (e.kind === 'consumable' && e.itemId === 'holyWater') for (let i = 0; i < round.heroCount; i++) put(`h${i}`, dungeonFx.consecrate, RANK.heal);
    else if (e.kind === 'rise') put(`e${e.enemy}`, dungeonFx.undeadRise, RANK.down);
    else if (e.kind === 'finished') put(`e${e.enemy}`, e.how === 'fire' ? dungeonFx.undeadBurn : dungeonFx.undeadRest, RANK.down);
    else if (e.kind === 'toll') put(`e${e.enemy}`, dungeonFx.bellToll, RANK.down);
    else if (e.kind === 'selfBlast') put(`e${e.enemy}`, dungeonFx.chargeBlast, RANK.down);
    else if (e.kind === 'lightFuses') {
      for (let i = 0; i < round.enemyCount; i++) if (round.isBlast?.(i)) put(`e${i}`, dungeonFx.lightFuses, RANK.hit);
    } else if (e.kind === 'roar') for (let i = 0; i < round.heroCount; i++) shakes.add(i);
  }
  return { plays: [...best].map(([anchor, { name }]) => [anchor, name]), shakes: [...shakes] };
}
