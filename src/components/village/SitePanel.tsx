import * as Haptics from 'expo-haptics';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { PixelFx } from '@/components/fx/PixelFx';
import { useFxQueue } from '@/components/fx/useFxQueue';
import { HpBar } from '@/components/HpBar';
import { ItemSlot } from '@/components/ItemSlot';
import { Panel } from '@/components/Panel';
import { Text } from '@/components/Text';
import { guildFx, workshopFx } from '@/content/fx';
import { buildings, preOddaGates, preTamsinSite, renovationIcon, sitePanel, villageNames, workshopGate } from '@/content/village';
import { workshopRules } from '@/content/story';
import { mapArt } from '@/content/ui';
import { buildProgress, hasWorkshop } from '@/game/village/build';
import { canAfford, costLine, costParts } from '@/game/village/costs';
import { useGameStore } from '@/store/gameStore';
import { ui } from '@/theme';

type Props = {
  /** Which rubble site this panel shows. */
  site: 'west' | 'east';
  /** The ✕ closes back to the roster. */
  onClose: () => void;
  /** The build tutorial's step 2: a looping glint on the build button. */
  glintBuild?: boolean;
};

/**
 * A rubble site's panel. The west site offers the workshop — build it, wait out
 * its rooms, and the hall's locked rows open. The east site stays locked for now.
 */
export function SitePanel({ site, onClose, glintBuild }: Props) {
  const profile = useGameStore((s) => s.profile);
  const startBuilding = useGameStore((s) => s.startBuilding);
  const fx = useFxQueue();
  if (!profile) return null;

  // Before Odda the sites are just rubble: nothing to do.
  if (!profile.story.flags.oddaRescued) {
    return (
      <>
        <View style={styles.header}>
          <Text style={styles.heading}>{villageNames.site}</Text>
          <Button small title="✕" accessibilityLabel="Close the site" onPress={onClose} />
        </View>
        <Text style={styles.muted}>{preOddaGates.siteLine}</Text>
      </>
    );
  }

  // Until Tamsin is rescued, the west site is just rubble too.
  if (site === 'west' && !profile.story.flags.tamsinRescued) {
    return (
      <>
        <View style={styles.header}>
          <Text style={styles.heading}>{villageNames.site}</Text>
          <Button small title="✕" accessibilityLabel="Close the site" onPress={onClose} />
        </View>
        <Text style={styles.muted}>{preTamsinSite}</Text>
      </>
    );
  }

  if (site === 'east') {
    const note = hasWorkshop(profile) ? sitePanel.clearRow.comingLater : sitePanel.clearRow.needsWorkshop;
    return (
      <>
        <View style={styles.header}>
          <Text style={styles.heading}>{villageNames.site}</Text>
          <Button small title="✕" accessibilityLabel="Close the site" onPress={onClose} />
        </View>
        <Text style={styles.muted}>{sitePanel.blurb}</Text>
        <Panel>
          <View style={styles.row}>
            <ItemSlot state="locked" size={44} accessibilityLabel={sitePanel.clearRow.title} />
            <View style={styles.lines}>
              <Text style={styles.rowTitle}>{sitePanel.clearRow.title}</Text>
              <Text style={styles.muted}>{note}</Text>
            </View>
            <Button small title={workshopGate.locked} disabled onPress={() => {}} accessibilityLabel={`${sitePanel.clearRow.title}, locked`} />
          </View>
        </Panel>
        <Text style={styles.subHeading}>Could become</Text>
        {sitePanel.couldBecome.map((name) => (
          <View key={name} style={styles.dashedRow}>
            <Text style={styles.dashedText}>{name}</Text>
            <Text style={styles.dashedText}>Later</Text>
          </View>
        ))}
        <Text style={styles.footer}>{sitePanel.footer}</Text>
      </>
    );
  }

  const ws = profile.buildings.workshop;
  const def = buildings.workshop;
  const progress = buildProgress(profile, 'workshop');

  const build = () => {
    const before = useGameStore.getState().profile?.buildings.workshop.state;
    startBuilding('workshop');
    const after = useGameStore.getState().profile?.buildings.workshop.state;
    if (after !== undefined && after !== before) {
      fx.play('build', guildFx.spend);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
  };

  return (
    <>
      <View style={styles.header}>
        <Text style={styles.heading}>{ws.state === 'none' ? villageNames.site : ws.state === 'building' ? sitePanel.buildingTitle : def.name}</Text>
        <Button small title="✕" accessibilityLabel="Close the site" onPress={onClose} />
      </View>
      {ws.state === 'none' ? (
        <>
          <Text style={styles.muted}>{sitePanel.blurb}</Text>
          <Panel>
            <View style={styles.row}>
              <ItemSlot state="ready" icon={renovationIcon} size={44} accessibilityLabel={sitePanel.buildRow.title} />
              <View style={styles.lines}>
                <Text style={styles.rowTitle}>{sitePanel.buildRow.title}</Text>
                <Text style={styles.muted}>{def.description}</Text>
              </View>
              <View>
                <Button
                  small
                  title={costLine(def.cost)}
                  disabled={!canAfford(profile, def.cost)}
                  onPress={build}
                  accessibilityLabel={`${sitePanel.buildRow.title} for ${costLine(def.cost)}`}
                />
                <View style={styles.priceRow}>
                  {costParts(profile, def.cost).map((part) => (
                    <Text key={part.label} style={[styles.price, part.short && styles.bad]}>
                      {part.label}
                    </Text>
                  ))}
                </View>
                <View pointerEvents="none" style={styles.buildFx}>
                  {fx.fxAt('build', { style: styles.fxFoot })}
                  {glintBuild ? <PixelFx name={workshopFx.buildGlint} mode="loop" style={styles.fxFoot} /> : null}
                </View>
              </View>
            </View>
          </Panel>
          <Text style={styles.subHeading}>{sitePanel.unlocksHeading}</Text>
          {sitePanel.unlocks.map((name) => (
            <View key={name} style={styles.dashedRow}>
              <Text style={styles.dashedText}>{name}</Text>
            </View>
          ))}
          <Text style={styles.subHeading}>Could become</Text>
          {sitePanel.couldBecome.map((name) => (
            <View key={name} style={styles.dashedRow}>
              <Text style={styles.dashedText}>{name}</Text>
              <Text style={styles.dashedText}>Later</Text>
            </View>
          ))}
        </>
      ) : null}
      {ws.state === 'building' && progress ? (
        <>
          <Panel>
            <HpBar hp={progress.done} maxHp={progress.needed} height={10} />
            <Text style={styles.muted}>{sitePanel.roomsExplored(progress.done, progress.needed)}</Text>
            <Text style={styles.muted}>{sitePanel.buildingLine}</Text>
          </Panel>
        </>
      ) : null}
      {ws.state === 'built' ? (
        <>
          <Text style={styles.muted}>{sitePanel.builtText}</Text>
          {sitePanel.builtUnlocks.map((u) => (
            <View key={u.name} style={styles.dashedRow}>
              <Text style={styles.dashedText}>{u.name}</Text>
              <Text style={styles.dashedText}>{u.where}</Text>
            </View>
          ))}
          {/* The workshop's first use (flow fixes §8): a torch bundle for the next woods or ravine run. */}
          <Panel>
            <View style={styles.row}>
              <ItemSlot state="ready" icon={mapArt.torch} size={44} accessibilityLabel={sitePanel.torchBundle.title} />
              <View style={styles.lines}>
                <Text style={styles.rowTitle}>{sitePanel.torchBundle.title}</Text>
                <Text style={styles.muted}>{sitePanel.torchBundle.line(workshopRules.torchBundle.torches)}</Text>
              </View>
              <View>
                <Button
                  small
                  title={sitePanel.torchBundle.button(workshopRules.torchBundle.timber)}
                  disabled={profile.torchBundle || !canAfford(profile, { gold: 0, timber: workshopRules.torchBundle.timber })}
                  onPress={() => {
                    const before = useGameStore.getState().profile?.torchBundle;
                    useGameStore.getState().makeTorchBundle();
                    if (!before && useGameStore.getState().profile?.torchBundle) fx.play('torch-bundle', workshopFx.renovate.dust);
                  }}
                  accessibilityLabel={`${sitePanel.torchBundle.title} for ${workshopRules.torchBundle.timber} timber`}
                />
                <View style={styles.priceRow}>
                  {costParts(profile, { gold: 0, timber: workshopRules.torchBundle.timber }).map((part) => (
                    <Text key={part.label} style={[styles.price, part.short && styles.bad]}>
                      {part.label}
                    </Text>
                  ))}
                </View>
                <View pointerEvents="none" style={styles.buildFx}>
                  {fx.fxAt('torch-bundle', { style: styles.fxFoot })}
                </View>
              </View>
            </View>
          </Panel>
          <Text style={styles.subHeading}>Could become</Text>
          {sitePanel.couldBecome.map((name) => (
            <View key={name} style={styles.dashedRow}>
              <Text style={styles.dashedText}>{name}</Text>
              <Text style={styles.dashedText}>Later</Text>
            </View>
          ))}
        </>
      ) : null}
      <Text style={styles.footer}>{sitePanel.footer}</Text>
    </>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heading: { fontSize: 22, flex: 1 },
  subHeading: { fontSize: 16, color: ui.textMuted, marginTop: 4 },
  muted: { color: ui.textMuted, fontSize: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  lines: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 18 },
  dashedRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: ui.rim,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  dashedText: { fontSize: 15, color: ui.textMuted },
  footer: { fontSize: 12, color: ui.textMuted, paddingVertical: 6 },
  buildFx: { position: 'absolute', left: '50%', top: '100%' },
  fxFoot: { left: 0, top: 0 },
  priceRow: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  price: { fontSize: 12, color: ui.textMuted },
  bad: { color: ui.danger },
});
