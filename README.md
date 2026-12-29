# Doski

**Doski - минималистичный плагин для канбан-досок в настольном Obsidian.**

Начните с названий задач и трёх колонок. По мере необходимости добавляйте этапы, настраивайте цвета и сроки, назначайте исполнителей. Для каждой доски можно выбрать свой порядок работы.

[English](#english) · [Пример настроенной доски](#2-настроить-доску-под-проект) · [Установка](#установка) · [Быстрый старт](#быстрый-старт)

💬 **[Оставить отзыв или предложить идею](https://github.com/TroyDiFlex/Doski/discussions)** · [Сообщить об ошибке](https://github.com/TroyDiFlex/Doski/issues)

## От личных дел до нескольких проектов

### 1. Личная доска с подсветкой колонок

Цвет подсветки можно выбрать для каждой колонки. На доске поездки к морю планы отмечены голубым, дела в работе - янтарным, выполненные задачи - зелёным.

![Тёмная доска поездки к морю с голубой, янтарной и зелёной подсветкой трёх колонок](images/ru/simple-dark-glow.png)

Чтобы выбрать цвет, нажмите **⋯** в заголовке колонки. Чтобы добавить задачу, введите название и нажмите Enter. Сроки и теги можно пропустить.

### 2. Настроить доску под проект

После поездки делаем путеводитель. Для редакции добавили колонку "На проверке", выбрали цвета колонок и тегов, распределили задачи между Аней и Максом. Первое прикреплённое изображение служит обложкой даже в компактном режиме. Обложки можно отключить в параметрах доски, сняв галочку **Показывать изображения на карточках**. В открытой задаче все изображения видны в разделе **Вложения**. Нажмите на изображение, чтобы увеличить его.

![Доска путеводителя с обложками, цветными тегами, исполнителями и прогрессом работы над картой](images/ru/studio.png)

### 3. Разобрать одну задачу по шагам

В режиме **Список** открываем задачу "Выбрать тропу к маяку". Два шага из трёх уже выполнены. Максу осталось проверить время отлива. Справа видны напоминание и комментарий о последнем автобусе.

![Список дел с этапами маршрута и открытой панелью задачи справа](images/ru/list-dark-glow.png)

### 4. Собрать сроки с нескольких досок

В разделе **По срокам** собраны задачи по путеводителю, фотосъёмке и подкасту. Чтобы повторить настройку на снимке, нажмите **Добавить колонку**, назовите её "Через 2-3 дня" и укажите конец периода через 3 дня. Скройте пустые колонки и закрепите этот вид звёздочкой.

![Задачи трёх проектов на сегодня, завтра и через 2-3 дня, включая повтор по рабочим дням](images/ru/dates.png)

### 5. Спланировать выпуск на месяц

На диаграмме **Гант** видно, что вёрстка начинается 23 апреля, когда заканчивается работа над атласом птиц. Если иллюстрации задержатся, перетащите полосу вёрстки целиком или потяните за край, чтобы изменить только одну дату.

![Апрельский план путеводителя от первой прогулки до передачи макета в печать 30 апреля](images/ru/gantt.png)

*Снимки сделаны в браузерном демо на коде Doski с вымышленными данными. Значки и оформление в Obsidian могут отличаться.*

## Возможности

- **Канбан, список и Гант.** Переключайтесь между представлениями одной доски. Изменения в карточке видны во всех трёх.
- **Обзор проектов.** Откройте **По срокам**, чтобы увидеть ближайшие задачи со всех досок. В разделе **По параметрам** сгруппируйте их по приоритету, постановщику, исполнителю или тегу.
- **Карточки.** Разбивайте задачу на шаги, отмечайте выполненные пункты, добавляйте комментарии и файлы.
- **Повторы и напоминания.** Выберите дни недели для регулярных задач и укажите, когда о них напомнить.
- **История.** Просматривайте изменения и отменяйте ошибочные правки.

## Как настроить Doski под себя

| Что хочется изменить | Как это сделать |
| --- | --- |
| Сохранять правки при закрытии карточки | В **Параметрах** включено **Сохранять при закрытии**. Нажмите Enter, чтобы добавить этап, затем закройте карточку крестиком или Esc. **Отмена** сбрасывает правки. |
| Видеть свой порядок работы | Добавьте колонки, назовите их по этапам проекта и выберите цвета. |
| Поместить на экран больше задач | Включите **Компактные карточки** в параметрах доски. |
| Скопировать картинку | Нажмите правой кнопкой на обложку, предпросмотр или увеличенное изображение и выберите **Копировать изображение**. |
| Начинать день с ближайших сроков | Откройте **По срокам** и нажмите звёздочку, чтобы закрепить этот вид при запуске. |
| Учитывать выходные и отпуск | Задайте рабочие дни и отпуск. Для нужных задач выберите повтор **По рабочему графику**. |
| Автоматически указывать своё имя в новых карточках | Заполните **Мой профиль**. Имя появится в поле **Постановщик**. |

## Установка

Откройте [Doski в каталоге Obsidian](https://community.obsidian.md/plugins/doski) и нажмите **Add to Obsidian**. В настольном приложении выберите **Установить → Включить**.

Можно также найти **Doski** в разделе **Настройки → Сторонние плагины → Обзор**. Если установка через каталог пока недоступна, воспользуйтесь инструкцией ниже.

<details>
<summary>Установить из GitHub вручную</summary>

1. Скачайте из [последнего релиза](https://github.com/TroyDiFlex/Doski/releases/latest) файлы `main.js`, `manifest.json` и `styles.css`.
2. Поместите их в папку `.obsidian/plugins/doski/` внутри хранилища. Если изменили папку конфигурации, используйте её вместо `.obsidian`.
3. Перезапустите Obsidian и включите Doski в разделе сторонних плагинов.

</details>

Если язык Obsidian русский, Doski откроется на русском. В остальных случаях интерфейс будет на английском. Имена досок и колонок сохраняются при смене языка.

## Быстрый старт

1. В палитре команд выберите **Doski: Открыть доски** или нажмите значок колонок на боковой ленте. Нажмите **Создать файл досок** и подтвердите. Если ожидали увидеть прежние задачи, сначала восстановите резервную копию.
2. На доске **Основная** нажмите **Добавить задачу**. Введите `Проверить макет #печать !1 @завтра` и нажмите Enter. Появится карточка с тегом "печать", высоким приоритетом и сроком на завтра. Ctrl+Enter открывает подробности, Esc отменяет ввод.
3. Откройте карточку и добавьте два шага, например "Проверить текст" и "Согласовать обложку". Отметьте первый шаг, чтобы увидеть прогресс на доске.

## Данные и конфиденциальность

С версии 3.1.0 файлы релиза можно проверить без сборки. Сравните SHA-256 каждого файла с суммой в [релизе](https://github.com/TroyDiFlex/Doski/releases) или проверьте происхождение через GitHub CLI командой `gh attestation verify main.js --repo TroyDiFlex/Doski`. Повторите для `manifest.json` и `styles.css`. Проверка подтверждает связь с исходным кодом. Для поиска вредоносных программ используйте антивирус.

- В корне хранилища находятся файл `Doski.json` с задачами, комментариями, расписанием и историей и папка `Doski attachments/` с копиями вложений. Сохраняйте их вместе. При удалении плагина они остаются. В истории могут храниться прежние значения.
- Плагин обращается к файлам через Node.js, проверяет изменения перед записью и заменяет файл через временную копию. Пока плагин включён, он следит за файлом даже при закрытой вкладке, обновляет повторы и отметки об уведомлениях. Не редактируйте доску одновременно на разных устройствах. Автоматического объединения правок нет.
- Имя профиля и настройки вида хранятся локально на устройстве для каждого хранилища. Напоминания работают по местному времени при открытом Obsidian. Системные уведомления могут показывать названия четырёх задач.
- По вашей команде плагин копирует в буфер обмена описание задачи, путь к файлу досок или изображение в исходном разрешении. При вставке нескольких строк в поле этапов каждая строка становится отдельным шагом.
- Плагин не обращается к сети, не собирает статистику, не требует оплаты и регистрации. "ИИ-агент" обозначает автора задачи. Отправки данных в ИИ нет. Сервисы синхронизации и резервного копирования могут копировать файлы хранилища.

Лицензия [MIT](LICENSE). Плагин разработан TroyDiFlex с помощью OpenAI Codex. Сборка и установка зависимостей не нужны. Для проверки в Node.js 20+ выполните `node tests/check.cjs` из корня репозитория.

---

## English

**Doski is a minimalist Kanban plugin for Obsidian desktop.**

Start with task names and three columns. Add checklists, colors, deadlines and assignees as you need them. Each board can follow its own workflow.

[Русский](#doski) · [Custom board example](#2-tailor-the-board-to-a-project) · [Installation](#installation) · [Quick start](#quick-start)

💬 **[Share feedback or suggest an idea](https://github.com/TroyDiFlex/Doski/discussions)** · [Report an issue](https://github.com/TroyDiFlex/Doski/issues)

### From a personal checklist to multiple projects

#### 1. A personal board with glowing column headers

Each column can glow in a color of your choice. For this seaside trip, we chose sky blue for **To do**, amber for **In progress** and green for **Done**.

![Dark seaside trip board with blue, amber and green highlights along the tops of the columns](images/en/simple-dark-glow.png)

Click **⋯** in a column header to pick its color. To add a task, type a title and press Enter. Dates and tags are optional.

#### 2. Tailor the board to a project

Back from the trip, we're making a coastal guide. We added an "In review" column, chose colors for columns and tags, and assigned tasks to Anna and Max. The first attached image appears on the card, even in compact mode. To hide covers, turn off **Show images on cards** in board settings. Open a task to see all images under **Attachments**. Click an image to enlarge it.

![Coastal guide board with illustrated covers, colored tags, assignees and a trail map progress bar](images/en/studio.png)

#### 3. Break down a task

In **List** view, we can see that two steps of "Plan the lighthouse walk" are complete. Max still needs to check the tide times. The panel on the right shows a reminder and a comment about the last bus.

![List view with the route checklist and the selected task's details on the right](images/en/list-dark-glow.png)

#### 4. See deadlines across boards

**By date** brings the guide, photography and podcast tasks together. To recreate the third column, click **Add column**, name it "In 2-3 days" and set the period to end in 3 days. Hide empty columns and click the star to open this view at startup.

![Three projects grouped by Today, Tomorrow and In 2-3 days, with a recurring weekday task](images/en/dates.png)

#### 5. Schedule a month of work

In **Gantt**, the page layout starts on April 23, the day the seabird atlas is due. If the artwork runs late, drag the layout bar to move the task or drag one edge to adjust a single date.

![April timeline for the guide from the first walk to sending the files to print on April 30](images/en/gantt.png)

*These screenshots use Doski's view code in a browser demo with fictional tasks. Icons and styling may differ in Obsidian.*

### Features

- **Kanban, list and Gantt views.** Edit a card once and see the change in all three views.
- **Cross-board planning.** Choose **By date** to see upcoming deadlines across projects. Use **By field** to group tasks by priority, requester, assignee or tag.
- **Task cards.** Break work into steps, track progress, add comments and attach files.
- **Recurring tasks and reminders.** Pick weekdays for recurring work and set a reminder time.
- **History.** Review changes and undo mistakes.

### Customize your workspace

| Goal | How to set it up |
| --- | --- |
| Save edits when closing a task | **Settings → Autosave on close** is on by default. Press Enter to add a step, then close with × or Esc. **Cancel** discards edits. |
| Match your workflow | Add columns, name them after your project stages and choose their colors. |
| Fit more tasks on screen | Enable **Compact cards** in board settings. |
| Copy an image | Right-click a card cover, attachment preview or enlarged image and choose **Copy image**. |
| Start with upcoming deadlines | Open **By date** and click the star to open this view at startup. |
| Account for days off and vacations | Set your working days and vacations, then choose **Work schedule** for the tasks that follow it. |
| Use your name on new tasks | Set your name in **My profile** to fill in the requester automatically. |

### Installation

Open [Doski in the Obsidian community directory](https://community.obsidian.md/plugins/doski) and select **Add to Obsidian**. In the desktop app, select **Install → Enable**.

You can also find **Doski** under **Settings → Community plugins → Browse**. If installation through the directory is unavailable, follow the manual steps below.

<details>
<summary>Install manually from GitHub</summary>

1. Download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/TroyDiFlex/Doski/releases/latest).
2. Place them together in `<vault>/.obsidian/plugins/doski/`. Adjust the path if you use a custom configuration folder.
3. Reload Obsidian and enable Doski under **Settings → Community plugins**.

</details>

Doski uses English by default and Russian when Obsidian is set to Russian. Your own board and column names stay as written.

### Quick start

1. Run **Doski: Open boards** from the command palette. You can also click the columns icon in the ribbon.
2. Choose **Create boards file** and confirm. If you expected existing tasks, restore your backup before creating a new file.
3. Open **Main** and click **Add task**. Type `Check the proofs #print !1 @tomorrow` and press Enter. The new task has the print tag, high priority and a deadline tomorrow. Press Ctrl+Enter for details or Esc to cancel quick entry.
4. Open the card and add two steps, such as "Check the text" and "Approve the cover". Complete the first step to see progress on the board.

### Storage and privacy

Starting with 3.1.0, compare each file's SHA-256 with the [release notes](https://github.com/TroyDiFlex/Doski/releases) or check its provenance with GitHub CLI using `gh attestation verify main.js --repo TroyDiFlex/Doski`. Repeat for `manifest.json` and `styles.css`. This verifies origin. Use an antivirus scanner for malware checks.

- Boards, tasks, comments, schedules and change history live in `Doski.json` at the vault root. Imported files are copied to `Doski attachments/`. Back up both together. Removing the plugin leaves these files in place. History can retain previous values.
- The plugin uses Node.js file access for local reads, conflict checks and temporary-file replacement. It watches the boards file while enabled, including when the view is closed. Recurring tasks and reminder flags can update in the background. Avoid simultaneous edits on different devices. There is no automatic merge.
- Profile and view preferences are local to the device and vault. Reminders use local time and run while Obsidian is open. If system notifications are allowed, they can show up to four task titles.
- On request, the plugin copies a task description, the path to your boards file or a full-resolution image to the clipboard. When you paste several lines into the steps field, each line becomes a separate step.
- No account, network requests, analytics or paid services. The AI assistant label is an optional task attribution. No data is sent to an AI service. Vault sync and third-party backup tools may copy your files.

### Development

The JavaScript and CSS in this repository are the release sources. There is no build step or package installation. Run `node tests/check.cjs` with Node.js 20+ for storage, date and localization checks using temporary files and a stub Obsidian API. For UI testing, use a separate desktop vault.

[MIT license](LICENSE) · Developed by TroyDiFlex with assistance from OpenAI Codex.
