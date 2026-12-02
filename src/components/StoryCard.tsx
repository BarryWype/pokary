import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState } from 'react';
import { Image, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { preload, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, type AudioSource } from 'expo-audio';

import type { StoryCardDef } from '@/content/story';
import { narrationRules } from '@/content/story';

import { BronzeFrame } from './BronzeFrame';
import { Button } from './Button';
import { Text } from './Text';
import { bronze, ui } from '@/theme';

type Props = {
  /** The cards to play, in order. */
  cards: StoryCardDef[];
  /** Called as each card is shown (to record it in story.seenCards). */
  onShow?: (card: StoryCardDef) => void;
  /** Called when the sequence ends (the last card's tap, or Skip). */
  onDone: () => void;
};

/** The portrait's box, in pt. */
const PORTRAIT = 104;

/**
 * Whether a tap has started audio this session. Browsers block audio that
 * doesn't start from a user gesture, so on the web a sequence with a voice
 * opens on a plain "Begin" card until this is set. iOS and Android need no tap.
 */
let audioUnlocked = false;

/** The narration mute toggle, kept outside the game save (no save migration) and cached for the session. */
const MUTED_KEY = 'narrationMuted';
let narrationMuted: boolean | null = null;

const speakerIcons = {
  on: require('../../assets/icons/ui/speaker_on.png'),
  off: require('../../assets/icons/ui/speaker_off.png'),
};

/**
 * A story card over the screen: a bronze-framed card with the speaker's
 * portrait on the left (pixel art, unscaled), their name in the accent, and
 * 1 to 3 lines. A tap anywhere advances; "Go on" does the same; "Skip" drops
 * the whole sequence (the skipped cards still count as seen). Fades in, no
 * long animation.
 *
 * A card with a `voice` plays its audio as it appears and advances on its own
 * once the audio finishes (after a short pause); a tap stops the audio and
 * advances at once. One player is reused for the whole sequence, its source
 * swapped per card; it is released on unmount, so no audio carries on past
 * the sequence. The player's initial source plays directly; a swapped-in
 * source plays once it has loaded (Android ignores play() on a loading
 * source). If the audio never starts or reports an error (web autoplay),
 * the card simply stays text with "Go on" — the audio never blocks the story.
 */
export function StoryCard({ cards, onShow, onDone }: Props) {
  const reduceMotion = useReducedMotion();
  const hasVoice = cards.some((card) => card.voice);
  // The first voiced card's file: the player's initial source, so it loads while the "Begin" card is up.
  const initialVoice = cards.find((card) => card.voice)?.voice ?? null;
  // One player for the whole sequence, its source swapped per card. The hook releases the player on unmount.
  const player = useAudioPlayer(initialVoice);
  const status = useAudioPlayerStatus(player);
  const [index, setIndex] = useState(0);
  const [muted, setMuted] = useState(narrationMuted ?? false);
  const card = cards[Math.min(index, cards.length - 1)];
  // A voiced sequence starts on the "Begin" card, unless a tap already unlocked audio this session.
  const [begun, setBegun] = useState(!hasVoice || audioUnlocked || Platform.OS !== 'web');
  const showBegin = hasVoice && !begun;
  // The card whose audio was last started (the "Begin" tap starts the first one inside the press handler).
  const startedRef = useRef<string | null>(null);
  // The card whose source was swapped in with replace() and is still loading: play it once status.isLoaded.
  const wantPlayRef = useRef<string | null>(null);

  // The iOS ring/silent switch mutes the narration; the text still shows. Not on Android: there
  // playsInSilentMode false makes play() do nothing while the phone is on silent or vibrate.
  useEffect(() => {
    if (Platform.OS === 'ios') setAudioModeAsync({ playsInSilentMode: false }).catch(() => {});
  }, []);

  // The mute choice from an earlier session, read once per app launch.
  useEffect(() => {
    if (narrationMuted !== null) return;
    AsyncStorage.getItem(MUTED_KEY)
      .then((value) => {
        narrationMuted = value === 'true';
        setMuted(narrationMuted);
      })
      .catch(() => {});
  }, []);

  // Muted narration still plays silently, so a voiced card still advances when its clip ends.
  useEffect(() => {
    // expo-audio's player is a native object whose `muted` is set by assignment.
    // eslint-disable-next-line react-hooks/immutability
    player.muted = muted;
  }, [player, muted]);

  const toggleMuted = () => {
    narrationMuted = !muted;
    setMuted(narrationMuted);
    AsyncStorage.setItem(MUTED_KEY, String(narrationMuted)).catch(() => {});
  };

  // While the "Begin" card is up, preload the first two voiced files.
  useEffect(() => {
    if (!showBegin) return;
    for (const source of cards.map((c) => c.voice).filter((v): v is AudioSource => !!v).slice(0, 2)) {
      preload(source).catch(() => {});
    }
  }, [showBegin, cards]);

  // Record the card as shown once it is actually visible.
  useEffect(() => {
    if (!showBegin) onShow?.(card);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, showBegin]);

  // Once a swapped-in source has loaded, start it. Android ignores play() on a source that is still
  // loading, so a replaced source plays from here, not right after replace(). Declared before the
  // swap-in effect so a stale isLoaded from the previous card can't fire it in the same commit.
  useEffect(() => {
    if (wantPlayRef.current !== card.id || !status.isLoaded || status.error) return;
    wantPlayRef.current = null;
    try {
      player.play();
      audioUnlocked = true;
    } catch {
      // The card falls back to text-only: it shows its lines and "Go on".
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, index, card.id]);

  // Swap in the current card's audio as it appears. The player's initial source needs no replace(): it
  // has been loading since mount, so it plays directly (or from the effect above if it is not ready yet).
  useEffect(() => {
    if (showBegin || !card.voice || startedRef.current === card.id) return;
    startedRef.current = card.id;
    try {
      if (card.voice === initialVoice) {
        if (status.isLoaded) player.play();
        else wantPlayRef.current = card.id;
      } else {
        player.replace(card.voice);
        wantPlayRef.current = card.id;
      }
      audioUnlocked = true;
    } catch {
      // The card falls back to text-only: it shows its lines and "Go on".
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, showBegin, card.id]);

  const advance = () => {
    try {
      player.pause();
    } catch {
      // Already stopped.
    }
    if (index + 1 >= cards.length) onDone();
    else setIndex(index + 1);
  };

  // When a voiced card's audio finishes, wait a beat, then advance on its own.
  // (If the audio never started — not ready in time, or an error — didJustFinish
  // never fires and the card just waits for a tap, which is the text-only fallback.)
  useEffect(() => {
    if (!card.voice || !status.didJustFinish) return;
    const timer = setTimeout(() => {
      const s = player.currentStatus;
      if (s.didJustFinish && !s.playing && !s.error) advance();
    }, narrationRules.advancePauseMs);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status.didJustFinish, index]);

  /** Skip: stop the audio, count the remaining cards as seen, end the sequence. */
  const skip = () => {
    try {
      player.pause();
    } catch {
      // Already stopped.
    }
    for (let i = index; i < cards.length; i++) onShow?.(cards[i]);
    onDone();
  };

  /** The "Begin" tap: start the first card's audio inside the press handler, unlocking audio for the rest. */
  const begin = () => {
    audioUnlocked = true;
    setBegun(true);
    const first = cards[0];
    if (first?.voice) {
      startedRef.current = first.id;
      try {
        if (first.voice === initialVoice) {
          // The player's initial source: no replace(). Play inside the tap (web needs a gesture); if it is
          // still loading, Android ignores that play(), so the load effect starts it once isLoaded.
          player.play();
          if (!status.isLoaded) wantPlayRef.current = first.id;
        } else {
          player.replace(first.voice);
          wantPlayRef.current = first.id;
        }
      } catch {
        // Text-only fallback.
      }
    }
  };

  return (
    <Modal transparent visible animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={onDone}>
      <View style={[styles.overlay, showBegin && styles.overlayBegin]}>
        {showBegin ? (
          // A dark screen with one button and no text: the tap unlocks audio.
          <Button title="Begin" onPress={begin} />
        ) : (
          <>
            {/* A tap anywhere advances. */}
            <Pressable accessibilityRole="button" accessibilityLabel="Go on" onPress={advance} style={StyleSheet.absoluteFill} />
            <View style={styles.topRight}>
              <Pressable accessibilityRole="button" accessibilityLabel="Skip the story" onPress={skip} style={styles.skip}>
                <Text style={styles.skipText}>Skip</Text>
              </Pressable>
              {card.voice ? (
                <Pressable accessibilityRole="button" accessibilityLabel={muted ? 'Unmute narration' : 'Mute narration'} onPress={toggleMuted} style={styles.mute}>
                  <Image source={muted ? speakerIcons.off : speakerIcons.on} style={styles.muteIcon} resizeMode="contain" fadeDuration={0} />
                </Pressable>
              ) : null}
            </View>
            <BronzeFrame size="large" frameKey={`story|${card.id}`} style={styles.card}>
              <View style={styles.row}>
                {card.portrait ? (
                  <View style={styles.portraitBox}>
                    <Image source={card.portrait} style={styles.portrait} resizeMode="contain" fadeDuration={0} />
                  </View>
                ) : null}
                <View style={styles.lines}>
                  {card.speaker ? <Text style={styles.speaker}>{card.speaker}</Text> : null}
                  {card.lines.map((line) => (
                    <Text key={line} style={styles.line}>
                      {line}
                    </Text>
                  ))}
                </View>
              </View>
              <View style={styles.goOn}>
                <Button title="Go on" onPress={advance} />
              </View>
            </BronzeFrame>
          </>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(7,5,5,0.72)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  /** The "Begin" card: a plain dark screen. */
  overlayBegin: { backgroundColor: ui.background },
  topRight: { position: 'absolute', top: 40, right: 24, flexDirection: 'row', alignItems: 'center', gap: 8 },
  skip: { padding: 8 },
  mute: { padding: 8 },
  muteIcon: { width: 28, height: 28 },
  skipText: { fontSize: 15, color: ui.textMuted, textDecorationLine: 'underline' },
  card: { width: '100%', maxWidth: 420 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', backgroundColor: ui.surface, borderWidth: 2, borderColor: ui.outline, padding: 12 },
  portraitBox: { width: PORTRAIT, height: PORTRAIT, backgroundColor: ui.surfaceSelected, borderWidth: 2, borderColor: ui.outline, alignItems: 'center', justifyContent: 'center' },
  portrait: { width: PORTRAIT - 8, height: PORTRAIT - 8 },
  lines: { flex: 1, gap: 6 },
  speaker: { fontSize: 20, color: bronze.highlight },
  line: { fontSize: 17, color: ui.text },
  /** Full width under the lines, on the card's surface, so nothing shows through beside the button. */
  goOn: { alignItems: 'flex-end', backgroundColor: ui.surface },
});
