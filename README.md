# Хитрый лес (`sly-forest`)

Карточная игра на блеф для 2–6 игроков. React Native, Expo SDK 58, TypeScript.

## Запуск

Нужен Node 22.13+.

```bash
npm install
npm start
```

Development build: `npx eas build --profile development`. Expo Go для SDK 58 может ещё не поддерживать все модули (MMKV).

## Экран телефона на компьютере

```bash
npm run phone
```

Открывает окно Chrome или Edge размером 390×844, как у телефона. Стол можно смотреть без установки на устройство. Сервер остаётся в этом терминале.

## Сетевой режим из нескольких окон

```bash
npm run lobby
```

Два таких окна, в каждом свой игрок. В первом откройте сеть и создайте комнату. Во втором войдите по коду и паролю. Окно можно добавить: `node scripts/dev-web.mjs --players 3` (до 6).

Нужны `EXPO_PUBLIC_SUPABASE_URL` и `EXPO_PUBLIC_SUPABASE_KEY` в `.env`, те же, что для телефона. Обновите страницу в том же окне, если сессия уже открыта: она хранится отдельно для каждого окна.

## Проверки

```bash
npm run lint
npm run typecheck
npm test
npm run check-assets
npm run simulate
```

Плейсхолдеры картинок и звуков: `npm run placeholders`.

## Документация

- [docs/overview.md](docs/overview.md) — концепция и архитектура
- [docs/rules.md](docs/rules.md) — правила
- [docs/PLAN.md](docs/PLAN.md) — этапы
- [docs/QA.md](docs/QA.md) — ручной QA
- [docs/privacy.md](docs/privacy.md) — черновик политики
- [docs/store-copy.md](docs/store-copy.md) — тексты магазинов

Bundle id `com.artsoft.slyforest` задан в `app.json` для iOS и Android. После первой публикации он не меняется.
