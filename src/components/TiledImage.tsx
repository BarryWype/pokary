import { useState } from 'react';
import { Image, StyleSheet, View, type ImageSourcePropType, type LayoutChangeEvent } from 'react-native';

/**
 * A pixel-art texture tiled to fill its parent, behind everything and never
 * taking touches. Android draws `resizeMode="repeat"` as a single tile in the
 * top-left corner, so the tiles are laid out here instead, as BronzeFrame does
 * for its edges.
 */
export function TiledImage({ source }: { source: ImageSourcePropType }) {
  const [box, setBox] = useState({ width: 0, height: 0 });
  const asset = Image.resolveAssetSource(source);
  const tw = asset?.width ?? 0;
  const th = asset?.height ?? 0;
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width !== box.width || height !== box.height) setBox({ width, height });
  };
  const cols = tw > 0 ? Math.ceil(box.width / tw) : 0;
  const rows = th > 0 ? Math.ceil(box.height / th) : 0;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.clip]} onLayout={onLayout}>
      {Array.from({ length: rows }, (_, r) => (
        <View key={r} style={styles.row}>
          {Array.from({ length: cols }, (_, c) => (
            <Image key={c} source={source} fadeDuration={0} style={{ width: tw, height: th }} />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  row: { flexDirection: 'row' },
});
