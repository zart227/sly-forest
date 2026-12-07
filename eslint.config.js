const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const prettier = require('eslint-config-prettier');

module.exports = defineConfig([
  ...expoConfig,
  prettier,
  {
    ignores: ['dist/**', 'node_modules/**', '.expo/**'],
  },
  {
    files: ['src/i18n/index.ts'],
    rules: {
      'import/no-named-as-default-member': 'off',
    },
  },
  {
    files: ['src/engine/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'react', message: 'Engine must stay free of React.' },
            { name: 'react-native', message: 'Engine must stay free of React Native.' },
            { name: 'expo', message: 'Engine must stay free of Expo.' },
            { name: '@/online', message: 'Engine must not import online.' },
          ],
          patterns: ['react-native/*', 'expo-*', '@expo/*', '**/online/**'],
        },
      ],
    },
  },
  {
    files: ['src/online/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'react', message: 'Engine must stay free of React.' },
            { name: 'react-native', message: 'Engine must stay free of React Native.' },
            { name: 'expo', message: 'Engine must stay free of Expo.' },
          ],
          patterns: ['react-native/*', 'expo-*', '@expo/*'],
        },
      ],
    },
  },
]);
