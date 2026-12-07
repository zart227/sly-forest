import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { I18nextProvider } from 'react-i18next';
import { StatusBar } from 'expo-status-bar';

import { i18n } from '@/i18n';
import { prefetchAssets } from '@/services/preload';
import { colors } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  useEffect(() => {
    void prefetchAssets().finally(() => {
      SplashScreen.hideAsync().catch(() => undefined);
    });
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.feltDeep }}>
      <I18nextProvider i18n={i18n}>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.feltDeep },
            animation: 'fade',
          }}
        />
      </I18nextProvider>
    </GestureHandlerRootView>
  );
}
