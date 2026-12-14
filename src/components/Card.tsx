import { Image } from 'expo-image';
import { memo, useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';

import { animationConfig } from '@/animations/animationConfig';
import { scaleDuration } from '@/animations/motion';
import { useFxEnabled, useMotionScale } from '@/animations/useReduceMotion';
import { cardBack, cardFace, effects } from '@/assets';
import { CardEffect } from '@/components/effects/CardEffect';
import type { Card as EngineCard, SpecialKind } from '@/engine';
import { colors } from '@/theme';

type Props = {
  card?: EngineCard;
  faceDown?: boolean;
  selected?: boolean;
  width: number;
  height: number;
  /** How far a selected card rises. Defaults to the shared hand animation. */
  liftPx?: number;
  /** Tap width. Defaults to the whole face. */
  hitWidth?: number;
  /** Fan rotation, degrees. Applied to the face so the tap target turns with it. */
  angle?: number;
  onPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
};

const specialEffect: Record<SpecialKind, number> = {
  chameleon: effects.chameleon,
  dormouse: effects.sleep,
  raven: effects.magnifier,
};

const specialSway: Record<SpecialKind, number> = {
  chameleon: 0,
  dormouse: animationConfig.specials.swayDeg.dormouse,
  raven: animationConfig.specials.swayDeg.raven,
};

function CardComponent({
  card,
  faceDown = false,
  selected = false,
  width,
  height,
  liftPx,
  hitWidth,
  angle = 0,
  onPress,
  disabled,
  accessibilityLabel,
}: Props) {
  const { t } = useTranslation();
  const motionScale = useMotionScale();
  const fx = useFxEnabled();
  const rise = liftPx ?? animationConfig.hand.liftPx;
  const lift = useSharedValue(0);
  const placed = useRef(false);
  const sway = useSharedValue(0);
  const source = faceDown || !card ? cardBack : cardFace(card);
  const special = faceDown || card?.kind !== 'special' ? null : card.special;
  const swayDeg = special ? specialSway[special] : 0;
  const label =
    accessibilityLabel ??
    (faceDown || !card
      ? t('a11y.back')
      : t('a11y.card', {
          name: card.kind === 'animal' ? t(`animals.${card.animal}`) : t(`specials.${card.special}`),
        }));

  useEffect(() => {
    if (!placed.current) {
      placed.current = true;
      return;
    }
    // The layout box jumps to the raised or resting place. This offset starts the
    // face where it was, then eases it onto that box, so the tap target matches the art.
    lift.value = selected ? rise : -rise;
    lift.value = withTiming(0, {
      duration: scaleDuration(animationConfig.hand.liftMs, motionScale),
      easing: Easing.out(Easing.cubic),
    });
  }, [lift, motionScale, rise, selected]);

  useEffect(() => {
    sway.value = 0;
    if (!special || !fx || swayDeg === 0) {
      return;
    }
    sway.value = withRepeat(
      withTiming(1, {
        duration: scaleDuration(animationConfig.specials.cycleMs, motionScale),
        easing: Easing.inOut(Easing.quad),
      }),
      -1,
      true,
    );
  }, [fx, motionScale, sway, swayDeg, special]);

  const cardStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: lift.value }],
  }));
  const turnStyle = useAnimatedStyle(() => {
    return {
      transform: [{ rotate: `${angle + sway.value * swayDeg}deg` }],
    };
  }, [angle, swayDeg]);

  const tapWidth = Math.min(width, Math.max(1, hitWidth ?? width));

  return (
    <View pointerEvents="box-none" style={[styles.liftSpace, { width, height: height + rise }]}>
      <Animated.View
        pointerEvents="box-none"
        style={[styles.face, { width, height, top: selected ? 0 : rise }, cardStyle]}
      >
        <Animated.View pointerEvents="box-none" style={[{ width, height }, turnStyle]}>
          <View pointerEvents="none" style={{ width, height }}>
            <View style={[styles.card, { width, height }, selected && styles.selected]}>
              <Image source={source} style={styles.image} contentFit="cover" />
              {selected ? (
                <View
                  style={styles.badge}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                >
                  <Text style={styles.badgeText}>✓</Text>
                </View>
              ) : null}
            </View>
            {special ? (
              <CardEffect
                source={specialEffect[special]}
                cardHeight={height}
                duration={animationConfig.specials.cycleMs}
                loop
                playKey={special}
              />
            ) : null}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={selected ? `${label}, ${t('a11y.selected')}` : label}
            accessibilityHint={onPress ? t('a11y.cardHint') : undefined}
            accessibilityState={{ selected, disabled: Boolean(disabled || !onPress) }}
            disabled={disabled || !onPress}
            onPress={onPress}
            style={({ pressed }) => [
              styles.hit,
              {
                width: tapWidth,
                height,
              },
              pressed && styles.pressed,
            ]}
          />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

export const Card = memo(CardComponent);

const styles = StyleSheet.create({
  liftSpace: {
    overflow: 'visible',
  },
  face: {
    position: 'absolute',
    left: 0,
    overflow: 'visible',
  },
  hit: {
    position: 'absolute',
    left: 0,
    top: 0,
    overflow: 'visible',
  },
  card: {
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: colors.cream,
    backgroundColor: colors.feltDeep,
  },
  selected: {
    borderColor: colors.ember,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  pressed: {
    opacity: 0.9,
  },
  badge: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.cream,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '800',
    lineHeight: 16,
  },
});
