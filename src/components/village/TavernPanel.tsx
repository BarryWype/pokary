import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { useFxQueue } from '@/components/fx/useFxQueue';
import { GameIcon } from '@/components/GameIcon';
import { ItemSlot } from '@/components/ItemSlot';
import { Panel } from '@/components/Panel';
import { Text } from '@/components/Text';
import { dishesText } from '@/content/dishes';
import { guildFx, workshopFx } from '@/content/fx';
import { heroClasses } from '@/content/heroes';
import { rosterCapByInnTier } from '@/content/roster';
import { traitById } from '@/content/traits';
import { innRenovations, renovationIcon, villageNames, workshopGate } from '@/content/village';
import { claimRecruit, hireRecruit, recruitCost, rosterCap, rosterFull } from '@/game/profile';
import type { Recruit } from '@/game/roster/recruit';
import { canWashUp } from '@/game/taverns/dishes';
import { hasWorkshop, markWorkshopUnlocksShown } from '@/game/village/build';
import { useGameStore } from '@/store/gameStore';
import { bronze, sheet, ui } from '@/theme';

type Props = {
  /** The ✕ closes back to the roster. */
  onClose: () => void;
};

/**
 * The tavern panel: the inn's renovation row on top, then the free recruit
 * (once, after the first run) and the new faces looking for work, hired for gold.
 */
export function TavernPanel({ onClose }: Props) {
  const router = useRouter();
  const profile = useGameStore((s) => s.profile);
  const updateProfile = useGameStore((s) => s.updateProfile);
  const renovateInn = useGameStore((s) => s.renovateInn);
  const fx = useFxQueue();

  // First time this panel opens after the workshop stands: a one-off glint over the row it unlocked.
  useEffect(() => {
    const ws = useGameStore.getState().profile?.buildings.workshop;
    if (ws?.state === 'built' && !ws.unlocksShown) {
      fx.play('reno-glint', workshopFx.unlockGlint);
      updateProfile(markWorkshopUnlocksShown);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!profile) return null;
  const offer = profile.freeRecruit && !profile.freeRecruit.claimed ? profile.freeRecruit.offer : null;
  const full = rosterFull(profile);
  const cost = recruitCost(profile);
  const next = innRenovations.find((r) => r.toTier === profile.innTier + 1);
  const workshop = hasWorkshop(profile);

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
      {canWashUp(profile) ? (
        <Panel>
          <View style={styles.renoRow}>
            <ItemSlot state="ready" icon={require('../../../assets/icons/alchemy/bowl-grey-ash.png')} size={44} accessibilityLabel={dishesText.washOfferTitle} />
            <View style={styles.renoLines}>
              <Text style={styles.renoTitle}>{dishesText.washOfferTitle}</Text>
              <Text style={styles.muted}>{dishesText.washOfferLine}</Text>
            </View>
            <Button small accessibilityLabel="Wash up" title={dishesText.washButton} onPress={() => router.push('/dishes')} />
          </View>
        </Panel>
      ) : null}
      {next ? (
        <Panel>
          <View style={[styles.renoRow, !workshop && styles.dimmed]}>
            <ItemSlot state={workshop ? 'ready' : 'locked'} icon={renovationIcon} size={44} accessibilityLabel={next.title} />
            <View style={styles.renoLines}>
              <Text style={styles.renoTitle}>{`${next.title} · Room for ${rosterCapByInnTier[next.toTier]} heroes`}</Text>
              <Text style={styles.muted}>{workshop ? next.description : workshopGate.note}</Text>
            </View>
            {workshop ? (
              <Button
                small
                accessibilityLabel={`Renovate: ${next.title}`}
                title={`${next.cost} gold`}
                disabled={profile.gold < next.cost}
                onPress={renovate}
              />
            ) : (
              <Button small title={workshopGate.locked} disabled onPress={() => {}} accessibilityLabel={`${next.title}, locked`} />
            )}
          </View>
          <View pointerEvents="none" style={styles.renoFx}>
            {fx.fxAt('reno-glint', { style: styles.fxFoot })}
          </View>
        </Panel>
      ) : (
        <Panel>
          <Text style={styles.muted}>The inn is restored · Nothing left to repair, for now.</Text>
        </Panel>
      )}
      {full ? (
        <Text style={styles.full}>{`The roster is full (${profile.roster.heroes.length} / ${rosterCap(profile)}). ${next ? 'Renovate the inn to make room.' : 'Make room to hire.'}`}</Text>
      ) : null}
      {offer ? (
        <>
          <Text style={styles.subHeading}>A free recruit</Text>
          <View style={styles.chip}>
            <Text style={styles.chipText}>One free recruit after your first run: pick one</Text>
          </View>
          {offer.map(({ hero, gear }, i) => (
            <RecruitRow
              key={hero.id}
              recruit={{ hero, gear }}
              button="Hire · free"
              label={`Hire ${hero.name} for free`}
              disabled={full}
              onHire={() => updateProfile((p) => claimRecruit(p, i))}
            />
          ))}
        </>
      ) : null}
      <Text style={styles.subHeading}>Looking for work</Text>
      {profile.tavern.offer.length > 0 ? (
        profile.tavern.offer.map(({ hero, gear }, i) => {
          const hired = profile.tavern.hired[i];
          return (
            <RecruitRow
              key={hero.id}
              recruit={{ hero, gear }}
              button={hired ? 'Hired' : `${cost} gold`}
              label={hired ? `${hero.name} hired` : `Hire ${hero.name} for ${cost} gold`}
              disabled={hired || full || profile.gold < cost}
              dimmed={hired}
              fx={fx.fxAt(`r${i}`, { style: styles.fxFoot })}
              onHire={() => {
                updateProfile((p) => hireRecruit(p, i));
                // A puff of dust on the card as the recruit joins.
                fx.play(`r${i}`, guildFx.hire);
              }}
            />
          );
        })
      ) : (
        <Text style={styles.muted}>No one’s looking for work yet.</Text>
      )}
      <View style={styles.footer}>
        <Text style={styles.footerText}>{`Roster ${profile.roster.heroes.length} / ${rosterCap(profile)}`}</Text>
        <Text style={styles.footerText}>New faces after your next run</Text>
      </View>
    </>
  );
}

/** A recruit: portrait, name, trait, and the hire button with its price. */
function RecruitRow({
  recruit,
  button,
  label,
  disabled,
  dimmed,
  fx,
  onHire,
}: {
  recruit: Recruit;
  button: string;
  label: string;
  disabled: boolean;
  dimmed?: boolean;
  /** An effect playing over the portrait, not dimmed with the card. */
  fx?: ReactNode;
  onHire: () => void;
}) {
  const { hero } = recruit;
  const heroClass = heroClasses[hero.classId];
  const trait = traitById[hero.trait];
  return (
    <View>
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
        <Button small title={button} disabled={disabled} onPress={onHire} accessibilityLabel={label} />
      </View>
      {fx ? (
        <View pointerEvents="none" style={styles.portraitFx}>
          {fx}
        </View>
      ) : null}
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
  renoFx: { position: 'absolute', left: '50%', top: 0 },
  chip: { alignSelf: 'flex-start', backgroundColor: ui.surfaceSelected, borderWidth: 1, borderColor: bronze.body, paddingHorizontal: 8, paddingVertical: 1, marginBottom: 6 },
  chipText: { fontSize: 13, color: bronze.highlight },
  recruit: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: ui.surface, borderWidth: 1, borderColor: ui.rim, padding: 8 },
  dimmed: { opacity: 0.45 },
  portraitFx: { position: 'absolute', left: 8 + 25, top: 8 + 50 },
  fxFoot: { left: 0, top: 0 },
  portrait: { width: 50, height: 50, backgroundColor: ui.surfaceSelected, alignItems: 'center', justifyContent: 'center' },
  lines: { flex: 1, gap: 3 },
  name: { fontSize: 15 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  traitChip: { borderWidth: 1, borderColor: sheet.emptyDash, paddingHorizontal: 6 },
  traitChipText: { fontSize: 11, color: ui.text },
  muted: { color: ui.textMuted, fontSize: 13 },
  footer: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  footerText: { fontSize: 12, color: ui.textMuted },
  full: { color: ui.danger, fontSize: 13, marginBottom: 6 },
});
