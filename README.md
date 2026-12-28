# Doski

Plan a project in Obsidian desktop. Move cards between columns, review deadlines across boards and adjust the schedule on a Gantt chart. Each view shows the same tasks.

[Русский](README.ru.md) · [Latest release](https://github.com/TroyDiFlex/Doski/releases/latest) · [Report an issue](https://github.com/TroyDiFlex/Doski/issues)

![Kanban board for a field guide with checklists, owners and deadlines](images/board.png)

## Start a board

1. Enable Doski and run **Doski: Open boards** from the command palette. You can also click the columns icon in the ribbon.
2. Choose **Create boards file** and confirm. If you expected existing tasks, restore your backup before creating a new file.
3. Open **Main** and click **Add task**. Type `Check the proofs #print !1 @tomorrow` and press Enter. The new task has the print tag, high priority and a deadline tomorrow.
4. Open the card to add steps, comments, files, a reminder or a repeat schedule. Choose your name in **My profile** to use it on new tasks.

Use **By date** to see deadlines across boards. **By field** groups cards by priority, requester, assignee or tag. Click the star to open your preferred view at startup. In quick entry, use Ctrl+Enter for details or Esc to cancel.

## Adjust the schedule

Switch to **Gantt** on a board. Drag a bar to move a task or drag its edge to change the date range. Use the work schedule to define recurring work and days off.

![Gantt view of the same field guide tasks for April](images/gantt.png)

Both screenshots use the plugin's view code in a browser demo with fictional tasks and stand-in icons. Obsidian themes and icons may look different.

## Install from GitHub

Use the [latest release](https://github.com/TroyDiFlex/Doski/releases/latest). Place `main.js`, `manifest.json` and `styles.css` together in `<vault>/.obsidian/plugins/doski/` (adjust for a custom configuration folder). Reload Obsidian and enable Doski under **Settings → Community plugins**. Desktop only. Uses English by default and Russian when Obsidian is set to Russian. Your own board and column names stay as written.

## Storage and privacy

- Boards, tasks, comments, schedules and change history live in `Doski.json` at the vault root. Imported files are copied to `Doski attachments/`. Back up both together. Removing the plugin leaves these files in place. History can retain previous values.
- The plugin uses Node.js file access for local reads, conflict checks and temporary-file replacement. It watches the boards file while enabled, including when the view is closed. Recurring tasks and reminder flags can update in the background. Avoid simultaneous edits on different devices. There is no automatic merge.
- Profile and view preferences are local to the device and vault. Reminders use local time and run while Obsidian is open. If system notifications are allowed, they can show up to four task titles.
- No account, network requests, analytics or paid services. The AI assistant label is an optional task attribution. No data is sent to an AI service. Vault sync and third-party backup tools may copy your files.

## Development

The JavaScript and CSS in this repository are the release sources. There is no build step or package installation. Run `node tests/check.cjs` with Node.js 20+ for storage, date and localization checks using temporary files and a stub Obsidian API. For UI testing, use a separate desktop vault.

[MIT license](LICENSE) · Developed by TroyDiFlex with assistance from OpenAI Codex.
