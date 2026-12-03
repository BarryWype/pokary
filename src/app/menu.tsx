import Constants from 'expo-constants';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BronzeFrame } from '@/components/BronzeFrame';
import { Button } from '@/components/Button';
import { PixelFx } from '@/components/fx/PixelFx';
import { useScreenFocused } from '@/components/fx/useScreenFocused';
import { StoryCard } from '@/components/StoryCard';
import { Text } from '@/components/Text';
import { TiledImage } from '@/components/TiledImage';
import { menuFx } from '@/content/fx';
import type { StoryCardDef } from '@/content/story';
import { mapArt } from '@/content/ui';
import { hasProgress, menuLead, storyReplay } from '@/game/menu';
import { useGameStore } from '@/store/gameStore';
import { bronze, ui } from '@/theme';

/** How far past the title's sides the braziers stand (their foot, in pt). */
const BRAZIER_OUT = 30;

/** A menu button in its own small bronze frame. */
function Item({ frameKey, children }: { frameKey: string; children: ReactNode }) {
  return (
    <BronzeFrame size="small" frameKey={`menu|${frameKey}`} style={styles.item}>
      {children}
    </BronzeFrame>
  );
}

/**
 * The main menu: where every launch lands, and what the cog opens mid-game.
 * Continue (or Resume) picks the game up where it was; a new game asks first
 * when it would erase a save. The settings are the game's few switches.
 */
export default function Menu() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const fromGame = from === 'game';
  const profile = useGameStore((s) => s.profile);
  const run = useGameStore((s) => s.run);
  const offer = useGameStore((s) => s.offer);
  const enter = useGameStore((s) => s.enter);
  const newGame = useGameStore((s) => s.newGame);
  const beginOffer = useGameStore((s) => s.beginOffer);
  const updateProfile = useGameStore((s) => s.updateProfile);
  const [confirming, setConfirming] = useState(false);
  const focused = useScreenFocused();
  const [note, setNote] = useState<string | null>(null);
  // "Replay the story so far" plays every seen card in order, changing nothing.
  const [replay, setReplay] = useState<StoryCardDef[] | null>(null);
  const save = { profile, run, offer };
  const lead = menuLead(save, fromGame);
  const replayCards = storyReplay(save);

  const goOn = () => {
    enter();
    router.replace('/');
  };
  const startOver = () => {
    newGame();
    setConfirming(false);
    if (fromGame) router.dismissAll();
    router.replace('/');
  };
  const fresh = () => {
    beginOffer();
    goOn();
  };

  return (
    <View style={styles.screen}>
      <TiledImage source={mapArt.stone} />
      <View pointerEvents="none" style={styles.vignette} />
      <ScrollView contentContainerStyle={[styles.page, { paddingTop: insets.top + 32, paddingBottom: insets.bottom + 24 }]}>
        <View>
          {/* Two braziers burn at the title's sides, behind it. */}
          {focused ? (
            <View pointerEvents="none" style={styles.braziers}>
              <PixelFx name={menuFx.brazier} mode="loop" style={styles.foot} />
              <PixelFx name={menuFx.brazier} mode="loop" style={[styles.foot, styles.right]} />
            </View>
          ) : null}
          <Text style={styles.title}>Pocket Mercenaries</Text>
        </View>
        <Text style={styles.tagline}>Hire a squad of three, then take them into the dark.</Text>

        <BronzeFrame size="large" frameKey="menu|panel" style={styles.panelFrame}>
          <View style={styles.panel}>
            {confirming ? (
              <>
                <Text style={styles.warn}>Start over? Your guild, its heroes, its gold and any run in progress will be erased.</Text>
                <Item frameKey="erase">
                  <Button title="Erase and start over" color={ui.blood} onPress={startOver} />
                </Item>
                <Item frameKey="keep">
                  <Button title="Keep my game" onPress={() => setConfirming(false)} />
                </Item>
              </>
            ) : (
              <>
                {lead === 'resume' ? (
                  <Item frameKey="resume">
                    <Button title="Resume" onPress={() => router.back()} />
                  </Item>
                ) : lead === 'continue' ? (
                  <Item frameKey="continue">
                    <Button title="Continue" onPress={goOn} />
                  </Item>
                ) : null}
                <Item frameKey="new">
                  <Button title="New game" onPress={() => (hasProgress(save) ? setConfirming(true) : fresh())} />
                </Item>
                {profile ? (
                  <>
                    <Text style={styles.section}>Settings</Text>
                    <Item frameKey="legend">
                      <Button
                        small
                        title="Show the map legend again"
                        onPress={() => {
                          updateProfile((p) => ({ ...p, seenMapLegend: false }));
                          setNote('The legend will open on your next visit to the map.');
                        }}
                      />
                    </Item>
                    <Item frameKey="tutorial">
                      <Button
                        small
                        title="Show the first-fight help again"
                        onPress={() => {
                          updateProfile((p) => ({ ...p, seenTutorial: false }));
                          setNote('The help will open at the start of your next fight.');
                        }}
                      />
                    </Item>
                    <Item frameKey="build-tutorial">
                      <Button
                        small
                        title="Show the build tutorial again"
                        onPress={() => {
                          updateProfile((p) => ({ ...p, seenBuildTutorial: false }));
                          setNote('The build help will open next time you visit the hall.');
                        }}
                      />
                    </Item>
                    {replayCards.length > 0 ? (
                      <Item frameKey="replay">
                        <Button small title="Replay the story so far" onPress={() => setReplay(replayCards)} />
                      </Item>
                    ) : null}
                    {__DEV__ ? (
                      <Item frameKey="act-two">
                        <Button
                          small
                          title="Open Act II"
                          onPress={() => {
                            updateProfile((p) => ({ ...p, story: { ...p.story, flags: { ...p.story.flags, actTwo: true } } }));
                            setNote('Act II is open: the caves show on the Dungeons list.');
                          }}
                        />
                      </Item>
                    ) : null}
                    {note ? <Text style={styles.note}>{note}</Text> : null}
                  </>
                ) : null}
              </>
            )}
          </View>
        </BronzeFrame>

        <Text style={styles.credits}>
          {`Version ${Constants.expoConfig?.version ?? '?'} · Icons: Anvil's RPG icons by Ponk (CC BY 4.0) · Alegreya (SIL OFL)`}
        </Text>
      </ScrollView>
      {replay ? <StoryCard cards={replay} onDone={() => setReplay(null)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ui.background },
  vignette: { ...StyleSheet.absoluteFill, backgroundImage: 'radial-gradient(ellipse closest-side at 50% 45%, rgba(7,5,5,0.15) 40%, rgba(7,5,5,0.85) 100%)' },
  page: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, gap: 18 },
  title: { fontSize: 42, textAlign: 'center', color: ui.text, textShadowColor: ui.outline, textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 },
  tagline: { fontSize: 15, color: ui.textMuted, textAlign: 'center' },
  braziers: { position: 'absolute', left: -BRAZIER_OUT, right: -BRAZIER_OUT, bottom: 0 },
  foot: { left: 0, top: 0 },
  right: { left: '100%' },
  panelFrame: { alignSelf: 'stretch', maxWidth: 360, width: '100%' },
  panel: { gap: 14, padding: 18, backgroundColor: ui.surface, borderWidth: 2, borderColor: ui.outline },
  item: { alignSelf: 'stretch' },
  section: { fontSize: 16, color: bronze.highlight, marginTop: 6 },
  note: { fontSize: 13, color: ui.textMuted },
  warn: { fontSize: 16, color: ui.danger },
  credits: { fontSize: 11, color: ui.textMuted, textAlign: 'center' },
});
