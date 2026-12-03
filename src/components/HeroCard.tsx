import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { familyById, type FamilyId } from '@/content/families';
import { heroClasses } from '@/content/heroes';
import { specials } from '@/content/specials';
import { threatDefs } from '@/content/threats';
import { statIcons } from '@/content/ui';
import { familyCountsOf, heroFamilyTagSources } from '@/game/families/families';
import { STAT_KEYS } from '@/game/team/stats';
import { heroStats } from '@/game/team/team';
import type { HeroState, Roster } from '@/game/types';
import { bronze, nav, pixel, ui } from '@/theme';

import { Dialog } from './Dialog';
import { FamilyLevels } from './FamilyLevels';
import { GameIcon } from './GameIcon';
import { IconLabel } from './IconLabel';
import { Text } from './Text';

type Props = {
  hero: HeroState;
  roster: Pick<Roster, 'gear'>;
  selected?: boolean;
  onPress?: () => void;
  /** Holding the card (e.g. opening the hero's sheet). Works on a dimmed card too. */
  onLongPress?: () => void;
  /** Greyed out (e.g. knocked out on the squad screen). */
  dimmed?: boolean;
  /** Shown under the card's lines: toggles, badges. */
  children?: ReactNode;
};

/** What a family tag means when tapped: its name and what it counts towards. */
function tagInfo(family: FamilyId, count: number): { title: string; body: string } {
  const def = familyById[family];
  const body =
    def.kind === 'threat'
      ? `Answers the ${threatDefs.find((t) => t.id === def.answers)?.name ?? def.answers} threat.`
      : 'A playstyle family.';
  const tags = count === 1 ? '1 tag' : `${count} tags`;
  return { title: `${def.name} ×${count}`, body: `${body} This hero brings ${tags}; the squad's tags add up to unlock these bonuses:` };
}

/** A hero: class, level badge, tappable family tags, icon stats, special and passive. */
export function HeroCard({ hero, roster, selected, onPress, onLongPress, dimmed, children }: Props) {
  const heroClass = heroClasses[hero.classId];
  const stats = heroStats(roster, hero);
  const special = specials[hero.special];
  const tags = familyCountsOf(heroFamilyTagSources(roster, hero));
  const statKeys = STAT_KEYS;
  const [openTag, setOpenTag] = useState<{ family: FamilyId; count: number } | null>(null);
  const openInfo = openTag ? tagInfo(openTag.family, openTag.count) : null;
  return (
    <Pressable
      accessibilityRole={onPress || onLongPress ? 'button' : undefined}
      accessibilityHint={onLongPress ? 'Hold for the hero’s sheet' : undefined}
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={!onPress && !onLongPress}
      style={[styles.card, selected && styles.selected, dimmed && styles.dimmed]}>
      {/* The bronze level badge overlaps the card's top-left corner. */}
      <View style={styles.levelBadge}>
        <Text style={styles.levelText}>{String(hero.level)}</Text>
      </View>
      <View style={styles.top}>
        <GameIcon emoji={heroClass.emoji} icon={heroClass.icon} size={48} />
        <View style={styles.lines}>
          <Text style={styles.name}>{hero.name}</Text>
          <Text style={styles.sub}>{heroClass.name}</Text>
        </View>
        <View style={styles.tags}>
          {Object.entries(tags).map(([family, count]) => {
            const def = familyById[family as FamilyId];
            return (
              <Pressable
                key={family}
                accessibilityRole="button"
                accessibilityLabel={`${def.name} tag`}
                style={styles.tag}
                onPress={() => setOpenTag({ family: family as FamilyId, count })}
              >
                <GameIcon emoji={def.emoji} icon={def.icon} size={22} />
                <Text style={styles.tagCount}>{String(count)}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      <View style={styles.block}>
        <Text style={styles.caption}>Special</Text>
        <IconLabel emoji="✨" icon={special.icon} label={special.name} size={18} labelStyle={styles.special} />
        <Text style={styles.description}>{special.description}</Text>
      </View>
      <View style={styles.block}>
        <Text style={styles.caption}>Passive</Text>
        <Text style={styles.description}>{heroClass.passive}</Text>
      </View>
      {children}
      <View style={styles.stats}>
        {statKeys.map((key) => (
          <IconLabel key={key} emoji="" icon={statIcons[key]} label={String(Math.round(stats[key]))} size={20} gap={3} labelStyle={styles.statValue} />
        ))}
      </View>
      <Dialog
        visible={openTag !== null}
        onClose={() => setOpenTag(null)}
        title={openInfo?.title ?? ''}
        emoji={openTag ? familyById[openTag.family].emoji : undefined}
        icon={openTag ? familyById[openTag.family].icon : undefined}
        frameKey={openTag ? `tag|${openTag.family}` : 'tag|none'}
      >
        {openInfo && openTag ? (
          <>
            <Text style={styles.dialogBody}>{openInfo.body}</Text>
            <FamilyLevels family={openTag.family} />
          </>
        ) : null}
      </Dialog>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: pixel.outline, borderColor: ui.outline, backgroundColor: ui.surface, padding: 8, gap: 6, marginBottom: 8, marginTop: 6, marginLeft: 8 },
  selected: { borderColor: ui.blood, backgroundColor: ui.surfaceSelected },
  dimmed: { opacity: 0.45, filter: [{ grayscale: 1 }] },
  levelBadge: {
    position: 'absolute',
    top: -12,
    left: -8,
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: pixel.outline,
    borderColor: bronze.shadow,
    backgroundColor: bronze.body,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  levelText: { fontSize: 15, color: nav.ink },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  lines: { flex: 1 },
  name: { fontSize: 20 },
  sub: { fontSize: 15, color: ui.textMuted },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, maxWidth: '42%', justifyContent: 'flex-end', marginTop: 2 },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: pixel.outline,
    borderColor: ui.outline,
    backgroundColor: ui.surfaceRaised,
  },
  tagCount: { fontSize: 16 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statValue: { fontSize: 17 },
  block: { gap: 2 },
  caption: { fontSize: 12, color: ui.textMuted },
  special: { fontSize: 16, color: ui.keyword },
  description: { fontSize: 16, color: ui.textMuted, borderLeftWidth: 3, borderLeftColor: ui.outline, paddingLeft: 6 },
  dialogBody: { fontSize: 16, color: ui.textMuted },
});
