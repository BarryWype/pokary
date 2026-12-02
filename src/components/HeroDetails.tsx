import { StyleSheet, View } from 'react-native';

import { affixById } from '@/content/affixes';
import { rarityNames } from '@/content/gear';
import { heroClasses } from '@/content/heroes';
import { gearName, itemById } from '@/content/lookup';
import { specials } from '@/content/specials';
import { traitById } from '@/content/traits';
import { slotNames, statIcons, statNames } from '@/content/ui';
import { familyCountsOf, gearFamilyTags, type HeroFamilyTag } from '@/game/families/families';
import type { ConsumableDef, GearDef, GearInstance, HeroClassId, HeroState, SpecialId, StatKey, Stats } from '@/game/types';
import { sheet, ui } from '@/theme';

import { TagList } from './FamilyTags';
import { GameIcon } from './GameIcon';
import { IconLabel } from './IconLabel';
import { Text } from './Text';

type Props = {
  classId: HeroClassId;
  stats: Stats;
  traitId: string;
  specialId?: SpecialId;
  /** What the hero wears; left out, there is no Equipment section (a story ally). */
  equipment?: HeroState['equipment'];
  /** The pieces `equipment` points to (the roster's gear, or a recruit's own). */
  gear: GearInstance[];
  consumables: ConsumableDef[];
};

const STAT_ROWS: StatKey[] = ['hp', 'power', 'magic', 'armour', 'resistance', 'evasion', 'speed', 'crit'];
const GEAR_SLOTS = ['weapon', 'armor', 'helmet', 'offhand'] as const;

/**
 * A hero's read-only sheet: stats, what they wear and carry, their special,
 * passive and trait. Shown in the fight's hero panel and on a tavern recruit.
 */
export function HeroDetails({ classId, stats, traitId, specialId, equipment, gear, consumables }: Props) {
  const heroClass = heroClasses[classId];
  const trait = traitById[traitId];
  const special = specialId ? specials[specialId] : null;
  const statValue = (key: StatKey) => {
    const value = Math.round(stats[key]);
    return key === 'evasion' || key === 'crit' ? `${value}%` : String(value);
  };
  // The family tags they'd bring to the squad: their class's, and their worn gear's.
  const tagSources: HeroFamilyTag[] = [{ family: heroClass.familyTag, count: 1, source: 'class' }];
  for (const slot of GEAR_SLOTS) {
    const piece = equipment?.[slot] ? gear.find((g) => g.uid === equipment[slot]) : undefined;
    if (piece) for (const tag of gearFamilyTags(itemById[piece.itemId] as GearDef)) tagSources.push({ ...tag, source: 'gear' });
  }
  const tags = (Object.entries(familyCountsOf(tagSources)) as [HeroFamilyTag['family'], number][]).map(([family, count]) => ({ family, count }));
  return (
    <View style={styles.body}>
      <Text style={styles.caption}>Family tags</Text>
      <TagList tags={tags} testID="details-family-tags" />
      <Text style={styles.caption}>Stats</Text>
      <View style={styles.stats}>
        {STAT_ROWS.map((key) => (
          <IconLabel key={key} emoji="" icon={statIcons[key]} size={18} gap={6} style={styles.stat} label={`${statNames[key]} ${statValue(key)}`} labelStyle={styles.statText} />
        ))}
        {stats.luck > 0 ? <IconLabel emoji="🍀" size={18} gap={6} style={styles.stat} label={`Luck ${Math.round(stats.luck)}`} labelStyle={styles.statText} /> : null}
      </View>

      {special ? (
        <>
          <Text style={styles.caption}>Special</Text>
          <IconLabel emoji="✨" icon={special.icon} size={20} label={special.name} labelStyle={styles.special} />
          <Text style={styles.para}>{special.description}</Text>
        </>
      ) : null}
      <Text style={styles.caption}>Passive</Text>
      <Text style={styles.para}>{heroClass.passive}</Text>
      {trait ? (
        <>
          <Text style={styles.caption}>Trait</Text>
          <Text style={styles.para}>{`${trait.name}: ${trait.description}`}</Text>
        </>
      ) : null}

      {equipment ? (
        <>
          <Text style={styles.caption}>Equipment</Text>
          {GEAR_SLOTS.map((slot) => {
            const uid = equipment[slot];
            const piece = uid ? gear.find((g) => g.uid === uid) : undefined;
            const item = piece ? (itemById[piece.itemId] as GearDef) : null;
            const affixes = piece?.affixes.map((a) => affixText(a.id, a.value)).filter(Boolean).join(' · ');
            return (
              <GearRow
                key={slot}
                slot={slotNames[slot]}
                emoji={item?.emoji}
                icon={item?.icon}
                name={piece ? gearName(piece) : 'Empty'}
                color={piece ? sheet.rarityText[piece.rarity] : ui.textMuted}
                detail={piece ? [rarityNames[piece.rarity], affixes].filter(Boolean).join(' · ') : undefined}
              />
            );
          })}
          {consumables.length === 0 ? <GearRow slot={slotNames.consumable} name="Empty" color={ui.textMuted} /> : null}
          {consumables.map((c, i) => (
            <GearRow key={`${c.id}${i}`} slot={i === 0 ? slotNames.consumable : slotNames.potion} emoji={c.emoji} icon={c.icon} name={c.name} color={ui.text} detail={c.description} />
          ))}
        </>
      ) : null}
    </View>
  );
}

/** An affix as the sheet reads it: its name and rolled value. */
function affixText(id: string, value: number) {
  const def = affixById[id];
  if (!def) return '';
  if (!def.range) return def.name;
  return `${def.name} ${def.unit === 'pct' ? `+${value}%` : def.unit === 'm' ? `${value} m` : `+${value}`}`;
}

function GearRow({ slot, emoji, icon, name, color, detail }: { slot: string; emoji?: string; icon?: GearDef['icon']; name: string; color: string; detail?: string }) {
  return (
    <View style={styles.gear}>
      <View style={styles.gearIcon}>{emoji || icon ? <GameIcon emoji={emoji ?? ''} icon={icon} size={26} /> : null}</View>
      <View style={styles.gearText}>
        <Text style={styles.gearSlot}>{slot}</Text>
        <Text style={[styles.gearName, { color }]}>{name}</Text>
        {detail ? <Text style={styles.gearDetail}>{detail}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 6 },
  caption: { fontSize: 13, color: ui.gild, marginTop: 6 },
  para: { fontSize: 14, color: ui.text },
  special: { fontSize: 16, color: ui.keyword },
  stats: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 4 },
  stat: { width: '50%' },
  statText: { fontSize: 15 },
  gear: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  gearIcon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', backgroundColor: ui.surfaceRaised, borderWidth: 2, borderColor: ui.outline },
  gearText: { flex: 1 },
  gearSlot: { fontSize: 11, color: ui.textMuted },
  gearName: { fontSize: 15 },
  gearDetail: { fontSize: 12, color: ui.textMuted },
});
