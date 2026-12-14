import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { animationConfig } from '@/animations/animationConfig';
import { overlaySize } from '@/animations/motion';
import { effects, type SoundName } from '@/assets';
import { Card } from '@/components/Card';
import { ClaimBubble } from '@/components/ClaimBubble';
import { PrimaryButton } from '@/components/PrimaryButton';
import { SpriteSheetPlayer } from '@/components/SpriteSheetPlayer';
import { DealLayer } from '@/components/animations/DealLayer';
import { FlipCard } from '@/components/animations/FlipCard';
import { PlaceLayer } from '@/components/animations/PlaceLayer';
import { QuadLayer } from '@/components/animations/QuadLayer';
import { ShakeView } from '@/components/animations/ShakeView';
import { TakePileLayer } from '@/components/animations/TakePileLayer';
import { ScreenFade } from '@/components/animations/ScreenFade';
import { CardEffect } from '@/components/effects/CardEffect';
import type { Card as EngineCard, SpecialKind } from '@/engine';
import { goBack } from '@/navigation/goBack';
import { haptic, playSound } from '@/services/feedback';
import { useSettings } from '@/store/settingsStore';
import { colors, hitSize } from '@/theme';

type DemoItem = {
  key: string;
  source?: number;
  duration: number;
  kind: 'card' | 'burst' | 'special';
  special?: SpecialKind;
  sound: SoundName;
  loop?: boolean;
  haptic?: 'light' | 'heavy';
};

const items: readonly DemoItem[] = [
  {
    key: 'glow',
    source: effects.glow,
    duration: animationConfig.glow.durationMs,
    kind: 'card',
    sound: 'flip',
    loop: true,
  },
  {
    key: 'chameleon',
    duration: animationConfig.specials.cycleMs,
    kind: 'special',
    special: 'chameleon',
    sound: 'quad',
    loop: true,
  },
  {
    key: 'sleep',
    duration: animationConfig.specials.cycleMs,
    kind: 'special',
    special: 'dormouse',
    sound: 'turn',
    loop: true,
  },
  {
    key: 'magnifier',
    duration: animationConfig.specials.cycleMs,
    kind: 'special',
    special: 'raven',
    sound: 'flip',
    loop: true,
  },
  {
    key: 'caught',
    source: effects.caught,
    duration: animationConfig.caught.spriteMs,
    kind: 'burst',
    sound: 'caught',
    haptic: 'heavy',
  },
  {
    key: 'honest',
    source: effects.honest,
    duration: animationConfig.honest.spriteMs,
    kind: 'burst',
    sound: 'honest',
    haptic: 'light',
  },
  {
    key: 'dust',
    source: effects.dust,
    duration: animationConfig.place.dustMs,
    kind: 'burst',
    sound: 'place',
  },
  {
    key: 'swoosh',
    source: effects.swoosh,
    duration: animationConfig.swoosh.flightMs,
    kind: 'burst',
    sound: 'swoosh',
  },
  {
    key: 'quad',
    source: effects.quad,
    duration: animationConfig.quad.holdMs,
    kind: 'burst',
    sound: 'quad',
  },
  {
    key: 'crown',
    source: effects.crown,
    duration: animationConfig.win.crownMs,
    kind: 'burst',
    sound: 'win',
  },
  {
    key: 'cloud',
    source: effects.cloud,
    duration: animationConfig.lose.durationMs,
    kind: 'burst',
    sound: 'lose',
    loop: true,
  },
  {
    key: 'confetti',
    source: effects.confetti,
    duration: animationConfig.confetti.durationMs,
    kind: 'burst',
    sound: 'win',
    loop: true,
  },
];

const motionKeys = ['deal', 'fan', 'place', 'claim', 'tension', 'flip', 'swoosh', 'quad'] as const;
type MotionKey = (typeof motionKeys)[number];

const motionSounds: Record<MotionKey, SoundName> = {
  deal: 'deal',
  fan: 'flip',
  place: 'place',
  claim: 'turn',
  tension: 'turn',
  flip: 'flip',
  swoosh: 'swoosh',
  quad: 'quad',
};

const demoCard: EngineCard = { id: 'demo', kind: 'animal', animal: 'fox' };

export default function DemoScreen() {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const settings = useSettings();
  const [activeKey, setActiveKey] = useState(items[0]?.key ?? 'glow');
  const [motion, setMotion] = useState<MotionKey | null>(null);
  const [run, setRun] = useState(0);
  const [stage, setStage] = useState({ width: 0, height: 0 });
  const active = useMemo(() => items.find((item) => item.key === activeKey) ?? items[0], [activeKey]);
  const burstSize = Math.min(240, width - 96);
  const cardSlot = overlaySize(180);

  const spritePreview = useMemo(() => {
    if (!active) {
      return null;
    }
    if (active.kind === 'special' && active.special) {
      return (
        <View style={[styles.cardSlot, { width: cardSlot, height: cardSlot }]}>
          <Card
            card={{ id: `demo-${active.special}`, kind: 'special', special: active.special }}
            width={120}
            height={180}
          />
        </View>
      );
    }
    if (!active.source) {
      return null;
    }
    if (active.kind === 'card') {
      return (
        <View style={[styles.cardSlot, { width: cardSlot, height: cardSlot }]}>
          <Card card={demoCard} width={120} height={180} />
          <CardEffect
            source={active.source}
            cardHeight={180}
            duration={active.duration}
            loop={active.loop}
            playKey={run}
          />
        </View>
      );
    }
    return (
      <SpriteSheetPlayer
        source={active.source}
        size={burstSize}
        duration={active.duration}
        loop={active.loop}
        playKey={run}
      />
    );
  }, [active, burstSize, cardSlot, run]);

  const motionPreview = useMemo(() => {
    if (!motion || stage.width === 0) {
      return null;
    }
    const { width: stageWidth, height: stageHeight } = stage;
    if (motion === 'deal') {
      return (
        <DealLayer
          key={`deal-${run}`}
          from={{ x: stageWidth / 2, y: stageHeight / 2 }}
          targets={[
            { x: stageWidth * 0.2, y: stageHeight * 0.2 },
            { x: stageWidth * 0.8, y: stageHeight * 0.2 },
            { x: stageWidth * 0.5, y: stageHeight * 0.85 },
          ]}
          cardWidth={56}
          cardHeight={84}
        />
      );
    }
    if (motion === 'place') {
      return (
        <PlaceLayer
          key={`place-${run}`}
          from={{ x: stageWidth / 2, y: stageHeight * 0.85 }}
          to={{ x: stageWidth / 2, y: stageHeight * 0.35 }}
          count={3}
          cardWidth={56}
          cardHeight={84}
        />
      );
    }
    if (motion === 'claim') {
      return <ClaimBubble key={`claim-${run}`} animal="fox" count={2} />;
    }
    if (motion === 'tension') {
      return (
        <ShakeView
          key={`tension-${run}`}
          active
          amplitude={animationConfig.tension.shakePx}
          durationMs={animationConfig.tension.shakeMs}
        >
          <Card card={demoCard} width={120} height={180} />
        </ShakeView>
      );
    }
    if (motion === 'flip') {
      return <FlipCard key={`flip-${run}`} card={demoCard} width={120} height={180} />;
    }
    if (motion === 'swoosh') {
      return (
        <TakePileLayer
          key={`swoosh-${run}`}
          from={{ x: stageWidth * 0.5, y: stageHeight * 0.8 }}
          to={{ x: stageWidth * 0.82, y: stageHeight * 0.2 }}
          count={4}
          cardWidth={56}
          cardHeight={84}
        />
      );
    }
    if (motion === 'quad') {
      return (
        <QuadLayer
          key={`quad-${run}`}
          animal="fox"
          label={t('table.quartet', { name: t('demo.title'), animal: t('animals.fox') })}
          cardWidth={64}
          cardHeight={96}
          center={{ x: stageWidth / 2, y: stageHeight / 2 }}
        />
      );
    }
    return <Card key="fan" card={demoCard} selected={run % 2 === 1} width={120} height={180} />;
  }, [motion, run, stage, t]);

  return (
    <ScreenFade style={styles.root}>
      <ScrollView contentContainerStyle={styles.screen}>
        <Text style={styles.title} accessibilityRole="header">
          {t('demo.title')}
        </Text>
        <View
          style={styles.stage}
          onLayout={(event) =>
            setStage({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height })
          }
        >
          {motion ? motionPreview : spritePreview}
        </View>
        <View style={styles.grid}>
          {motionKeys.map((key) => (
            <PrimaryButton
              key={key}
              label={t(`demo.${key}`)}
              onPress={() => {
                setMotion(key);
                setRun((value) => value + 1);
                playSound(motionSounds[key], settings);
                haptic('light', settings);
              }}
            />
          ))}
        </View>
        <View style={styles.grid}>
          {items.map((item) => (
            <PrimaryButton
              key={item.key}
              label={t(`demo.${item.key}`)}
              onPress={() => {
                setMotion(null);
                setActiveKey(item.key);
                setRun((value) => value + 1);
                playSound(item.sound, settings);
                if (item.haptic) {
                  haptic(item.haptic, settings);
                }
              }}
            />
          ))}
        </View>
        <Pressable
          accessibilityRole="switch"
          accessibilityLabel={`${t('settings.motion')}: ${settings.reduceMotion ? t('common.on') : t('common.off')}`}
          accessibilityState={{ checked: settings.reduceMotion }}
          onPress={() => settings.update({ reduceMotion: !settings.reduceMotion })}
          style={[styles.row, settings.reduceMotion && styles.on]}
        >
          <Text style={styles.rowText}>
            {t('settings.motion')}: {settings.reduceMotion ? t('common.on') : t('common.off')}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="switch"
          accessibilityLabel={`${t('settings.music')}: ${settings.music ? t('common.on') : t('common.off')}`}
          accessibilityState={{ checked: settings.music }}
          onPress={() => settings.update({ music: !settings.music })}
          style={[styles.row, settings.music && styles.on]}
        >
          <Text style={styles.rowText}>
            {t('settings.music')}: {settings.music ? t('common.on') : t('common.off')}
          </Text>
        </Pressable>
        <PrimaryButton label={t('common.back')} onPress={() => goBack('/settings')} />
      </ScrollView>
    </ScreenFade>
  );
}

const styles = StyleSheet.create({
  root: {
    backgroundColor: colors.feltDeep,
  },
  screen: {
    flexGrow: 1,
    backgroundColor: colors.feltDeep,
    padding: 24,
    gap: 12,
  },
  title: {
    color: colors.cream,
    fontSize: 28,
    fontWeight: '700',
  },
  stage: {
    minHeight: 260,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardSlot: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'center',
  },
  row: {
    minHeight: hitSize,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.cream,
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  on: {
    backgroundColor: colors.ember,
    borderColor: colors.ember,
  },
  rowText: {
    color: colors.cream,
    fontWeight: '600',
  },
});
