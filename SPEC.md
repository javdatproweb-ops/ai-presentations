# Technical Specification (SPEC) — **SlideCraft AI** (`ai-presentations`)

## 1. Технологический стек

- **Фреймворк (Фронтенд + Бэкенд):** Next.js 15+ (App Router, React 19, TypeScript 5.8, Server Route Handlers с потоковой передачей SSE / `ReadableStream`).
- **Стилизация и UI-система:** Tailwind CSS v4 + Radix UI Primitives (слайдеры, диалоги, поповеры, контекстные меню) + `lucide-react` (строгие линейные иконки).
- **Микровзаимодействия и анимации:** `motion` (`motion/react`) — пружинное появление слайдов во время стриминга, плавная перегруппировка ленты слайдов, переходы «До / После».
- **Хранение данных (без авторизации):**
  - **Основное локальное хранилище:** SQLite (`better-sqlite3` + `drizzle-orm`) в локальном файле `./data/presentations.db` — надёжное хранение проектов любого объёма (включая встроенные изображения из импортированных PPTX/DOCX без ограничения 5 МБ `localStorage`) и пользовательских стилей.
  - **Клиентский буфер и офлайн-кэш:** `IndexedDB` (`idb-keyval`) для мгновенного автосохранения черновика на каждом шаге редактирования + `localStorage` для UI-предпочтений (выбранная модель LLM, масштаб холста, сетка направляющих).
- **Управление состоянием редактора:** `Zustand` с транзакционным middleware истории (`past[]`, `present`, `future[]`, `pendingAiDiff`).
- **LLM-провайдеры (серверные Route Handlers):**
  - **Google Gemini REST / Streaming API:** основная модель `gemini-4-hydrogen` (Gemini Hydrogen) с автоматическим внутренним каскадом `gemini-4-hydrogen` → `gemini-3.1-flash-lite` → `gemini-3.5-flash`.
  - **Groq OpenAI-совместимый API:** модель `openai/gpt-oss-120b` через `https://api.groq.com/openai/v1/chat/completions`.
  - Валидация структурированных ответов: `Zod`.
- **Парсинг и импорт документов:**
  - **PPTX (отдельный модуль `src/modules/pptx-importer`):** `jszip` + `fast-xml-parser` — прямой разбор OpenXML (`presentation.xml`, `theme1.xml`, `slideMasters`, `slideLayouts`, `slideN.xml`, `.rels`, `ppt/media/*`) с сохранением исходных координат, шрифтов, палитры, таблиц, графиков и изображений.
  - **DOCX:** `mammoth` — извлечение семантической структуры (заголовки `H1–H4`, списки, таблицы, base64-изображения).
  - **PDF:** `unpdf` (`pdfjs-dist` сборка для Node.js) — постраничное извлечение текста и структуры разделов.
- **Графики в редакторе:** `Recharts` (чистый адаптивный SVG-рендер диаграмм `bar`, `line`, `area`, `pie`, `donut`).
- **Векторный экспорт (без растровых скриншотов):**
  - **PDF (100% векторный):** `pdf-lib` + `@pdf-lib/fontkit` со встроенными кириллическими TTF-шрифтами (`Inter`, `IBM Plex Sans`, `Unbounded`, `PT Serif`) для прямой записи векторных текстовых операторов (выделяемый и индексируемый текст), векторных фигур, таблиц и графиков + дополнительный векторный печатный маршрут `/print/[id]` (`@page { size: 1280px 720px; margin: 0; }`) без использования `html2canvas`.
  - **PPTX (100% нативный):** `pptxgenjs` — генерация редактируемых текстовых рамок (`addText`), таблиц (`addTable`), векторных фигур схем (`addShape`), изображений (`addImage`) и нативных диаграмм Office (`addChart`).
- **Линтеры и тестирование:** ESLint 9, TypeScript (`tsc --noEmit`), Playwright (`@playwright/test`) + проверка экспортированных бинарников `PDF` и `PPTX` в автотестах.

---

## 2. Конфигурация окружения (`.env`)

```env
# Google Gemini (основной генератор структуры, композиций, графиков и стилей)
GEMINI_API_KEY="AIzaSy..."
GEMINI_MODEL="gemini-4-hydrogen"

# Groq (быстрые AI-правки и автоматический межпровайдерский fallback)
GROQ_API_KEY="gsk_..."
GROQ_BASE_URL="https://api.groq.com/openai/v1"
GROQ_MODEL="openai/gpt-oss-120b"
```

---

## 3. Архитектура директорий проекта

```text
ai-presentations/
├── data/                                   # Локальная БД SQLite (presentations.db, в .gitignore)
├── public/
│   └── fonts/                              # Кириллические TTF-шрифты для встраивания в векторный PDF
├── src/
│   ├── app/
│   │   ├── page.tsx                        # Главная витрина проектов (история, поиск, импорт, создание)
│   │   ├── editor/[id]/page.tsx            # Визуальный и AI-редактор презентации
│   │   ├── present/[id]/page.tsx           # Полноэкранный режим демонстрации слайдов
│   │   ├── print/[id]/page.tsx             # Чистый векторный DOM/SVG-маршрут 1280x720 для печати
│   │   ├── api/
│   │   │   ├── projects/route.ts           # Список проектов и создание (SQLite)
│   │   │   ├── projects/[id]/route.ts      # Чтение, сохранение, переименование, удаление проекта
│   │   │   ├── styles/route.ts             # CRUD пользовательских дизайн-стилей
│   │   │   ├── import/doc/route.ts         # Серверный парсинг DOCX и PDF
│   │   │   ├── import/pptx/route.ts        # Импорт PPTX через изолированный модуль pptx-importer
│   │   │   ├── export/pdf/route.ts         # Генерация векторного PDF с выделяемым кириллическим текстом
│   │   │   ├── export/pptx/route.ts        # Генерация нативного редактируемого PPTX (PptxGenJS)
│   │   │   └── ai/
│   │   │       ├── status/route.ts         # Статус провайдеров, доступные модели и активный режим
│   │   │       ├── generate/route.ts       # Потоковая SSE-генерация презентации (ReadableStream)
│   │   │       ├── edit/route.ts           # AI-команды для блока / слайда / всей презентации (возврат Diff)
│   │   │       └── style/route.ts          # Генерация нового дизайн-стиля по промпту
│   │   ├── layout.tsx
│   │   └── globals.css
│   ├── modules/
│   │   └── pptx-importer/                  # ОТДЕЛЬНЫЙ НЕЗАВИСИМЫЙ МОДУЛЬ ИМПОРТА PPTX
│   │       ├── index.ts                    # Публичный API модуля: importPptxBuffer(buffer)
│   │       ├── zipReader.ts                # Распаковка OpenXML пакета и связей (.rels)
│   │       ├── themeParser.ts              # Извлечение clrScheme, fontScheme и фонов мастер-слайдов
│   │       ├── geometryMapper.ts           # Перевод EMU (914400 EMU/inch) в сетку 1280x720
│   │       ├── shapeAndTextParser.ts       # Парсинг p:sp, a:r, кегля, цветов, выравнивания и списков
│   │       ├── tableAndChartParser.ts      # Парсинг a:tbl и c:chart XML в редактируемые структуры
│   │       └── mediaExtractor.ts           # Извлечение изображений ppt/media/* в Data URL / локальный стор
│   ├── server/
│   │   ├── db/
│   │   │   ├── index.ts                    # Инициализация better-sqlite3 и авто-миграция таблиц
│   │   │   └── schema.ts                   # Drizzle ORM схема (presentations, custom_styles)
│   │   ├── ai/
│   │   │   ├── router.ts                   # Оркестратор моделей: выбор провайдера + каскадный fallback
│   │   │   ├── geminiProvider.ts           # Клиент Gemini (gemini-4-hydrogen -> 3.1-flash-lite -> 3.5-flash)
│   │   │   ├── groqProvider.ts             # Клиент Groq (openai/gpt-oss-120b)
│   │   │   ├── prompts.ts                  # Системные промпты раскадровки, режимов preserve/enhance и правок
│   │   │   └── schemas.ts                  # Строгие Zod-схемы слайдов, элементов, графиков и тем
│   │   └── exporters/
│   │       ├── pdfVectorExporter.ts        # Векторная сборка PDF через pdf-lib + fontkit
│   │       └── pptxNativeExporter.ts       # Нативная сборка PPTX через pptxgenjs
│   ├── lib/
│   │   ├── themes/
│   │   │   ├── builtinThemes.ts            # 5 полноценных встроенных стилей (типографика, сетка, декор)
│   │   │   └── themeValidator.ts           # Проверка контраста WCAG AA для AI-сгенерированных стилей
│   │   ├── layouts/
│   │   │   ├── layoutRegistry.ts           # 12 композиций макетов и геометрия их слотов в сетке 1280x720
│   │   │   └── layoutConverter.ts          # Безболезненная переупаковка контента при смене макета слайда
│   │   └── overflow/
│   │       └── overflowGuard.ts            # Контроль переполнения: адаптация кегля, смена макета, сплит слайда
│   ├── store/
│   │   └── useEditorStore.ts               # Состояние холста, выделения, Diff «До/После» и транзакционный Undo/Redo
│   ├── components/
│   │   ├── dashboard/                      # Карточки проектов, модалка генерации и импорта файлов
│   │   ├── editor/
│   │   │   ├── SlideCanvas.tsx             # Масштабируемый холст 1280x720 с Smart Guides
│   │   │   ├── DraggableResizableBox.tsx   # Drag-and-Drop + 8 ручек Resize + магнитная привязка
│   │   │   ├── InlineTextEditor.tsx        # Прямое редактирование текста и списков на слайде
│   │   │   ├── TopToolbar.tsx              # Ползунок шрифта, форматирование, вставка блоков, Undo/Redo, модель AI
│   │   │   ├── SlideFilmstrip.tsx          # Левая лента слайдов со стриминг-анимацией и сортировкой
│   │   │   ├── InspectorPanel.tsx          # Правая панель: галерея макетов, стили, редактор данных графика/таблицы
│   │   │   ├── AiCommandBar.tsx            # Свободные AI-команды (Блок / Слайд / Вся презентация)
│   │   │   └── AiDiffReviewModal.tsx       # Визуальное сравнение «До / После» с подтверждением или отменой
│   │   └── elements/                       # Рендереры: TextBlock, ChartBlock, TableBlock, DiagramBlock, ImageBlock
│   └── types/
│       └── presentation.ts                 # Единые TypeScript-интерфейсы AST презентации
├── e2e/                                    # Комплексные E2E-тесты Playwright
├── playwright.config.ts
├── drizzle.config.ts
├── .env.example
└── package.json
```

---

## 4. Единая модель данных (Slide AST и SQLite)

### 4.1. Координатная система холста
Все элементы слайда хранят геометрию в **логических координатах `1280 × 720`** (соотношение `16:9`):
- В веб-редакторе холст масштабируется через `transform: scale(viewportWidth / 1280)` — на любом экране (от `360px` смартфона до `4K` монитора) верстка остаётся математически идентичной.
- В векторном PDF страница имеет размер `1280 × 720 pt` (прямое соответствие `1:1`).
- В `PptxGenJS` (`LAYOUT_16x9`, `10 × 5.625` дюймов) координаты переводятся формулой: `inchX = (x / 1280) * 10`, `inchY = (y / 720) * 5.625`, а кегль шрифта масштабируется коэффициентом `0.5625` (`72pt/inch * 10in / 1280px`).

### 4.2. Типы элементов слайда (`SlideElement`)
1. `text` — роль (`title` | `subtitle` | `body` | `metricValue` | `metricLabel` | `quote` | `caption`), контент (структурированный массив абзацев/спанов со стилями `bold`, `italic`, `underline`, `color`, `listType`), `fontSize` (`12–120`), `lineHeight`, `align`, `fontFamilyOverride`.
2. `chart` — `chartType` (`bar` | `line` | `area` | `pie` | `donut`), `title`, `categories: string[]`, `series: { name: string; values: number[]; color?: string }[]`, `showLegend`, `showGrid`, `unit`.
3. `table` — `headers: string[]`, `rows: string[][]`, `columnWidths?: number[]`, `zebra: boolean`, `highlightHeader: boolean`.
4. `diagram` — `variant` (`process` | `timeline` | `funnel` | `hierarchy` | `comparison`), `nodes: { id: string; title: string; subtitle?: string; accent?: string }[]`.
5. `image` — `src` (Data URL или HTTPS URL), `alt`, `objectFit` (`cover` | `contain`), `borderRadius`, `caption`.
6. `shape` — декоративные или структурные карточки/разделители из импортированного PPTX или дизайн-стиля (`rect`, `line`, `badge`).

### 4.3. Таблицы SQLite (`src/server/db/schema.ts`)
- **`presentations`**:
  - `id` (`text`, PK, nanoid)
  - `title` (`text`)
  - `theme_id` (`text` — ID встроенного или пользовательского стиля)
  - `slide_count` (`integer`)
  - `source_type` (`text`: `'prompt'` | `'text'` | `'docx'` | `'pdf'` | `'pptx'`)
  - `document_json` (`text` — сериализованный JSON полного `PresentationDocument`)
  - `thumbnail_json` (`text` — снимок 1-го слайда для мгновенного рендера карточки на главной без загрузки всех 30 слайдов)
  - `created_at` (`integer`, timestamp)
  - `updated_at` (`integer`, timestamp)
- **`custom_styles`**:
  - `id` (`text`, PK)
  - `name` (`text`)
  - `prompt` (`text` — исходный запрос пользователя)
  - `tokens_json` (`text` — валидированный `DesignThemeTokens`)
  - `created_at` (`integer`, timestamp)

---

## 5. Спецификация LLM-оркестратора и Fallback (`src/server/ai/router.ts`)

### 5.1. Цепочки выбора моделей
1. **Режим «Авто» для тяжёлых генеративных задач** (создание презентации, структурирование `DOCX/PDF`, подбор композиций и графиков, генерация дизайн-стиля):
   - Попытка 1: `process.env.GEMINI_MODEL` (по умолчанию `gemini-4-hydrogen`).
   - Попытка 2 (внутренний fallback Gemini при `404 Model not found`, `429 Quota exceeded`, `503` или таймауте): `gemini-3.1-flash-lite`.
   - Попытка 3 (второй внутренний fallback Gemini): `gemini-3.5-flash`.
   - Попытка 4 (межпровайдерский fallback на Groq): `process.env.GROQ_MODEL` (`openai/gpt-oss-120b`).
2. **Режим «Авто» для быстрых правок в редакторе** (`/api/ai/edit` — сокращение, перевод, рерайт блока/слайда, текст → график):
   - Попытка 1: Groq `openai/gpt-oss-120b` (~500 токенов/сек — отклик за доли секунды).
   - Попытка 2 (межпровайдерский fallback на Gemini): `gemini-4-hydrogen` → `gemini-3.1-flash-lite` → `gemini-3.5-flash`.
3. **Ручной режим в UI:** если пользователь явно выбрал конкретную модель в выпадающем списке интерфейса, запрос сначала отправляется строго в неё; если она возвращает ошибку API или лимит, срабатывает автоматический аварийный fallback с явным бейджем в ответе: *«Выполнено через резервную модель [Имя], так как выбранная модель временно недоступна»*.

### 5.2. Потоковый протокол генерации (`POST /api/ai/generate`)
Ответ передаётся как `Content-Type: text/event-stream` (SSE). События потока:
- `event: meta` — `{ activeModel, fallbackUsed, totalPlannedSlides }`
- `event: outline` — массив заголовков и выбранных макетов будущих слайдов (позволяет сразу показать скелетоны нужных макетов).
- `event: slide` — готовый, прошедший `Zod`-валидацию и `OverflowGuard` объект очередного слайда `{ index, slide }`. Клиент немедленно добавляет его в презентацию с пружинной анимацией `motion`.
- `event: overflow_split` — уведомление, если `OverflowGuard` аккуратно выделил избыточный материал в дополнительный слайд.
- `event: done` — финальная фиксация проекта в SQLite.

---

## 6. Алгоритм контроля переполнения (`OverflowGuard`)

Для полного исключения обрезания текста и некорректных переносов слов применяется трёхуровневый конвейер:

1. **Типографические ограничения CSS и векторного рендера:**
   - На всех текстовых контейнерах установлено `hyphens: none; word-break: normal; overflow-wrap: break-word;` (слова никогда не рвутся дефисами по слогам, длинные URL/термины переносятся целиком на новую строку).
   - Запрещены `line-clamp` и `text-overflow: ellipsis` внутри слайдов.
2. **Математический расчёт заполнения слота (`measureTextBoxHeight`):**
   - Для каждого текстового блока по ширине `w`, кеглю `fontSize`, `lineHeight` и метрикам символов кириллицы/латиницы вычисляется реальное число строк и требуемая высота `requiredHeight`.
3. **Трёхступенчатая автокоррекция (до рендера и при изменении макета):**
   - **Ступень А (Адаптация кегля):** если `requiredHeight > h`, кегль плавно уменьшается с шагом `1pt` до минимально допустимого порога читаемости роли (для заголовка — не ниже `26pt`, для основного текста — не ниже `15pt`).
   - **Ступень Б (Смена композиции):** если при минимальном кегле текст всё ещё не помещается (например, слишком длинные карточки в `three-column-cards`), макет автоматически переключается на более ёмкий (`two-column-editorial` или `structured-list`).
   - **Ступень В (Перенос на следующий слайд):** если суммарный объём пунктов/абзацев превышает ёмкость одного слайда, элементы делятся по логической границе абзацев/пунктов списка, и создаётся следующий слайд-продолжение с тем же стилем и аккуратным заголовком.

---

## 7. Пять встроенных дизайн-стилей (полная смена эстетики и композиции)

| ID стиля | Название и характер | Шрифтовая пара (Кириллица) | Фон / Карточки / Акцент | Геометрия, сетка и композиционные детали |
| :--- | :--- | :--- | :--- | :--- |
| `swiss-editorial` | **Swiss Editorial** (Швейцарский модернизм) | Заголовки: `Plus Jakarta Sans` (700) / Текст: `Inter` (400/500) | Холст `#FAF9F6`, карточки `transparent`, линии `#18181B`, акцент `#E11D48` | Радиус `0px`, видимые модульные направляющие `1px`, крупная колонка номера слайда `01 /`, асимметричный левый отступ |
| `executive-keynote` | **Executive Keynote** (Продуктовый минимализм) | Заголовки: `Inter` (`tracking: -0.035em`, 600) / Текст: `Inter` | Холст `#F5F5F7`, карточки `#FFFFFF` с микро-границей `#E5E7EB`, акцент `#0066CC` | Радиус `18px`, просторные поля `64px`, крупные выноски цифр, чистые плашки без лишних рамок |
| `financial-terminal` | **Financial Terminal** (Институциональный консалтинг) | Заголовки: `IBM Plex Sans` (600) / Текст и цифры: `IBM Plex Sans` + `IBM Plex Mono` | Холст `#0B0F17`, поверхности `#131B2B`, рамки `#24324B`, акценты `#10B981` и `#38BDF8` | Радиус `6px`, верхний аналитический колонтитул (Running Header) с линией на каждом слайде, табличная строгость |
| `editorial-serif` | **Editorial Serif** (Журнальная антиква) | Заголовки: `PT Serif` / `Playfair Display` / Текст: `Onest` | Холст `#F6F0E6`, карточки `#EFE7DA`, чернила `#162A22`, терракотовый акцент `#B45309` | Радиус `4px`, тонкие двойные декоративные линейки, центрированные или книжные пропорции заголовков, выразительные кавычки цитат |
| `bauhaus-construct` | **Bauhaus Construct** (Архитектурная геометрия) | Заголовки: `Unbounded` (600) / Текст: `Onest` | Холст `#EEF1F4`, карточки `#FFFFFF`, жёсткий контур `#111315`, акценты `#1D4ED8` и `#D97706` | Радиус `0px`, чёткие конструктивные рамки `2px solid #111315` с жёстким графическим смещением `4px`, акцентные цветные плашки заголовков |

---

## 8. Механика редактора, «До / После» и транзакционного Undo / Redo

1. **Состояние `useEditorStore`:**
   - `past: PresentationSnapshot[]` (стек до 100 шагов)
   - `present: PresentationDocument`
   - `future: PresentationSnapshot[]`
   - `pendingProposal: { scope: 'element' | 'slide' | 'deck'; summary: string; modelUsed: string; beforeDoc: PresentationDocument; afterDoc: PresentationDocument; affectedSlideIds: string[] } | null`
2. **Поток AI-правки с обязательным подтверждением:**
   - Пользователь выделяет элемент (или выбирает «Слайд» / «Вся презентация») и вводит команду в `AiCommandBar`.
   - Сервер `/api/ai/edit` возвращает модифицированную копию целевых элементов/слайдов, **не изменяя** `present`.
   - Открывается `AiDiffReviewModal`: слева рендерится мини-холст «До», справа — «После» (для массовой операции по всей презентации можно листать все затронутые и добавленные слайды).
   - Только по клику **«Применить правки»** текущий `present` целиком пушится как **одна запись** в `past[]`, а `afterDoc` становится новым `present`. Нажатие `Ctrl+Z` откатывает всю массовую AI-операцию за одно действие.

---

## 9. Пошаговые инструкции по получению ключей во внешних сервисах

Ниже приведены подробные инструкции со всеми кликами для заполнения файла `.env` в корне проекта `d:\Жавдат\ai-presentations\.env`.

### 9.1. Получение ключа `GEMINI_API_KEY` (Google AI Studio)

1. Откройте браузер и перейдите по адресу: `https://aistudio.google.com/`
2. В правом верхнем углу нажмите кнопку **Sign in** и войдите в свой аккаунт Google (Gmail).
   - *Если вход выполняется впервые:* появится окно приветствия с условиями использования — поставьте галочку согласия с условиями сервиса и нажмите кнопку **Continue** (Продолжить).
3. В левом вертикальном меню в самом верху нажмите на пункт **Get API key** (значок ключа).
4. На открывшейся странице **API Keys** нажмите синюю кнопку **Create API key** (Создать API-ключ) в правом верхнем углу.
5. Откроется всплывающее окно:
   - Если у вас ещё нет облачного проекта, нажмите кнопку **Create API key in new project** (Создать ключ в новом проекте).
   - Если список проектов уже есть, выберите любой проект из выпадающего списка *Search Google Cloud projects* и нажмите **Create API key in existing project**.
6. Подождите 3–5 секунд, пока сгенерируется строка ключа (она начинается с символов `AIzaSy...`).
7. Нажмите кнопку **Copy** (Скопировать) справа от появившегося ключа.
8. Откройте файл `.env` в папке `d:\Жавдат\ai-presentations` и вставьте скопированное значение в строку:
   ```env
   GEMINI_API_KEY="ваш_скопированный_ключ"
   GEMINI_MODEL="gemini-4-hydrogen"
   ```

### 9.2. Получение ключа `GROQ_API_KEY` (Groq Cloud Console)

1. Откройте браузер и перейдите по адресу: `https://console.groq.com/`
2. На экране входа выберите удобный способ авторизации:
   - Нажмите **Continue with Google** (Войти через Google) или **Continue with GitHub** (Войти через GitHub), либо введите свою почту в поле Email и нажмите **Continue**.
3. После входа в панель управления Groq Console обратите внимание на левое боковое меню и нажмите на пункт **API Keys** (значок ключа).
4. В центральной части страницы **API Keys** нажмите кнопку **Create API Key** (Создать API-ключ).
5. Появится модальное окно **Create API Key**:
   - В поле **Display Name for API Key** введите понятное имя, например: `ai-presentations`.
   - Нажмите кнопку **Submit** (Создать).
6. **Важно:** Groq показывает полный ключ только один раз сразу после создания (строка начинается с `gsk_...`). Нажмите кнопку **Copy** рядом с полем ключа, затем нажмите **Done**.
7. Откройте файл `.env` в папке `d:\Жавдат\ai-presentations` и вставьте ключ и параметры модели:
   ```env
   GROQ_API_KEY="ваш_скопированный_ключ_gsk"
   GROQ_BASE_URL="https://api.groq.com/openai/v1"
   GROQ_MODEL="openai/gpt-oss-120b"
   ```
