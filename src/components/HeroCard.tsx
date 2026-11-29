import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { familyById } from '@/content/families';
import { heroClasses } from '@/content/heroes';
import { specials } from '@/content/specials';
import { familyCountsOf, heroFamilyTagSources } from '@/game/families/families';
import { heroStats } from '@/game/team/team';
import type { HeroState, Roster } from '@/game/types';
import { colors, pixel, ui } from '@/theme';

import { GameIcon } from './GameIcon';
import { IconLabel } from './IconLabel';
import { Text } from './Text';

type Props = {
  hero: HeroState;
  roster: Pick<Roster, 'gear'>;
  selected?: boolean;
  onPress?: () => void;
  /** Shown under the card's lines: toggles, badges. */
  children?: ReactNode;
};

/** A hero: class, level, special, family tags and main stats. */
export function HeroCard({ hero, roster, selected, onPress, children }: Props) {
  const heroClass = heroClasses[hero.classId];
  const stats = heroStats(roster, hero);
  const special = specials[hero.special];
  const tags = familyCountsOf(heroFamilyTagSources(roster, hero));
  return (
    <Pressable accessibilityRole={onPress ? 'button' : undefined} onPress={onPress} disabled={!onPress} style={[styles.card, selected && styles.selected]}>
      <View style={styles.top}>
        <GameIcon emoji={heroClass.emoji} icon={heroClass.icon} size={40} />
        <View style={styles.lines}>
          <Text style={styles.name}>{hero.name}</Text>
          <Text style={styles.sub}>{`${heroClass.name}, level ${hero.level}`}</Text>
        </View>
        <View style={styles.tags}>
          {Object.entries(tags).map(([family, count]) => (
            <IconLabel key={family} emoji={familyById[family as keyof typeof familyById].emoji} icon={familyById[family as keyof typeof familyById].icon} label={String(count)} size={16} gap={2} labelStyle={styles.tag} />
          ))}
        </View>
      </View>
      <IconLabel emoji="✨" icon={special.icon} label={special.name} size={18} labelStyle={styles.special} />
      <Text style={styles.small}>{special.description}</Text>
      <Text style={styles.small}>{`HP ${stats.hp} · Power ${stats.power} · Magic ${stats.magic} · Armour ${stats.armour} · Speed ${stats.speed}`}</Text>
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: pixel.outline, borderColor: colors.ink, backgroundColor: ui.parchment, padding: 8, gap: 4, marginBottom: 8 },
  selected: { borderColor: ui.ember, backgroundColor: ui.parchmentShade },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  lines: { flex: 1 },
  name: { fontSize: 20 },
  sub: { fontSize: 15, color: colors.muted },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, maxWidth: 120, justifyContent: 'flex-end' },
  tag: { fontSize: 14 },
  special: { fontSize: 16, color: ui.keyword },
  small: { fontSize: 14, color: colors.muted },
});
