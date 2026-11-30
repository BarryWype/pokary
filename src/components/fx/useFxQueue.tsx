import { useCallback, useRef, useState } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import type { FxName } from '@/content/fx.generated';

import { PixelFx } from './PixelFx';

type Playing = { name: FxName; id: number };

/**
 * One-shot effects keyed by anchor (`e0` for the first enemy, `h2` for the
 * third hero...): one plays per anchor at a time, and a new one replaces it.
 * Each is dropped when it ends. Nothing plays when motion is reduced.
 */
export function useFxQueue() {
  const reduceMotion = useReducedMotion();
  const [playing, setPlaying] = useState<Record<string, Playing>>({});
  const nextId = useRef(0);

  const play = useCallback(
    (anchor: string, name: FxName) => {
      if (reduceMotion) return;
      nextId.current += 1;
      const id = nextId.current;
      setPlaying((p) => ({ ...p, [anchor]: { name, id } }));
    },
    [reduceMotion],
  );

  const finish = useCallback((anchor: string, id: number) => {
    setPlaying((p) => {
      if (p[anchor]?.id !== id) return p;
      const { [anchor]: _, ...rest } = p;
      return rest;
    });
  }, []);

  /** The effect playing on an anchor, placed by `style` (its anchor point) at `speed`, or null. */
  const fxAt = (anchor: string, { style, speed }: { style?: StyleProp<ViewStyle>; speed?: number } = {}) => {
    const now = playing[anchor];
    if (!now) return null;
    return <PixelFx key={now.id} name={now.name} mode="once" speed={speed} style={style} onDone={() => finish(anchor, now.id)} />;
  };

  return { playing, play, fxAt };
}
