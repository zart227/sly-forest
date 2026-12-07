import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { useTranslation } from 'react-i18next';

import { PrimaryButton } from '@/components/PrimaryButton';
import { CODE_LENGTH, NAME_MAX, PASSWORD_MAX } from '@/online/constants';
import { callRoom } from '@/services/onlineApi';
import { colors, hitSize } from '@/theme';

function errorText(code: string, translate: (key: string) => string): string {
  return code.startsWith('room.') ? translate(`online.${code}`) : translate(`errors.${code}`);
}

export default function OnlineScreen() {
  const { t } = useTranslation();
  const [createName, setCreateName] = useState('');
  const [createPassword, setCreatePassword] = useState('');
  const [specialCards, setSpecialCards] = useState(false);
  const [code, setCode] = useState('');
  const [joinPassword, setJoinPassword] = useState('');
  const [joinName, setJoinName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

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
        router.replace({ pathname: '/lobby', params: { password: createPassword } });
        return;
      }
      setError(result.error);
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
        router.replace({ pathname: '/lobby', params: { password: joinPassword } });
        return;
      }
      setError(result.error);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>{t('mode.online')}</Text>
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
      <TextInput
        value={createPassword}
        onChangeText={setCreatePassword}
        maxLength={PASSWORD_MAX}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        style={styles.input}
        accessibilityLabel={t('online.password')}
      />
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
      <PrimaryButton label={t('online.create')} disabled={busy} onPress={() => void createRoom()} />

      <Text style={styles.heading}>{t('online.join')}</Text>
      <Text style={styles.label}>{t('online.code')}</Text>
      <TextInput
        value={code}
        onChangeText={setCode}
        maxLength={CODE_LENGTH}
        keyboardType="number-pad"
        style={styles.input}
        accessibilityLabel={t('online.code')}
      />
      <Text style={styles.label}>{t('online.password')}</Text>
      <TextInput
        value={joinPassword}
        onChangeText={setJoinPassword}
        maxLength={PASSWORD_MAX}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        style={styles.input}
        accessibilityLabel={t('online.password')}
      />
      <Text style={styles.label}>{t('online.name')}</Text>
      <TextInput
        value={joinName}
        onChangeText={setJoinName}
        maxLength={NAME_MAX}
        style={styles.input}
        accessibilityLabel={t('online.name')}
      />
      <PrimaryButton label={t('online.join')} disabled={busy} onPress={() => void joinRoom()} />
      {error ? <Text style={styles.error}>{errorText(error, t)}</Text> : null}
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
  heading: {
    color: colors.cream,
    fontSize: 20,
    fontWeight: '700',
    marginTop: 8,
  },
  label: {
    color: colors.moss,
  },
  input: {
    minHeight: hitSize,
    borderRadius: 12,
    backgroundColor: colors.cream,
    color: colors.ink,
    paddingHorizontal: 12,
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
  error: {
    color: colors.danger,
  },
});
