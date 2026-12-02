import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { elementInfo } from '@/content/elements';
import { mobById } from '@/content/enemies';
import { heroClasses } from '@/content/heroes';
import { itemById } from '@/content/lookup';
import { specials } from '@/content/specials';
import { enemyLooks } from '@/content/ui';
import type { Element } from '@/game/elements';
import type { PartyMember } from '@/game/expeditions/simulate';
import { specialTarget, type FightView } from '@/game/fight/fight';
import type { EnemyInfo, EnemyMove } from '@/game/fight/inspect';
import type { GearDef, Roster, SpecialUses, Stats } from '@/game/types';
import { ui } from '@/theme';

import { Dialog } from './Dialog';
import { HeroDetails } from './HeroDetails';
import { HpBar } from './HpBar';
import { IconLabel } from './IconLabel';
import { Text } from './Text';

/** What a long press on the fight screen opened. */
export type Inspecting =
  | { kind: 'special'; heroId: string }
  | { kind: 'consumable'; heroId: string }
  | { kind: 'hero'; index: number }
  | { kind: 'enemy'; index: number };

type Props = {
  inspecting: Inspecting | null;
  view: FightView;
  /** The party as it walked in, in the view's hero order: stats and gear for the fight. */
  members: PartyMember[];
  roster: Roster;
  /** The held enemy's panel data, or null once it is gone. */
  enemyInfoAt: (index: number) => EnemyInfo | null;
  /** Orders waiting for the next round. */
  queued: (kind: 'special' | 'consumable', heroId: string) => boolean;
  onClose: () => void;
};

const pct = (share: number) => `${Math.round(share * 100)}%`;
const times = (n: number) => `×${Number(n.toFixed(2))}`;
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const seconds = (s: number) => `${s.toFixed(1)} s`;

const usesWhen: Record<SpecialUses, string> = { perFight: 'this fight', perExpedition: 'this run', betweenFights: 'between fights' };

/**
 * The fight's read-only panels, opened by holding a special, a consumable, a
 * hero or an enemy: nothing in them changes the fight. The screen stops the
 * clock while one is open.
 */
export function FightInspect({ inspecting, view, members, roster, enemyInfoAt, queued, onClose }: Props) {
  const panel = inspecting ? panelOf(inspecting, { view, members, roster, enemyInfoAt, queued }) : null;
  return (
    <Dialog
      visible={panel !== null}
      onClose={onClose}
      title={panel?.title ?? ''}
      emoji={panel?.emoji}
      icon={panel?.icon}
      frameKey={inspecting ? `inspect|${inspecting.kind}|${'heroId' in inspecting ? inspecting.heroId : inspecting.index}` : 'inspect|none'}
    >
      {panel ? (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.body} testID={`inspect-${inspecting!.kind}`}>
          {panel.body}
        </ScrollView>
      ) : null}
    </Dialog>
  );
}

type Ctx = Omit<Props, 'inspecting' | 'onClose'>;
type Panel = { title: string; emoji?: string; icon?: GearDef['icon']; body: ReactNode };

function panelOf(what: Inspecting, ctx: Ctx): Panel | null {
  if (what.kind === 'special' || what.kind === 'consumable') {
    const hero = ctx.view.heroes.find((h) => h.heroId === what.heroId);
    if (!hero) return null;
    return what.kind === 'special' ? specialPanel(hero, ctx) : consumablePanel(hero, ctx);
  }
  if (what.kind === 'hero') {
    const hero = ctx.view.heroes[what.index];
    const member = ctx.members[what.index];
    return hero && member ? heroPanel(hero, member, ctx) : null;
  }
  const enemy = ctx.view.enemies[what.index];
  const info = ctx.enemyInfoAt(what.index);
  return enemy && info ? enemyPanel(enemy, info, ctx) : null;
}

type ViewHero = FightView['heroes'][number];
type ViewEnemy = FightView['enemies'][number];

function specialPanel(hero: ViewHero, ctx: Ctx): Panel | null {
  if (!hero.special) return null;
  const def = specials[hero.special];
  const target = specialTarget(def);
  const uses = Number.isFinite(hero.specialUses)
    ? `${hero.specialUses} ${hero.specialUses === 1 ? 'use' : 'uses'} left ${usesWhen[def.uses]}`
    : 'Never runs out';
  const status = hero.out
    ? `${hero.name} is down.`
    : ctx.queued('special', hero.heroId)
      ? 'Queued: it plays at the start of the next round.'
      : hero.specialReady
        ? 'Ready: tap it to play it.'
        : 'Not ready now.';
  return {
    title: def.name,
    emoji: '✨',
    icon: def.icon,
    body: (
      <>
        <Text style={styles.sub}>{`${hero.name}'s special`}</Text>
        <Text style={styles.para}>{def.description}</Text>
        <Line label="Uses" value={uses} />
        <Line
          label="Target"
          value={target === 'enemy' ? 'Your focused enemy, or one you pick' : target === 'fallenAlly' ? 'A fallen ally you pick' : 'None: it plays at once'}
        />
        <Text style={[styles.note, hero.out && styles.warn]}>{status}</Text>
      </>
    ),
  };
}

function consumablePanel(hero: ViewHero, ctx: Ctx): Panel | null {
  const item = hero.consumable ? itemById[hero.consumable] : null;
  if (!item) return null;
  const left = hero.consumableCharges + (hero.potionLeft ? 1 : 0);
  return {
    title: item.name,
    emoji: item.emoji,
    icon: item.icon,
    body: (
      <>
        <Text style={styles.sub}>{`${hero.name}'s consumable`}</Text>
        {item.description ? <Text style={styles.para}>{item.description}</Text> : null}
        <Line label="Left" value={String(left)} />
        {hero.potionLeft ? <Text style={styles.note}>The second potion is still to drink.</Text> : null}
        {ctx.queued('consumable', hero.heroId) ? <Text style={styles.note}>Queued: it plays at the start of the next round.</Text> : null}
        {hero.out ? <Text style={[styles.note, styles.warn]}>{`${hero.name} is down.`}</Text> : null}
      </>
    ),
  };
}

/** A hero's clock state, in words. */
function tempo(a: { hasted: boolean; slowed: boolean; frozen: boolean }) {
  return [a.frozen && 'Frozen', a.slowed && 'Slowed', a.hasted && 'Hasted'].filter((s): s is string => !!s);
}

function heroPanel(hero: ViewHero, member: PartyMember, ctx: Ctx): Panel {
  const heroClass = heroClasses[member.classId];
  const state = ctx.roster.heroes.find((h) => h.id === member.heroId);
  const stats: Stats = {
    hp: member.maxHp,
    power: member.power,
    magic: member.magic,
    armour: member.armour,
    resistance: member.resistance,
    evasion: member.evasion,
    speed: member.speed,
    crit: member.crit,
    luck: member.luck,
  };
  return {
    title: hero.name,
    emoji: heroClass.emoji,
    icon: heroClass.icon,
    body: (
      <>
        <Text style={styles.sub}>
          {hero.ally ? 'A friend fighting beside you' : `${heroClass.name}${state ? ` · level ${state.level}` : ''} · ${hero.row} row`}
        </Text>
        <View style={styles.hpRow}>
          <HpBar hp={hero.hp} maxHp={hero.maxHp} height={8} />
          <Text style={styles.small}>{`${Math.max(0, Math.round(hero.hp))}/${hero.maxHp} HP${hero.ally ? '' : ` · acts every ${seconds(hero.actionTime)}`}`}</Text>
        </View>
        {hero.out || tempo(hero).length > 0 ? (
          <Text style={[styles.note, styles.warn]}>{[hero.out ? 'Down' : null, ...tempo(hero)].filter(Boolean).join(' · ')}</Text>
        ) : null}
        <HeroDetails
          classId={member.classId}
          stats={stats}
          traitId={member.traitId}
          specialId={member.special}
          equipment={hero.ally ? undefined : state?.equipment}
          gear={ctx.roster.gear}
          consumables={[member.consumable, member.potion].filter((c): c is NonNullable<typeof c> => !!c)}
        />
        {hero.ally ? null : <Text style={styles.note}>Gear and consumables change between fights, on the hero sheet.</Text>}
      </>
    ),
  };
}

function enemyPanel(enemy: ViewEnemy, info: EnemyInfo, ctx: Ctx): Panel {
  const look = enemyLooks[enemy.tags[0]] ?? enemyLooks.default;
  const down = enemy.hp <= 0;
  const now: string[] = [];
  if (enemy.mound !== null) now.push(`a mound, rising in ${Math.ceil(enemy.mound)} s`);
  else if (down) now.push('down');
  if (!down && enemy.windUp !== null) now.push(`winding up ${enemy.windUpName ?? 'a blow'}: lands in ${seconds(enemy.windUp)}`);
  const intent = enemy.intent;
  if (!down && intent) now.push(intent === 'all' ? 'aiming at every hero' : `aiming at ${ctx.view.heroes[intent.hero]?.name ?? 'a hero'}`);
  if (!down && enemy.staggered) now.push('staggered: skips its next action');
  now.push(...tempo(enemy).map((s) => s.toLowerCase()));
  if (enemy.rose > 0) now.push(enemy.rose === 1 ? 'has risen once' : `has risen ${enemy.rose} times`);
  const defence = info.damageType === 'magic' ? 'Resistance' : 'Armour';
  return {
    title: capital(enemy.name),
    emoji: look.emoji,
    icon: look.icon,
    body: (
      <>
        <Text style={styles.sub}>{[...info.families.map(capital), enemy.isBoss ? 'Boss' : null].filter(Boolean).join(' · ')}</Text>
        <View style={styles.hpRow}>
          <HpBar hp={enemy.hp} maxHp={enemy.maxHp} height={8} />
          <Text style={styles.small}>{`${Math.max(0, Math.round(enemy.hp))}/${enemy.maxHp} HP · acts every ${seconds(enemy.actionTime)}`}</Text>
        </View>
        {now.length > 0 ? <Text style={[styles.note, styles.warn]}>{capital(now.join(' · '))}</Text> : null}

        <Text style={styles.caption}>Attacks</Text>
        <Line label="Hits" value={`about ${info.damage} ${info.damageType === 'magic' ? 'Magic' : 'Power'} damage; ${defence} softens it`} />
        <Line label="Reach" value={info.reachesBack ? 'any row' : 'the front row only, while anyone stands there'} />
        {info.moves.map((move, i) => (
          <MoveLine key={`${move.kind}${i}`} move={move} />
        ))}

        <Text style={styles.caption}>Defence</Text>
        <Line label="Armour" value={info.armour ? `blocks ${pct(info.armour.power)} of a Power hit, ${pct(info.armour.magic)} of a Magic one; Pierce goes through` : 'none'} />
        {info.element ? <ElementLines info={info} element={info.element} /> : <Line label="Element" value="none" />}
      </>
    ),
  };
}

function ElementLines({ info, element }: { info: EnemyInfo; element: Element }) {
  const el = elementInfo[element];
  return (
    <>
      <View style={styles.line}>
        <Text style={styles.lineLabel}>Element</Text>
        <IconLabel emoji={el.emoji} size={16} label={el.name} labelStyle={styles.lineValue} />
      </View>
      {info.weakTo ? (
        <Line label="Weak to" value={`${elementInfo[info.weakTo.element].name} weapons (${times(info.weakTo.multiplier)} damage)`} />
      ) : null}
      {info.resists ? (
        <Line label="Resists" value={`${elementInfo[info.resists.element].name} weapons (${times(info.resists.multiplier)} damage)`} />
      ) : null}
      {info.unprotectedMultiplier ? (
        <Line label="Danger" value={`its hits deal ${times(info.unprotectedMultiplier)} to heroes with no ${el.name.toLowerCase()} protection`} />
      ) : null}
    </>
  );
}

/** One of an enemy's moves, in a line. */
function MoveLine({ move }: { move: EnemyMove }) {
  switch (move.kind) {
    case 'strike':
      return <Line label="Strike" value="one hero at a time" />;
    case 'windUp':
      return <Line label={move.name} value={`every hit winds up for ${seconds(move.seconds)} first (the red rim)`} />;
    case 'blast':
      return (
        <Line
          label={move.name}
          value={`winds up for ${seconds(move.seconds)}, then hits every hero for ${pct(move.share)} of its damage; downed mid-fuse, it blows up its own side for ${pct(move.ownShare)}`}
        />
      );
    case 'sweep':
      return <Line label={move.name} value={`winds up for ${seconds(move.seconds)}, then hits every hero for ${pct(move.share)} of its damage`} />;
    case 'enrage':
      return <Line label="Enrage" value={`below half HP, hits ${times(move.multiplier)} harder and acts faster`} />;
    case 'roar':
      return <Line label="Roar" value={`once, below ${pct(move.atHpShare)} HP: every hero's gauge empties`} />;
    case 'toll':
      return (
        <Line
          label="Toll"
          value={`at ${move.atHpShares.map(pct).join(' and ')} HP: every mound rises at once, and it may call ${mobById[move.summon]?.name ?? 'help'}`}
        />
      );
    case 'lightFuses':
      return (
        <Line
          label="Light the fuses"
          value={`at ${move.atHpShares.map(pct).join(' and ')} HP: every charge starts burning, and it may call a ${mobById[move.summon]?.name ?? 'helper'}`}
        />
      );
    case 'aura':
      return <Line label="Command" value={`its allies act ${pct(move.haste - 1)} faster while it stands`} />;
    case 'restless':
      return (
        <Line
          label="Restless"
          value={`falls into a mound and rises ${seconds(move.seconds)} later at ${pct(move.hpShare)} HP${move.times > 1 ? `, up to ${move.times} times` : ''}, unless a fire or Faith hit finishes it`}
        />
      );
  }
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.line}>
      <Text style={styles.lineLabel}>{label}</Text>
      <Text style={styles.lineValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flexShrink: 1 },
  body: { gap: 6 },
  sub: { fontSize: 15, color: ui.textMuted },
  para: { fontSize: 16, color: ui.text },
  note: { fontSize: 14, color: ui.textMuted },
  warn: { color: ui.danger },
  small: { fontSize: 13, color: ui.textMuted },
  hpRow: { gap: 3 },
  caption: { fontSize: 13, color: ui.gild, marginTop: 6 },
  line: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  lineLabel: { fontSize: 14, color: ui.keyword, width: 92 },
  lineValue: { fontSize: 14, color: ui.text, flex: 1 },
});
