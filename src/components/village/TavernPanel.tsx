import * as Haptics from 'expo-haptics';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { GameIcon } from '@/components/GameIcon';
import { ItemSlot } from '@/components/ItemSlot';
import { Panel } from '@/components/Panel';
import { Text } from '@/components/Text';
import { heroClasses } from '@/content/heroes';
import { rosterCapByInnTier } from '@/content/roster';
import { traitById } from '@/content/traits';
import { innRenovations, renovationIcon, villageNames } from '@/content/village';
import { claimRecruit, rosterCap, rosterFull } from '@/game/profile';
import type { Recruit } from '@/game/roster/recruit';
import { useGameStore } from '@/store/gameStore';
import { ui } from '@/theme';

type Props = {
  /** The ✕ closes back to the roster. */
  onClose: () => void;
};

/**
 * The tavern panel: the inn's renovation row on top, then the free recruit
 * (hiring costs no gold — the tavern shows no prices on recruits).
 */
export function TavernPanel({ onClose }: Props) {
  const profile = useGameStore((s) => s.profile);
  const updateProfile = useGameStore((s) => s.updateProfile);
  const renovateInn = useGameStore((s) => s.renovateInn);
  if (!profile) return null;
  const offer = profile.freeRecruit && !profile.freeRecruit.claimed ? profile.freeRecruit.offer : null;
  const claimed = !!profile.freeRecruit?.claimed;
  const full = rosterFull(profile);
  const next = innRenovations.find((r) => r.toTier === profile.innTier + 1);

  const renovate = () => {
    const before = profile.innTier;
    renovateInn();
    const after = useGameStore.getState().profile?.innTier;
    if (after !== undefined && after !== before) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  };

  return (
    <>
      <View style={styles.header}>
        <Text style={styles.heading}>{villageNames.inn}</Text>
        <Button small title="✕" accessibilityLabel="Close the tavern" onPress={onClose} />
      </View>
      {next ? (
        <Panel>
          <View style={styles.renoRow}>
            <ItemSlot state="ready" icon={renovationIcon} size={44} accessibilityLabel={next.title} />
            <View style={styles.renoLines}>
              <Text style={styles.renoTitle}>{`${next.title} · Room for ${rosterCapByInnTier[next.toTier]} heroes`}</Text>
              <Text style={styles.muted}>{next.description}</Text>
            </View>
            <Button
              small
              accessibilityLabel={`Renovate: ${next.title}`}
              title={`${next.cost} gold`}
              disabled={profile.gold < next.cost}
              onPress={renovate}
            />
          </View>
        </Panel>
      ) : (
        <Panel>
          <Text style={styles.muted}>The inn is restored · Nothing left to repair, for now.</Text>
        </Panel>
      )}
      <Text style={styles.subHeading}>Recruits</Text>
      {offer ? (
        <>
          <View style={styles.chip}>
            <Text style={styles.chipText}>One free recruit after your last run: pick one</Text>
          </View>
          {full ? <Text style={styles.full}>{`The roster is full (${profile.roster.heroes.length} / ${rosterCap(profile)}). ${next ? 'Renovate the inn to make room.' : 'Make room to hire.'}`}</Text> : null}
          {offer.map(({ hero, gear }, i) => (
            <RecruitRow key={hero.id} recruit={{ hero, gear }} dimmed={claimed} full={full} onHire={() => updateProfile((p) => claimRecruit(p, i))} />
          ))}
        </>
      ) : (
        <Text style={styles.muted}>No one’s looking for work. New faces after your next run.</Text>
      )}
      <View style={styles.footer}>
        <Text style={styles.footerText}>{`Roster ${profile.roster.heroes.length} / ${rosterCap(profile)}`}</Text>
        <Text style={styles.footerText}>New faces after your next run</Text>
      </View>
    </>
  );
}

/** A free recruit: portrait, name, trait, and the Hire / Free button. After a claim the rest show "Moved on", dimmed; a full roster can't hire. */
function RecruitRow({ recruit, dimmed, full, onHire }: { recruit: Recruit; dimmed: boolean; full: boolean; onHire: () => void }) {
  const { hero } = recruit;
  const heroClass = heroClasses[hero.classId];
  const trait = traitById[hero.trait];
  return (
    <View style={[styles.recruit, dimmed && styles.dimmed]}>
      <View style={styles.portrait}>
        <GameIcon emoji={heroClass.emoji} icon={heroClass.icon} size={36} />
      </View>
      <View style={styles.lines}>
        <Text style={styles.name}>{`${hero.name} · ${heroClass.name}, level ${hero.level}`}</Text>
        <View style={styles.chipRow}>
          <View style={styles.traitChip}>
            <Text style={styles.traitChipText}>{trait.name}</Text>
          </View>
        </View>
        <Text style={styles.muted}>{trait.description}</Text>
      </View>
      <Button small title={dimmed ? 'Moved on' : 'Hire · free'} disabled={dimmed || full} onPress={onHire} accessibilityLabel={dimmed ? `${hero.name} moved on` : `Hire ${hero.name} for free`} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heading: { fontSize: 22 },
  subHeading: { fontSize: 16, color: ui.textMuted },
  renoRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  renoLines: { flex: 1, gap: 2 },
  renoTitle: { fontSize: 18 },
  chip: { alignSelf: 'flex-start', backgroundColor: '#2A1F12', borderWidth: 1, borderColor: '#8A6A3F', paddingHorizontal: 8, paddingVertical: 1, marginBottom: 6 },
  chipText: { fontSize: 13, color: '#FFD27A' },
  recruit: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#191413', borderWidth: 1, borderColor: '#2E2624', padding: 8 },
  dimmed: { opacity: 0.45 },
  portrait: { width: 50, height: 50, backgroundColor: ui.surfaceSelected, alignItems: 'center', justifyContent: 'center' },
  lines: { flex: 1, gap: 3 },
  name: { fontSize: 15 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  traitChip: { borderWidth: 1, borderColor: '#3A3230', paddingHorizontal: 6 },
  traitChipText: { fontSize: 11, color: ui.text },
  muted: { color: ui.textMuted, fontSize: 13 },
  footer: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  footerText: { fontSize: 12, color: ui.textMuted },
  full: { color: ui.danger, fontSize: 13, marginBottom: 6 },
});
