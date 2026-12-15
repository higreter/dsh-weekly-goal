# dsh-weekly-goal

A workspace journal for DeepSeek Harness. Record daily work and learning, turn
the journal into weekly and monthly reports, and review the month's goals
against the evidence you've saved.

## 在 DSH Go 安装

在 DSH Go 的「设置 → 插件 → 插件市场」搜索 **工作日志与周报**
（包名 dsh-weekly-goal），安装或更新到本机引擎。

在 Android 的 DSH Go 切到本机引擎，打开「设置 → 插件 → 已安装 → 从本地导入」，
选择 `dsh-weekly-goal-0.7.2.tgz`。

在聊天输入框旁点 **＋ → 周报**，选择每日日志、AI 对话、周报或月报与目标，
进入对应页面。切换工作区和历史版本在「管理」。打开某个备份后，可选择恢复
或删除，并核对版本时间。升级已加载的版本时，在引擎页重启一次。

使用支持原生表单的 DSH Go 版本。Android 的相册选图需要 App 和桥接都支持
`files`。日志、整理记录、附件、对话、报告和备份写入当前引擎工作区的
`周报/`。手机本机引擎使用手机上的工作区，可将现有 `周报/` 目录复制到
该工作区来沿用记录。

原生界面提供日志编辑和自动保存、选图和 AI 读图、独立的查任务与复盘、
对话管理、周报和月报、模板、月度目标、原文与历史版本恢复。较长的正文分页
编辑。完整大图和附件下载可在同一插件的 DSH Web 界面使用。

## What you get

- A **周报** icon in the sidebar opens **工作日志**. The tabs open the daily
  journal, AI chat, weekly report, and monthly report and goals in that order.
- The daily view autosaves your original notes and your AI-assisted notes for
  the selected day. Paste or drop images into the original notes. Both editors
  accept free-form Markdown.
- A **生成周报** button in the weekly view, and an agent tool
  `weekly_report_summarize` for when you would rather just say "总结本周" in the
  conversation. Both run the same code and write the same file.
- Summaries land in `<workspace>/周报/<year>-W<week> 总结.md`.
- **AI 评价周报** compares the report with that week's journal. **生成月报**
  combines weekly reports, their current evaluations, and daily notes.
- **月度目标** saves goals and acceptance criteria by month. **复盘本月目标**
  compares them with the day's notes, weekly reports and monthly report.
- Report citations open the source journal, report, or data file inside the
  panel. New monthly reports and goal reviews include a **资料来源** list.
  The source preview opens the current file and links to its version history.
- Open **历史记录** beside the workspace picker to search journal entries,
  reports, evaluations, and backups. Filter by month or type, select a version
  to preview, then choose **恢复此版本** or **删除此备份**. Restoring backs up the
  current version first. A cleared journal entry appears while it has a saved backup.
- **AI 对话** has its own tab with a conversation picker and a **新对话** button.
  Conversations are saved by workspace. **存入整理记录** saves one reply and
  **存整段对话** saves the transcript to the selected day's notes.
  Press Enter to send and Shift + Enter to insert a line break.
  **管理对话** lets you rename a conversation or ask the selected model to
  suggest a title from its messages. Edit the suggestion before saving it.
  **删除对话** moves the conversation files to the workspace's local trash
  after confirmation.
  **用 AI 读图** opens a chat with that day's images selected. Select a model
  marked **支持图片** to send images to it. Weekly templates are used to
  generate weekly reports.
- In **AI 对话 → 查任务**, start typing to find task mentions across
  the workspace's saved journals, AI notes, reports and monthly goals. You can
  also choose a period with an empty keyword to look at that period's records.
  Open a source from its search result, or save excerpts to the date shown
  on the save button. The search runs locally.
- In **AI 对话 → 复盘**, start a conversation by describing what happened or
  asking what might have gone wrong. The AI helps examine the causes, discuss
  the evidence and find a practical next step. **参考记录（可选）** adds records
  from a period such as this week, this month or this year. The default uses
  the conversation. Reopen an earlier review or save its replies to the day's
  AI notes.

## Files it writes

```
<workspace>/周报/2026-11-20.md           original daily notes
<workspace>/周报/2026-11-20 AI 整理.md    AI notes saved for the day
<workspace>/周报/2026-W47 总结.md        one file per week, generated
<workspace>/周报/2026-W47 评价.md        weekly review
<workspace>/周报/2026-11 月报.md          monthly report
<workspace>/周报/2026-11 目标.json        goals and acceptance criteria
<workspace>/周报/2026-11 目标复盘.md      goal review
<workspace>/周报/附件/<日期>/             original images and data files
<workspace>/周报/对话/                    saved AI exchanges
<workspace>/周报/对话/.trash/<id>/        recycled conversations
<workspace>/周报/.backup/                previous versions of journal and reports
<workspace>/周报/模板/<名字>.md          your own summary structures, optional
```

An AI request sends relevant excerpts and selected images to the configured DSH
model. Chat uses the current day's original and AI notes and the latest eight
exchanges in the selected conversation. The optional context includes up to 14
days of notes, three weekly reports, the previous month's report, and the
selected month's goals. Dedicated review conversations use the period's
records when you select **参考记录（可选）**. A broad period uses a selection of
records across that period and reports the evidence coverage.

Supported images are PNG, JPEG, WebP and GIF (8 MB each). Each chat request can
include up to four selected images, subject to the host's model limits.
Existing linked data files are still available as sources. AI may read excerpts
of long notes or attachments.

## Using it

1. Click the calendar icon in the sidebar.
2. Choose the workspace whose `周报/` folder you want to write into. The choice is
   remembered per browser; when two workspaces share a folder name, the dropdown
   adds the parent folder to tell them apart.
3. Pick a day, type what you learned. It saves as you type and on blur. Leaving a
   day blank writes no file, and clearing a day removes its file.
4. In **周报**, press **生成周报**. The model reads every non-empty
   day of the shown week and writes the summary card, which is also saved to disk.
   Open **模型与模板** to choose a model, choose or edit a template, or use
   **预览模板** to read the full selected Markdown structure.

Or, without opening the panel at all, just tell the agent:

> 总结本周

The `weekly_report_summarize` tool takes an optional `date` (any day inside the
week, default: today) and an optional `root` (absolute workspace path, default:
the session workspace).

## Optional output settings

The weekly view has two optional pickers under **模型与模板**:

- **模型** — leave it on the first entry to use whatever model DSH currently
  selects for a new session; pick a specific model to override that for one
  summary. The picker groups models by provider, exactly as the Composer's own
  model menu does, and is built from the same two lookups the harness serves to
  that menu (`llm.listProviders` + `llm.listModels`) — every provider the harness
  has an adapter for is listed, including pooled lanes such as `xdpool` and
  `xdpool-global`. Adapters that cannot enumerate their models
  contribute no entries, so they are absent rather than breaking the panel; when
  the whole catalog cannot be read the hint says so instead of silently offering
  only the default.
  Free lanes (`xdpool-free`, model ids prefixed `free:`) are **hidden by
  default**: they carry a per-conversation budget that is routinely spent, and a
  spent lane answers `429 free_soft_rate` at request time, so listing it would
  offer a control that cannot work. When the catalog carries such a lane a
  `显示免费模型（N）` checkbox appears next to the pickers; ticking it reveals them
  for the session, and unticking drops a free model that was selected. The
  preference is remembered per browser.
- **模板** — leave it on **不使用模板** to keep the built-in four-section
  structure (本周概要 / 按主题归类 / 产出与进展 / 下周计划建议). Or pick one of the
  three built-in templates — `kpt` (Keep / Problem / Try), `star`
  (情境 / 任务 / 行动 / 结果), `brief` (干了什么 / 学到什么 / 下一步) — or pick one
  of your own templates.

### Your own templates

Open **模型与模板** next to the report. That opens a small manager where
you can create, edit and delete templates without leaving the panel. Every
template is a Markdown file under `<workspace>/周报/模板/<名字>.md`, so you can
also write one by hand with any editor and it will show up in the picker as
`custom:<名字>`; a template is picked by name, and a blank file is not offered
because it would produce nothing.

The body is the structure you want the summary to follow, for example:

```markdown
# <起止日期> 周报

## 这周做了什么
## 卡在哪里
## 下周一第一件事
```

The folder is capped at 50 templates of at most 20,000 characters each.
Templates belong to a workspace,
because they live inside that workspace's `周报/` folder, so switching workspaces
switches the list; a template that disappears from the list also drops out of the
remembered choice.

Both choices are remembered per browser, and the summary card records which model
and template produced it. The agent tool accepts the same overrides as optional
`provider` / `model` / `template` arguments, where `template` is `kpt`, `star`,
`brief`, or `custom:<名字>`.

## How it is wired

- `index.js` registers the panel routes under `/plugins/dsh-weekly-goal/`
  and the weekly summary agent tool. The model is reached through the harness
  `llm` service, using either the default model selection or the route the caller
  pinned, so no API key is stored here. `storage.js` handles local files,
  writes and backups, attachments, and date ranges.
- `client.js` is the browser half. It registers two slots that work as a pair:
  `sidebar.panellist` (id `weekly-report`) draws the icon and `main`
  (key `weekly-report`) draws the panel. All data flows through the routes above
  with plain same-origin `fetch`.
- `cordis.patch.yml` inserts the loader row; `locale/*.json` carries the display
  title and description; `icon.svg` is the sidebar artwork.

## Requirements

DeepSeek Harness with the web surface (the panel needs `webServer`) and the tool
registry (the summarize tool needs `tools`). Either surface alone still works:
without `webServer` the tool is still available, and without `tools` the panel is
still available.
## Appearance

The panel derives its surfaces, borders and selection highlights from DSH
theme tokens with `color-mix` so the page, cards and editor are distinct in
both light and dark mode.

