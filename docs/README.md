# Документация «Хитрый лес»

Исходный документ разложен по файлам. Код игры от этих текстов не зависит.

| Файл | Что внутри |
| --- | --- |
| [overview.md](overview.md) | Концепция, экраны, архитектура, монетизация, риски |
| [rules.md](rules.md) | Правила партии и значения `RulesConfig` по умолчанию |
| [roadmap.md](roadmap.md) | Этапы, сроки, как работать с ИИ, критерии версии 1.0 |
| [PLAN.md](PLAN.md) | План для ИИ: протокол и чеклисты приёмки |
| [prompts/developer.md](prompts/developer.md) | Промт, с которого собирается приложение |
| [prompts/animations.md](prompts/animations.md) | Промт на анимации и спецэффекты в коде |
| [art/style.md](art/style.md) | Общий стиль картинок и что делать, если генератор ошибается |
| [art/cards.md](art/cards.md) | Промты девяти животных, рубашки и специальных карт |
| [art/ui.md](art/ui.md) | Аватарки, фон стола, оживление аватарок |
| [art/effects.md](art/effects.md) | Спрайт-листы спецэффектов |
| [art/sounds.md](art/sounds.md) | Промты звуков и музыки |
| [QA.md](QA.md) | Ручная проверка перед релизом |
| [privacy.md](privacy.md) | Черновик политики конфиденциальности |
| [store-copy.md](store-copy.md) | Тексты для App Store и Google Play |
| [store-checklist.md](store-checklist.md) | Идентификаторы, сборки, скриншоты и анкеты магазинов |

Картинки кладутся в `assets/cards/`, `assets/ui/`, `assets/avatars/`, `assets/effects/`. Звуки — в `assets/sounds/`. Подключаются они одним файлом `src/assets.ts`.
