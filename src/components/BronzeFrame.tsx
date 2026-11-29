import { useMemo, useState, type ReactNode } from 'react';
import { Image, StyleSheet, View, type ImageSourcePropType, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';

import { createRng } from '@/game/generation/rng';

/** Edge tiles: the whole ones first, the broken one last. */
const TILES = {
  large: {
    h: [require('../../assets/images/bronze/bronze_edge_h_1.png'), require('../../assets/images/bronze/bronze_edge_h_2.png'), require('../../assets/images/bronze/bronze_edge_h_3.png')],
    v: [require('../../assets/images/bronze/bronze_edge_v_1.png'), require('../../assets/images/bronze/bronze_edge_v_2.png'), require('../../assets/images/bronze/bronze_edge_v_3.png')],
    length: 32,
    thickness: 6,
    outside: 4,
  },
  small: {
    h: [require('../../assets/images/bronze/bronze_edge_small_h_1.png'), require('../../assets/images/bronze/bronze_edge_small_h_2.png')],
    v: [require('../../assets/images/bronze/bronze_edge_small_v_1.png'), require('../../assets/images/bronze/bronze_edge_small_v_2.png')],
    length: 24,
    thickness: 5,
    outside: 3,
  },
} satisfies Record<string, { h: ImageSourcePropType[]; v: ImageSourcePropType[]; length: number; thickness: number; outside: number }>;

const CORNERS: ImageSourcePropType[] = [
  require('../../assets/images/bronze/bronze_corner_1.png'),
  require('../../assets/images/bronze/bronze_corner_2_chipped.png'),
  require('../../assets/images/bronze/bronze_corner_3_patina.png'),
];
const CORNER_SIZE = 6;
/** About one tile in six is the broken one. */
const BROKEN_CHANCE = 1 / 6;

type Edge = 'top' | 'right' | 'bottom' | 'left';
const EDGES: Edge[] = ['top', 'right', 'bottom', 'left'];

type Props = {
  size: 'large' | 'small';
  /** Seeds the tiles: the same key always draws the same frame. */
  frameKey: string;
  edges?: Partial<Record<Edge, boolean>>;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
};

/**
 * A worn bronze frame drawn just outside its content, tiled from pixel-art
 * edge pieces (some dented, a few broken) chosen by a seeded draw, so a frame
 * looks the same every time. It never takes touches.
 */
export function BronzeFrame({ size, frameKey, edges, children, style }: Props) {
  const [box, setBox] = useState({ width: 0, height: 0 });
  const tiles = TILES[size];
  const edgeKey = EDGES.filter((e) => edges?.[e] ?? true).join();

  const strips = useMemo(
    () =>
      (edgeKey.split(',') as Edge[]).filter(Boolean).map((edge) => {
        const vertical = edge === 'left' || edge === 'right';
        const span = vertical ? box.height : box.width + 2 * tiles.outside;
        const pool = vertical ? tiles.v : tiles.h;
        const rng = createRng(`${frameKey}|${size}|${edge}`);
        const count = Math.ceil(span / tiles.length);
        const pick = () => (rng.chance(BROKEN_CHANCE) ? pool.length - 1 : rng.int(0, pool.length - 2));
        return { edge, vertical, span, sources: Array.from({ length: count }, () => pool[pick()]) };
      }),
    [frameKey, size, tiles, box.width, box.height, edgeKey],
  );

  const corners = useMemo(() => {
    if (size !== 'large') return [];
    const shown = edgeKey.split(',');
    const rng = createRng(`${frameKey}|corners`);
    const at = [
      { top: 'top', left: 'left' },
      { top: 'top', left: 'right' },
      { top: 'bottom', left: 'right' },
      { top: 'bottom', left: 'left' },
    ] as const;
    return at
      .map((c) => ({ ...c, source: CORNERS[rng.int(0, CORNERS.length - 1)] }))
      .filter((c) => shown.includes(c.top) && shown.includes(c.left));
  }, [frameKey, size, edgeKey]);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width !== box.width || height !== box.height) setBox({ width, height });
  };

  const o = tiles.outside;
  const t = tiles.thickness;
  return (
    <View style={style}>
      {children}
      <View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={onLayout}>
        {box.width > 0
          ? strips.map(({ edge, vertical, span, sources }) => (
              <View
                key={edge}
                style={[
                  styles.strip,
                  vertical
                    ? { flexDirection: 'column', width: t, height: span, top: 0, [edge]: -o }
                    : { flexDirection: 'row', height: t, width: span, left: -o, [edge]: -o },
                ]}
              >
                {sources.map((source, i) => (
                  <Image
                    key={i}
                    source={source}
                    fadeDuration={0}
                    style={vertical ? { width: t, height: tiles.length } : { width: tiles.length, height: t }}
                  />
                ))}
              </View>
            ))
          : null}
        {box.width > 0
          ? corners.map((c) => (
              <Image
                key={`${c.top}-${c.left}`}
                source={c.source}
                fadeDuration={0}
                style={[styles.corner, { [c.top]: -o, [c.left]: -o }]}
              />
            ))
          : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: { position: 'absolute', overflow: 'hidden' },
  corner: { position: 'absolute', width: CORNER_SIZE, height: CORNER_SIZE },
});
