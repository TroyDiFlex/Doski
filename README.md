# Doski

**Doski - минималистичный плагин для канбан-досок в настольном Obsidian.**

Главная идея Doski - сделать работу с задачами простой и интуитивной, сохранив возможность настроить доску под себя.

Для личного списка дел достаточно ввести название задачи и нажать Enter. Если вы ведёте несколько проектов, можно настроить этапы работы для каждой доски, назначить исполнителей и собрать ближайшие сроки на одном экране.

[English](#english) · [Установка](#установка) · [Быстрый старт](#быстрый-старт) · [Сообщить об ошибке](https://github.com/TroyDiFlex/Doski/issues)

## Как выглядит Doski

**Канбан** показывает, на каком этапе каждая задача и кто за неё отвечает.

![Канбан с задачами по подготовке путеводителя](images/board.png)

**Диаграмма Ганта** показывает те же задачи на календаре. Перетащите полосу целиком, чтобы перенести задачу, или потяните за край, чтобы изменить только одну дату.

![Диаграмма Ганта на тех же задачах](images/gantt.png)

*Снимки сделаны в браузерном демо с вымышленными задачами. Значки и оформление в Obsidian могут отличаться.*

## Возможности

- **Канбан, список и Гант.** Переключайтесь между представлениями одной доски. Изменения в карточке видны во всех трёх.
- **Обзор проектов.** Откройте **По срокам**, чтобы увидеть ближайшие задачи со всех досок. В разделе **По параметрам** сгруппируйте их по приоритету, постановщику, исполнителю или тегу.
- **Карточки.** Разбивайте задачу на шаги, отмечайте выполненные пункты, добавляйте комментарии и файлы.
- **Повторы и напоминания.** Выберите дни недели для регулярных задач и укажите, когда о них напомнить.
- **История.** Просматривайте изменения и отменяйте ошибочные правки.

## Как настроить Doski под себя

| Что хочется изменить | Как это сделать |
| --- | --- |
| Видеть свой порядок работы | Добавьте колонки, назовите их по этапам проекта и выберите цвета. |
| Поместить на экран больше задач | Включите **Компактные карточки** в параметрах доски. |
| Начинать день с ближайших сроков | Откройте **По срокам** и нажмите звёздочку, чтобы закрепить этот вид при запуске. |
| Учитывать выходные и отпуск | Задайте рабочие дни и отпуск. Для нужных задач выберите повтор **По рабочему графику**. |
| Автоматически указывать своё имя в новых карточках | Заполните **Мой профиль**. Имя появится в поле **Постановщик**. |

## Установка

1. Скачайте из [последнего релиза](https://github.com/TroyDiFlex/Doski/releases/latest) три файла и поместите `main.js`, `manifest.json` и `styles.css` в папку `.obsidian/plugins/doski/` внутри хранилища. Если изменили папку конфигурации, используйте её вместо `.obsidian`.
2. Перезапустите Obsidian и включите Doski в разделе сторонних плагинов. Если язык Obsidian русский, Doski откроется на русском. В остальных случаях интерфейс будет на английском. Имена досок и колонок сохраняются при смене языка.

## Быстрый старт

1. В палитре команд выберите **Doski: Открыть доски** или нажмите значок колонок на боковой ленте. Нажмите **Создать файл досок** и подтвердите. Если ожидали увидеть прежние задачи, сначала восстановите резервную копию.
2. На доске **Основная** нажмите **Добавить задачу**. Введите `Проверить макет #печать !1 @завтра` и нажмите Enter. Появится карточка с тегом "печать", высоким приоритетом и сроком на завтра. Ctrl+Enter открывает подробности, Esc отменяет ввод.
3. Откройте карточку и добавьте два шага, например "Проверить текст" и "Согласовать обложку". Отметьте первый шаг, чтобы увидеть прогресс на доске.

## Данные и конфиденциальность

- В корне хранилища находятся файл `Doski.json` с задачами, комментариями, расписанием и историей и папка `Doski attachments/` с копиями вложений. Сохраняйте их вместе. При удалении плагина они остаются. В истории могут храниться прежние значения.
- Плагин обращается к файлам через Node.js, проверяет изменения перед записью и заменяет файл через временную копию. Пока плагин включён, он следит за файлом даже при закрытой вкладке, обновляет повторы и отметки об уведомлениях. Не редактируйте доску одновременно на разных устройствах. Автоматического объединения правок нет.
- Имя профиля и настройки вида хранятся локально на устройстве для каждого хранилища. Напоминания работают по местному времени при открытом Obsidian. Системные уведомления могут показывать названия четырёх задач.
- Плагин не обращается к сети, не собирает статистику, не требует оплаты и регистрации. "ИИ-агент" обозначает автора задачи. Отправки данных в ИИ нет. Сервисы синхронизации и резервного копирования могут копировать файлы хранилища.

Лицензия [MIT](LICENSE). Плагин разработан TroyDiFlex с помощью OpenAI Codex. Сборка и установка зависимостей не нужны. Для проверки в Node.js 20+ выполните `node tests/check.cjs` из корня репозитория.

---

## English

**Doski is a minimalist Kanban plugin for Obsidian desktop.**

Doski keeps everyday task planning simple and intuitive while giving you room to tailor each board to the way you work.

For a personal to-do list, type a task name and press Enter. When managing several projects, give each board its own workflow, assign tasks and review upcoming deadlines in one place.

[Русский](#doski) · [Installation](#installation) · [Quick start](#quick-start) · [Report an issue](https://github.com/TroyDiFlex/Doski/issues)

### A look at Doski

**Kanban** shows where each task stands and who is responsible for it.

![Kanban board for a field guide with checklists, owners and deadlines](images/board.png)

**Gantt** places the same tasks on a timeline. Drag a bar to move a task or drag one edge to adjust its start or due date.

![Gantt view of the same field guide tasks for April](images/gantt.png)

Both screenshots use the plugin's view code in a browser demo with fictional tasks and stand-in icons. Obsidian themes and icons may look different.

### Features

- **Kanban, list and Gantt views.** Edit a card once and see the change in all three views.
- **Cross-board planning.** Choose **By date** to see upcoming deadlines across projects. Use **By field** to group tasks by priority, requester, assignee or tag.
- **Task cards.** Break work into steps, track progress, add comments and attach files.
- **Recurring tasks and reminders.** Pick weekdays for recurring work and set a reminder time.
- **History.** Review changes and undo mistakes.

### Customize your workspace

| Goal | How to set it up |
| --- | --- |
| Match your workflow | Add columns, name them after your project stages and choose their colors. |
| Fit more tasks on screen | Enable **Compact cards** in board settings. |
| Start with upcoming deadlines | Open **By date** and click the star to open this view at startup. |
| Account for days off and vacations | Set your working days and vacations, then choose **Work schedule** for the tasks that follow it. |
| Use your name on new tasks | Set your name in **My profile** to fill in the requester automatically. |

### Installation

Use the [latest release](https://github.com/TroyDiFlex/Doski/releases/latest). Place `main.js`, `manifest.json` and `styles.css` together in `<vault>/.obsidian/plugins/doski/` (adjust for a custom configuration folder). Reload Obsidian and enable Doski under **Settings → Community plugins**. Desktop only. Uses English by default and Russian when Obsidian is set to Russian. Your own board and column names stay as written.

### Quick start

1. Run **Doski: Open boards** from the command palette. You can also click the columns icon in the ribbon.
2. Choose **Create boards file** and confirm. If you expected existing tasks, restore your backup before creating a new file.
3. Open **Main** and click **Add task**. Type `Check the proofs #print !1 @tomorrow` and press Enter. The new task has the print tag, high priority and a deadline tomorrow. Press Ctrl+Enter for details or Esc to cancel quick entry.
4. Open the card and add two steps, such as "Check the text" and "Approve the cover". Complete the first step to see progress on the board.

### Storage and privacy

- Boards, tasks, comments, schedules and change history live in `Doski.json` at the vault root. Imported files are copied to `Doski attachments/`. Back up both together. Removing the plugin leaves these files in place. History can retain previous values.
- The plugin uses Node.js file access for local reads, conflict checks and temporary-file replacement. It watches the boards file while enabled, including when the view is closed. Recurring tasks and reminder flags can update in the background. Avoid simultaneous edits on different devices. There is no automatic merge.
- Profile and view preferences are local to the device and vault. Reminders use local time and run while Obsidian is open. If system notifications are allowed, they can show up to four task titles.
- No account, network requests, analytics or paid services. The AI assistant label is an optional task attribution. No data is sent to an AI service. Vault sync and third-party backup tools may copy your files.

### Development

The JavaScript and CSS in this repository are the release sources. There is no build step or package installation. Run `node tests/check.cjs` with Node.js 20+ for storage, date and localization checks using temporary files and a stub Obsidian API. For UI testing, use a separate desktop vault.

[MIT license](LICENSE) · Developed by TroyDiFlex with assistance from OpenAI Codex.
