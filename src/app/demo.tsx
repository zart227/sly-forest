import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { effects } from '@/assets';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SpriteSheetPlayer } from '@/components/SpriteSheetPlayer';
import { animationConfig } from '@/animations/animationConfig';
import { colors } from '@/theme';

const demos = [
  ['deal', effects.dust, animationConfig.deal.flightMs],
  ['fan', effects.glow, animationConfig.hand.liftMs],
  ['place', effects.dust, animationConfig.place.flightMs],
  ['claim', effects.glow, animationConfig.claim.durationMs],
  ['tension', effects.magnifier, animationConfig.tension.shakeMs],
  ['flip', effects.swoosh, animationConfig.flip.durationMs],
  ['caught', effects.caught, animationConfig.caught.shakeMs],
  ['honest', effects.honest, animationConfig.honest.durationMs],
  ['swoosh', effects.swoosh, animationConfig.swoosh.flightMs],
  ['quad', effects.quad, animationConfig.quad.holdMs],
  ['turn', effects.glow, animationConfig.turn.pulseMs],
  ['chameleon', effects.chameleon, animationConfig.specials.cycleMs],
  ['sleep', effects.sleep, animationConfig.specials.cycleMs],
  ['magnifier', effects.magnifier, animationConfig.specials.cycleMs],
  ['win', effects.confetti, animationConfig.win.confettiMs],
  ['lose', effects.cloud, animationConfig.lose.durationMs],
  ['button', effects.glow, animationConfig.button.durationMs],
] as const;

export default function DemoScreen() {
  const { t } = useTranslation();
  const [active, setActive] = useState<(typeof demos)[number] | null>(null);

  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <Text style={styles.title}>{t('demo.title')}</Text>
      {active ? (
        <View style={styles.preview}>
          <SpriteSheetPlayer source={active[1]} duration={active[2]} loop={active[0] === 'win'} />
        </View>
      ) : null}
      {demos.map((item) => (
        <PrimaryButton key={item[0]} label={t(`demo.${item[0]}`)} onPress={() => setActive(item)} />
      ))}
      <PrimaryButton label={t('common.back')} onPress={() => router.back()} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flexGrow: 1,
    backgroundColor: colors.feltDeep,
    padding: 24,
    gap: 10,
  },
  title: {
    color: colors.cream,
    fontSize: 28,
    fontWeight: '700',
  },
  preview: {
    alignItems: 'center',
    paddingVertical: 12,
  },
});
