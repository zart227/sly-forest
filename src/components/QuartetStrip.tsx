import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme';

type Note = {
  readonly key: string;
  readonly text: string;
};

type Props = {
  title: string;
  notes: readonly Note[];
};

/** Lasting list of discarded quartets, so every player can still see them. */
export function QuartetStrip({ title, notes }: Props) {
  if (notes.length === 0) {
    return null;
  }
  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>{title}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {notes.map((note) => (
          <View key={note.key} style={styles.chip}>
            <Text style={styles.chipText}>{note.text}</Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    gap: 4,
    maxHeight: 64,
  },
  title: {
    color: colors.moss,
    fontSize: 12,
    fontWeight: '700',
  },
  row: {
    gap: 6,
    paddingHorizontal: 8,
  },
  chip: {
    borderRadius: 12,
    backgroundColor: colors.feltDeep,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  chipText: {
    color: colors.cream,
    fontSize: 13,
    fontWeight: '700',
  },
});
