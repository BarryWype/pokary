import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { ItemSlot } from '@/components/ItemSlot';
import { Panel } from '@/components/Panel';
import { Text } from '@/components/Text';
import { sitePanel, villageNames } from '@/content/village';
import { ui } from '@/theme';

type Props = {
  /** The ✕ closes back to the roster. */
  onClose: () => void;
};

/** An empty rubble site's panel: locked for now, with what could rise there later. All static. */
export function SitePanel({ onClose }: Props) {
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
            <Text style={styles.muted}>{sitePanel.clearRow.note}</Text>
          </View>
          <Button small title={sitePanel.clearRow.locked} disabled onPress={() => {}} accessibilityLabel={`${sitePanel.clearRow.title}, locked`} />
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

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heading: { fontSize: 22 },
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
});
