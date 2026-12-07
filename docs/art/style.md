# Стиль картинок

Один стиль на все промты: плоская векторная иллюстрация, мягкие пастельные цвета, толстый тёмно-коричневый контур, детская настольная игра для 7+. Карта вертикальная, пропорция 2:3, скруглённые углы. На картинке нет текста: подписи ставит приложение. Все карты одного животного — один рисунок, в колоде четыре копии.

Генерируйте карты в одном чате или с одним и тем же описанием стиля, потом сверяйте их рядом. Перед публикацией проверьте, что лицензия генератора разрешает коммерческое использование.

Короткий шаблон, если нужен один запрос без полного текста из [cards.md](cards.md):

```
Flat vector illustration of a cute [animal], front view, expressive sly face, bold dark outline, soft pastel palette, centered on a vertical playing card 2:3 with rounded corners and a simple decorative frame, no text, clean transparent background, consistent children's board game style.
```

Короткая рубашка:

```
Back side of a playing card, 2:3 vertical, rounded corners, symmetrical pattern of paw prints and leaves in teal and cream, thin decorative border, flat vector style matching the animal cards, no text.
```

Короткий фон стола:

```
Top-down view of a cozy wooden table with soft green felt in the center, subtle vignette, flat vector style, muted colors, empty space in the middle for cards, vertical 9:19.5 mobile background.
```

Полные самодостаточные промты: [cards.md](cards.md), [ui.md](ui.md), [effects.md](effects.md).

## Если генератор портит результат

- Появился текст: допишите в конец `absolutely no text or letters anywhere`.
- Стиль поплыл: приложите готовую карту как референс и напишите `match the exact style, outline thickness and palette of the reference`.
- Рамки разные: сгенерируйте рамку один раз и наложите её на животных в редакторе.
- Прозрачный фон не получается: попросите фон `#00FF00` и вырежьте его.
- Ровная сетка спрайта не получается: генерируйте кадры по одному и соберите лист сами.
