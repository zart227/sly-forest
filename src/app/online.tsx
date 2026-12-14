import { router } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ErrorToast } from '@/components/ErrorToast';
import { PrimaryButton } from '@/components/PrimaryButton';
import { goBack } from '@/navigation/goBack';
import { CODE_LENGTH, NAME_MAX, PASSWORD_LENGTH, isFixedDigits } from '@/online/constants';
import { callRoom } from '@/services/onlineApi';
import { setLobbyPassword } from '@/services/onlineLobbyMemory';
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
  const [createName, setCreateName] = useState('');
  const [createPassword, setCreatePassword] = useState('');
  const [showCreatePassword, setShowCreatePassword] = useState(false);
  const [specialCards, setSpecialCards] = useState(false);
  const [code, setCode] = useState('');
  const [joinPassword, setJoinPassword] = useState('');
  const [showJoinPassword, setShowJoinPassword] = useState(false);
  const [joinName, setJoinName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [errorToken, setErrorToken] = useState(0);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const dismissError = useCallback(() => setError(null), []);

  function showError(code: string): void {
    setError(code);
    setErrorToken((value) => value + 1);
  }

  async function createRoom(): Promise<void> {
    if (busyRef.current) {
      return;
    }
    busyRef.current = true;
    setBusy(true);
    try {
      const result = await callRoom('create', {
        name: createName.trim(),
        password: createPassword,
        specialCards,
      });
      if (result.ok) {
        setLobbyPassword(result.view.roomId, createPassword);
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
    if (busyRef.current) {
      return;
    }
    busyRef.current = true;
    setBusy(true);
    try {
      const result = await callRoom('join', {
        code: code.trim(),
        password: joinPassword,
        name: joinName.trim(),
      });
      if (result.ok) {
        setLobbyPassword(result.view.roomId, joinPassword);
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
      <Text style={styles.title}>{t('mode.online')}</Text>
      {error ? <ErrorToast key={errorToken} message={errorText(error, t)} onDismiss={dismissError} /> : null}
      <ScrollView
        style={styles.form}
        contentContainerStyle={styles.formContent}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.heading}>{t('online.create')}</Text>
        <Text style={styles.label}>{t('online.name')}</Text>
        <TextInput
          value={createName}
          onChangeText={setCreateName}
          maxLength={NAME_MAX}
          style={styles.input}
          accessibilityLabel={t('online.name')}
        />
        <Text style={styles.label}>{t('online.password')}</Text>
        <Text style={styles.hint}>{t('online.passwordHint')}</Text>
        <View style={styles.passwordRow}>
          <TextInput
            value={createPassword}
            onChangeText={(value) => setCreatePassword(keepDigits(value, PASSWORD_LENGTH))}
            maxLength={PASSWORD_LENGTH}
            keyboardType="number-pad"
            secureTextEntry={!showCreatePassword}
            autoCapitalize="none"
            autoCorrect={false}
            style={[styles.input, styles.passwordInput]}
            accessibilityLabel={t('online.password')}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={showCreatePassword ? t('online.hidePassword') : t('online.showPassword')}
            onPress={() => setShowCreatePassword((value) => !value)}
            style={styles.reveal}
          >
            <Text style={styles.revealText}>
              {showCreatePassword ? t('online.hidePassword') : t('online.showPassword')}
            </Text>
          </Pressable>
        </View>
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: specialCards }}
          onPress={() => setSpecialCards((value) => !value)}
          style={[styles.chip, specialCards && styles.chipOn]}
        >
          <Text style={styles.chipText}>
            {t('setup.specials')}: {specialCards ? t('common.on') : t('common.off')}
          </Text>
        </Pressable>
        <PrimaryButton
          label={t('online.create')}
          disabled={busy || !isFixedDigits(createPassword, PASSWORD_LENGTH)}
          onPress={() => void createRoom()}
        />

        <Text style={styles.heading}>{t('online.join')}</Text>
        <Text style={styles.label}>{t('online.code')}</Text>
        <Text style={styles.hint}>{t('online.codeHint')}</Text>
        <TextInput
          value={code}
          onChangeText={(value) => setCode(keepDigits(value, CODE_LENGTH))}
          maxLength={CODE_LENGTH}
          keyboardType="number-pad"
          style={styles.input}
          accessibilityLabel={t('online.code')}
        />
        <Text style={styles.label}>{t('online.password')}</Text>
        <Text style={styles.hint}>{t('online.passwordHint')}</Text>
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
        <Text style={styles.label}>{t('online.name')}</Text>
        <TextInput
          value={joinName}
          onChangeText={setJoinName}
          maxLength={NAME_MAX}
          style={styles.input}
          accessibilityLabel={t('online.name')}
        />
        <PrimaryButton
          label={t('online.join')}
          disabled={
            busy || !isFixedDigits(code, CODE_LENGTH) || !isFixedDigits(joinPassword, PASSWORD_LENGTH)
          }
          onPress={() => void joinRoom()}
        />
        <PrimaryButton label={t('common.back')} onPress={() => goBack('/mode')} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.feltDeep,
    paddingTop: 24,
    paddingHorizontal: 24,
    gap: 10,
  },
  form: {
    flex: 1,
  },
  formContent: {
    gap: 10,
    paddingBottom: 24,
  },
  title: {
    color: colors.cream,
    fontSize: 28,
    fontWeight: '700',
  },
  heading: {
    color: colors.cream,
    fontSize: 20,
    fontWeight: '700',
    marginTop: 8,
  },
  label: {
    color: colors.moss,
  },
  hint: {
    color: colors.moss,
    fontSize: 14,
  },
  input: {
    minHeight: hitSize,
    borderRadius: 12,
    backgroundColor: colors.cream,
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  revealText: {
    color: colors.cream,
    fontWeight: '600',
  },
  chip: {
    minHeight: hitSize,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.cream,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  chipOn: {
    backgroundColor: colors.ember,
    borderColor: colors.ember,
  },
  chipText: {
    color: colors.cream,
    fontWeight: '600',
  },
});
