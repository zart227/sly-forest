import { Image } from 'expo-image';
import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { avatarList } from '@/assets';
import { colors, hitSize } from '@/theme';

type Props = {
  name: string;
  cardCount: number;
  index: number;
  active?: boolean;
};

function PlayerSeatComponent({ name, cardCount, index, active }: Props) {
  const { t } = useTranslation();
  const avatar = avatarList[index % avatarList.length];
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={t('a11y.avatar', { name, count: cardCount })}
      style={[styles.wrap, active && styles.active]}
    >
      <Image source={avatar} style={styles.avatar} contentFit="cover" />
      <Text style={styles.name} numberOfLines={1}>
        {name}
      </Text>
      <Text style={styles.count}>{t('table.cards', { count: cardCount })}</Text>
    </View>
  );
}

export const PlayerSeat = memo(PlayerSeatComponent);

const styles = StyleSheet.create({
  wrap: {
    minWidth: hitSize,
    minHeight: hitSize,
    alignItems: 'center',
    gap: 4,
    padding: 6,
    borderRadius: 16,
  },
  active: {
    borderWidth: 2,
    borderColor: colors.ember,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.moss,
  },
  name: {
    color: colors.cream,
    fontSize: 12,
    maxWidth: 84,
  },
  count: {
    color: colors.moss,
    fontSize: 12,
  },
});
