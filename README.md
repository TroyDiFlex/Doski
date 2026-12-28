# Doski

Плагин для настольного Obsidian. Ведите задачи на канбан-доске, проверяйте сроки по всем проектам в списке и меняйте расписание на диаграмме Ганта. Во всех представлениях открываются одни и те же карточки.

[English](#english) · [Свежий релиз](https://github.com/TroyDiFlex/Doski/releases/latest) · [Сообщить об ошибке](https://github.com/TroyDiFlex/Doski/issues)

![Канбан с задачами по подготовке путеводителя](images/board.png)

## Установка и первая задача

1. Из последнего релиза поместите `main.js`, `manifest.json` и `styles.css` в папку `.obsidian/plugins/doski/` внутри хранилища. Если изменили папку конфигурации, используйте её вместо `.obsidian`.
2. Перезапустите Obsidian и включите Doski в разделе сторонних плагинов. При русском интерфейсе Obsidian плагин работает на русском, при остальных языках на английском. Имена досок и колонок сохраняются при смене языка.
3. В палитре команд выберите **Doski: Открыть доски** или нажмите значок колонок на боковой ленте. Нажмите **Создать файл досок** и подтвердите. Если ожидали увидеть прежние задачи, сначала восстановите резервную копию.
4. На доске **Основная** нажмите **Добавить задачу**. Введите `Проверить макет #печать !1 @завтра` и нажмите Enter. Появится карточка с тегом «печать», высоким приоритетом и сроком на завтра. Ctrl+Enter открывает подробности, Esc отменяет ввод.

В карточку можно добавить этапы, файлы, комментарии, повтор и напоминание. В разделе **Мой профиль** задайте имя постановщика для новых задач. Звёздочка закрепляет стартовую страницу.

## Как проверить сроки

В разделе **По срокам** собраны задачи со всех досок. В разделе **По параметрам** можно сгруппировать их по приоритету, постановщику, исполнителю или тегу. В режиме **Гант** перетащите полосу целиком для переноса задачи или потяните за край, чтобы изменить одну из дат.

![Диаграмма Ганта на тех же задачах](images/gantt.png)

Оба снимка сделаны в браузерном демо с кодом интерфейса плагина, вымышленными задачами и заменой значков. Тема и значки в Obsidian могут отличаться.

## Данные и конфиденциальность

- В корне хранилища находятся файл `Doski.json` с задачами, комментариями, расписанием и историей и папка `Doski attachments/` с копиями вложений. Сохраняйте их вместе. При удалении плагина они остаются. В истории могут храниться прежние значения.
- Плагин обращается к файлам через Node.js, проверяет изменения перед записью и заменяет файл через временную копию. Пока плагин включён, он следит за файлом даже при закрытой вкладке, обновляет повторы и отметки об уведомлениях. Не редактируйте доску одновременно на разных устройствах. Автоматического объединения правок нет.
- Имя профиля и настройки вида хранятся локально на устройстве для каждого хранилища. Напоминания работают по местному времени при открытом Obsidian. Системные уведомления могут показывать названия четырёх задач.
- Плагин не обращается к сети, не собирает статистику, не требует оплаты и регистрации. «ИИ-агент» обозначает автора задачи. Отправки данных в ИИ нет. Сервисы синхронизации и резервного копирования могут копировать файлы хранилища.

Лицензия [MIT](LICENSE). Плагин разработан TroyDiFlex с помощью OpenAI Codex. Сборка и установка зависимостей не нужны. Для проверки в Node.js 20+ выполните `node tests/check.cjs` из корня репозитория.

---

## English

Plan a project in Obsidian desktop. Move cards between columns, review deadlines across boards and adjust the schedule on a Gantt chart. Each view shows the same tasks.

[Русский](#doski) · [Latest release](https://github.com/TroyDiFlex/Doski/releases/latest) · [Report an issue](https://github.com/TroyDiFlex/Doski/issues)

![Kanban board for a field guide with checklists, owners and deadlines](images/board.png)

### Start a board

1. Enable Doski and run **Doski: Open boards** from the command palette. You can also click the columns icon in the ribbon.
2. Choose **Create boards file** and confirm. If you expected existing tasks, restore your backup before creating a new file.
3. Open **Main** and click **Add task**. Type `Check the proofs #print !1 @tomorrow` and press Enter. The new task has the print tag, high priority and a deadline tomorrow.
4. Open the card to add steps, comments, files, a reminder or a repeat schedule. Choose your name in **My profile** to use it on new tasks.

Use **By date** to see deadlines across boards. **By field** groups cards by priority, requester, assignee or tag. Click the star to open your preferred view at startup. In quick entry, use Ctrl+Enter for details or Esc to cancel.

### Adjust the schedule

Switch to **Gantt** on a board. Drag a bar to move a task or drag its edge to change the date range. Use the work schedule to define recurring work and days off.

![Gantt view of the same field guide tasks for April](images/gantt.png)

Both screenshots use the plugin's view code in a browser demo with fictional tasks and stand-in icons. Obsidian themes and icons may look different.

### Install from GitHub

Use the [latest release](https://github.com/TroyDiFlex/Doski/releases/latest). Place `main.js`, `manifest.json` and `styles.css` together in `<vault>/.obsidian/plugins/doski/` (adjust for a custom configuration folder). Reload Obsidian and enable Doski under **Settings → Community plugins**. Desktop only. Uses English by default and Russian when Obsidian is set to Russian. Your own board and column names stay as written.

### Storage and privacy

- Boards, tasks, comments, schedules and change history live in `Doski.json` at the vault root. Imported files are copied to `Doski attachments/`. Back up both together. Removing the plugin leaves these files in place. History can retain previous values.
- The plugin uses Node.js file access for local reads, conflict checks and temporary-file replacement. It watches the boards file while enabled, including when the view is closed. Recurring tasks and reminder flags can update in the background. Avoid simultaneous edits on different devices. There is no automatic merge.
- Profile and view preferences are local to the device and vault. Reminders use local time and run while Obsidian is open. If system notifications are allowed, they can show up to four task titles.
- No account, network requests, analytics or paid services. The AI assistant label is an optional task attribution. No data is sent to an AI service. Vault sync and third-party backup tools may copy your files.

### Development

The JavaScript and CSS in this repository are the release sources. There is no build step or package installation. Run `node tests/check.cjs` with Node.js 20+ for storage, date and localization checks using temporary files and a stub Obsidian API. For UI testing, use a separate desktop vault.

[MIT license](LICENSE) · Developed by TroyDiFlex with assistance from OpenAI Codex.
