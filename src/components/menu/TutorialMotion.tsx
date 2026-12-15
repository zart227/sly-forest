import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { animationConfig } from '@/animations/animationConfig';
import { cardBack, effects } from '@/assets';
import { Card } from '@/components/Card';
import { ClaimBubble } from '@/components/ClaimBubble';
import { FlipCard } from '@/components/animations/FlipCard';
import { PlaceLayer } from '@/components/animations/PlaceLayer';
import { QuadLayer } from '@/components/animations/QuadLayer';
import { CardEffect } from '@/components/effects/CardEffect';
import type { Card as EngineCard } from '@/engine';
import { colors } from '@/theme';

type Box = { readonly width: number; readonly height: number };

const stageHeight = 220;
const owl: EngineCard = { id: 'tutorial-owl', kind: 'animal', animal: 'owl' };
const chameleon: EngineCard = { id: 'tutorial-chameleon', kind: 'special', special: 'chameleon' };
const dormouse: EngineCard = { id: 'tutorial-dormouse', kind: 'special', special: 'dormouse' };
const raven: EngineCard = { id: 'tutorial-raven', kind: 'special', special: 'raven' };

function useReplay(periodMs: number): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTick((value) => value + 1), periodMs);
    return () => clearInterval(timer);
  }, [periodMs]);
  return tick;
}

function PlaceScene({ box }: { box: Box }) {
  const run = useReplay(animationConfig.place.flightMs + animationConfig.place.staggerMs * 2 + 700);
  return (
    <>
      <Image source={cardBack} style={[styles.pile, styles.pileLeft]} contentFit="cover" />
      <Image source={cardBack} style={[styles.pile, styles.pileRight]} contentFit="cover" />
      <PlaceLayer
        key={run}
        from={{ x: box.width / 2, y: box.height - 4 }}
        to={{ x: box.width / 2, y: box.height / 2 }}
        count={3}
        cardWidth={56}
        cardHeight={84}
      />
    </>
  );
}

function ClaimScene() {
  const run = useReplay(1800);
  return (
    <View style={styles.center}>
      <ClaimBubble key={run} animal="fox" count={3} />
      <Card card={{ id: 'tutorial-fox', kind: 'animal', animal: 'fox' }} width={72} height={108} />
    </View>
  );
}

function RevealScene() {
  const run = useReplay(animationConfig.flip.durationMs + animationConfig.honest.spriteMs + 500);
  return (
    <View style={styles.reveal}>
      <FlipCard key={run} card={owl} width={110} height={165} />
      <CardEffect
        source={effects.honest}
        cardHeight={165}
        duration={animationConfig.honest.spriteMs}
        loop
        playKey={run}
      />
    </View>
  );
}

function QuartetScene({ box }: { box: Box }) {
  const [run, setRun] = useState(0);
  return (
    <QuadLayer
      key={run}
      animal="bear"
      cardWidth={52}
      cardHeight={78}
      center={{ x: box.width / 2, y: box.height / 2 }}
      onDone={() => setRun((value) => value + 1)}
    />
  );
}

function SpecialScene({ card }: { card: EngineCard }) {
  return (
    <View style={styles.center}>
      <Card card={card} width={110} height={165} />
    </View>
  );
}

export function TutorialMotion({ index }: { index: number }) {
  const [box, setBox] = useState<Box | null>(null);
  const special = index === 4 ? chameleon : index === 5 ? dormouse : index === 6 ? raven : null;

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.stage}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        setBox((current) => (current?.width === width && current.height === height ? current : { width, height }));
      }}
    >
      {box && index === 0 ? <PlaceScene box={box} /> : null}
      {index === 1 ? <ClaimScene /> : null}
      {index === 2 ? <RevealScene /> : null}
      {box && index === 3 ? <QuartetScene box={box} /> : null}
      {special ? <SpecialScene card={special} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    alignSelf: 'stretch',
    height: stageHeight,
    borderRadius: 18,
    backgroundColor: colors.felt,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  reveal: {
    width: 110,
    height: 165,
  },
  pile: {
    position: 'absolute',
    left: '50%',
    top: 68,
    marginLeft: -28,
    width: 56,
    height: 84,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: colors.cream,
  },
  pileLeft: {
    transform: [{ rotate: '-8deg' }],
  },
  pileRight: {
    transform: [{ rotate: '7deg' }, { translateX: 10 }],
  },
});
