# Интерфейс: аватарки и стол

Стиль тот же, что у карт: [style.md](style.md).

## Фон стола

Файл: `assets/ui/table.png`. Вертикальный фон телефона 9:19.5, середина пустая под карты.

```
Top-down view of a cozy wooden table with soft green felt in the center, subtle vignette, flat vector style, muted pastel colors, empty space in the middle for cards, vertical 9:19.5 mobile background, same style as the animal cards. No text, no letters, no watermark, no logo.
```

## Аватарки

Квадрат 1:1, чтобы круглая обрезка не срезала лицо. Файлы в `assets/avatars/`.

Шаблон:

```
Flat vector avatar icon for a mobile card game player, square 1:1, circular crop-friendly composition, head and shoulders of a cute [ANIMAL] with a friendly slightly cunning smile, bold dark-brown outline, soft pastel palette, flat shading, plain solid pastel background color [COLOR]. Same style as the animal cards. No text, no letters, no watermark, no logo.
```

| Файл | `[ANIMAL]` | `[COLOR]` |
| --- | --- | --- |
| `raccoon.png` | raccoon | light blue |
| `cat.png` | cat | peach |
| `frog.png` | frog | mint |
| `penguin.png` | penguin | lavender |
| `pig.png` | pig | soft pink |
| `panda.png` | panda | pale yellow |

## Оживление аватарок

Для генератора видео, Rive или Lottie. На вход — готовая картинка аватарки.

```
Animate this flat vector avatar into a 2-second seamless loop: subtle idle motion, the character blinks once, makes a tiny sly smirk, and slightly tilts its head, then returns to the starting pose. Keep the flat vector style, outline and colors exactly the same, static plain background, no camera movement, no text.
```

Реакции, та же фраза, меняется только действие:

- Победа: `triumphant fist pump and a big grin`.
- Разоблачение: `shocked wide eyes and a sweat drop`.
- Проигрыш: `sad slump and a small sigh`.

## Магазин

Отдельно от игровых файлов, в `assets/store/` когда дойдёте до релиза:

- иконка приложения 1024×1024;
- 5–6 скриншотов стола, меню и итогов.
