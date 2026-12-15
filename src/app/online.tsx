import { router } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { avatars } from '@/assets';
import { ErrorToast } from '@/components/ErrorToast';
import { ChoiceCard } from '@/components/menu/ChoiceCard';
import { ConnectOverlay } from '@/components/menu/ConnectOverlay';
import { FlowSteps } from '@/components/menu/FlowSteps';
import { ScreenHeader } from '@/components/menu/ScreenHeader';
import { PrimaryButton } from '@/components/PrimaryButton';
import { goBack } from '@/navigation/goBack';
import { CODE_LENGTH, NAME_MAX, NAME_MIN, PASSWORD_LENGTH, isFixedDigits } from '@/online/constants';
import { randomDigits } from '@/online/digits';
import { callRoom } from '@/services/onlineApi';
import { setLobbyPassword } from '@/services/onlineLobbyMemory';
import { useSettings } from '@/store/settingsStore';
import { colors, hitSize } from '@/theme';

function errorText(code: string, translate: (key: string) => string): string {
  return code.startsWith('room.') ? translate(`online.${code}`) : translate(`errors.${code}`);
}

function keepDigits(value: string, length: number): string {
  let digits = '';
  for (const char of value) {
    if (char >= '0' && char <= '9') {
      digits += char;
      if (digits.length === length) {
        return digits;
      }
    }
  }
  return digits;
}

export default function OnlineScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const settings = useSettings();
  const savedName = settings.name.trim();
  const [draftName, setDraftName] = useState('');
  const [code, setCode] = useState('');
  const [joinPassword, setJoinPassword] = useState('');
  const [showJoinPassword, setShowJoinPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorToken, setErrorToken] = useState(0);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const dismissError = useCallback(() => setError(null), []);
  const playerName = savedName.length > 0 ? savedName : draftName.trim();
  const nameReady = playerName.length >= NAME_MIN && playerName.length <= NAME_MAX;

  function showError(code: string): void {
    setError(code);
    setErrorToken((value) => value + 1);
  }

  function rememberName(): void {
    if (playerName !== settings.name.trim()) {
      settings.update({ name: playerName });
    }
  }

  async function createRoom(): Promise<void> {
    if (busyRef.current || !nameReady) {
      return;
    }
    busyRef.current = true;
    setBusy(true);
    const password = randomDigits(PASSWORD_LENGTH);
    try {
      const result = await callRoom('create', {
        name: playerName,
        password,
        specialCards: false,
      });
      if (result.ok) {
        rememberName();
        await setLobbyPassword(result.view.roomId, password);
        router.replace('/lobby');
        return;
      }
      showError(result.error);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function joinRoom(): Promise<void> {
    if (busyRef.current || !nameReady) {
      return;
    }
    busyRef.current = true;
    setBusy(true);
    try {
      const result = await callRoom('join', {
        code: code.trim(),
        password: joinPassword,
        name: playerName,
      });
      if (result.ok) {
        rememberName();
        await setLobbyPassword(result.view.roomId, joinPassword);
        router.replace('/lobby');
        return;
      }
      showError(result.error);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title={t('mode.friends')}
        backLabel={t('common.back')}
        onBack={() => {
          if (!busy) {
            goBack('/mode');
          }
        }}
      />
      <View style={[styles.body, { paddingBottom: insets.bottom + 16 }]}>
        <FlowSteps index={0} />
        {error ? <ErrorToast key={errorToken} message={errorText(error, t)} onDismiss={dismissError} /> : null}
        {savedName.length === 0 ? (
          <View style={styles.nameBlock}>
            <Text style={styles.ask}>{t('online.askName')}</Text>
            <Text style={styles.askHint}>{t('online.askNameHint')}</Text>
            <TextInput
              value={draftName}
              onChangeText={setDraftName}
              maxLength={NAME_MAX}
              style={styles.input}
              accessibilityLabel={t('online.askName')}
            />
          </View>
        ) : null}
        <ChoiceCard
          title={t('online.create')}
          hint={t('online.createHint')}
          source={avatars.raccoon}
          disabled={busy || !nameReady}
          onPress={() => void createRoom()}
        />
        <View style={styles.join}>
          <Text style={styles.joinTitle}>{t('online.join')}</Text>
          <Text style={styles.hint}>{t('online.joinHint')}</Text>
          <Text style={styles.label}>{t('online.code')}</Text>
          <TextInput
            value={code}
            onChangeText={(value) => setCode(keepDigits(value, CODE_LENGTH))}
            maxLength={CODE_LENGTH}
            keyboardType="number-pad"
            style={styles.input}
            accessibilityLabel={t('online.code')}
          />
          <Text style={styles.label}>{t('online.password')}</Text>
          <View style={styles.passwordRow}>
            <TextInput
              value={joinPassword}
              onChangeText={(value) => setJoinPassword(keepDigits(value, PASSWORD_LENGTH))}
              maxLength={PASSWORD_LENGTH}
              keyboardType="number-pad"
              secureTextEntry={!showJoinPassword}
              autoCapitalize="none"
              autoCorrect={false}
              style={[styles.input, styles.passwordInput]}
              accessibilityLabel={t('online.password')}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={showJoinPassword ? t('online.hidePassword') : t('online.showPassword')}
              onPress={() => setShowJoinPassword((value) => !value)}
              style={styles.reveal}
            >
              <Text style={styles.revealText}>
                {showJoinPassword ? t('online.hidePassword') : t('online.showPassword')}
              </Text>
            </Pressable>
          </View>
          <PrimaryButton
            label={t('online.join')}
            disabled={
              busy || !nameReady || !isFixedDigits(code, CODE_LENGTH) || !isFixedDigits(joinPassword, PASSWORD_LENGTH)
            }
            onPress={() => void joinRoom()}
          />
        </View>
      </View>
      {busy ? <ConnectOverlay label={t('online.connecting')} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.feltDeep,
  },
  body: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 16,
    gap: 14,
  },
  nameBlock: {
    gap: 6,
  },
  ask: {
    color: colors.cream,
    fontSize: 18,
    fontWeight: '800',
  },
  askHint: {
    color: colors.moss,
    fontSize: 14,
  },
  join: {
    borderRadius: 22,
    backgroundColor: colors.cream,
    padding: 14,
    gap: 8,
  },
  joinTitle: {
    color: colors.ink,
    fontSize: 18,
    fontWeight: '800',
  },
  label: {
    color: colors.feltDeep,
    fontWeight: '700',
  },
  hint: {
    color: colors.felt,
    fontSize: 14,
  },
  input: {
    minHeight: hitSize,
    borderRadius: 12,
    backgroundColor: colors.ok,
    color: colors.ink,
    paddingHorizontal: 12,
  },
  passwordRow: {
    gap: 8,
  },
  passwordInput: {
    flexGrow: 1,
  },
  reveal: {
    minHeight: hitSize,
    justifyContent: 'center',
  },
  revealText: {
    color: colors.feltDeep,
    fontWeight: '700',
  },
});
