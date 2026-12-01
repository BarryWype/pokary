import { useEffect, useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import type { StoryCardDef } from '@/content/story';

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
 * A story card over the screen: a bronze-framed card with the speaker's
 * portrait on the left (pixel art, unscaled), their name in the accent, and
 * 1 to 3 lines. A tap anywhere advances; "Go on" does the same; "Skip" drops
 * the whole sequence. Fades in, no long animation.
 */
export function StoryCard({ cards, onShow, onDone }: Props) {
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const card = cards[Math.min(index, cards.length - 1)];
  useEffect(() => {
    onShow?.(card);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);
  const advance = () => (index + 1 >= cards.length ? onDone() : setIndex(index + 1));
  return (
    <Modal transparent visible animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={onDone}>
      <View style={styles.overlay}>
        {/* A tap anywhere advances. */}
        <Pressable accessibilityRole="button" accessibilityLabel="Go on" onPress={advance} style={StyleSheet.absoluteFill} />
        <Pressable accessibilityRole="button" accessibilityLabel="Skip the story" onPress={onDone} style={styles.skip}>
          <Text style={styles.skipText}>Skip</Text>
        </Pressable>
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
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(7,5,5,0.72)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  skip: { position: 'absolute', top: 40, right: 24, padding: 8 },
  skipText: { fontSize: 15, color: ui.textMuted, textDecorationLine: 'underline' },
  card: { width: '100%', maxWidth: 420 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', backgroundColor: ui.surface, borderWidth: 2, borderColor: ui.outline, padding: 12 },
  portraitBox: { width: PORTRAIT, height: PORTRAIT, backgroundColor: ui.surfaceSelected, borderWidth: 2, borderColor: ui.outline, alignItems: 'center', justifyContent: 'center' },
  portrait: { width: PORTRAIT - 8, height: PORTRAIT - 8 },
  lines: { flex: 1, gap: 6 },
  speaker: { fontSize: 20, color: bronze.highlight },
  line: { fontSize: 17, color: ui.text },
  goOn: { alignSelf: 'flex-end' },
});
