# dsh-weekly-goal

A workspace journal for DeepSeek Harness. Record daily work and learning, turn
the journal into weekly and monthly reports, and review the month's goals
against the evidence you've saved.

## 在 DSH Go 安装

在 Android 的 DSH Go 切到本机引擎，打开「设置 → 插件 → 已安装 → 从本地导入」，
选择 `dsh-weekly-goal-0.8.7.tgz`。已有插件可在同一个引擎工作区升级。

在聊天输入框旁点 **＋ → 周报**，选择每日日志、AI 对话、周报或月报与目标，
进入对应页面。日、周、月都直接选择日期。切换工作区和历史记录在「管理」。
历史详情可以恢复或删除选中的备份，也可以选择「删除记录及全部备份」，
核对文件名和备份数量后确认。升级已加载的版本时，在引擎页重新加载插件。

使用支持原生表单的 DSH Go 版本。Android 的相册选图需要 App 和桥接都支持
`files`。日志、整理记录、附件、对话、报告和备份写入当前引擎工作区的
`周报/`。手机本机引擎使用手机上的工作区，可将现有 `周报/` 目录复制到
该工作区来沿用记录。

「每日日志」默认只展开实际记录，输入后会自动保存，也可以点「保存」。
展开「整理记录」可编辑、用 AI 再整理或并入实际记录。预览、追加一页和插图在「图片与更多操作」里。
需要确认合并或处理保存冲突时，页面会直接显示待核对的内容。

AI 对话和复盘在发送后立即显示你的消息，随后逐步显示模型返回的文字。回复完成后才写入对话历史。
手机原生对话框最多显示 8 行，上下滑动可阅读。最新一轮在上方，生成时跟随最新片段。
点「完整消息与来源」可看超长回复的全文或联网来源。点「查看更早的消息」可继续往前翻。
在对话页展开「当天实际记录」或「当天整理记录」，可以边聊边核对。
在「周报 → 周报模板」选择一份模板，点击「编辑模板」，改完点「保存并预览」。
编辑内置模板会保存为自定义副本。较长的正文分页编辑。

## 对话整理稿

点「整理这次对话」后，在输入框和发送按钮下方查看独立的「本次对话整理稿」卡片。
点「编辑」（DSH Go 上为「编辑整理稿」）可以修改 Markdown 正文。手机上可分页编辑长稿。
「保存修改」会更新整理稿并返回预览，「取消修改」会恢复编辑前的内容。两者都不会改动聊天原文。
核对日期和内容后，选择「加入整理记录」或「关闭整理稿」。只在确认加入时写入当天的整理记录，
实际日志保持原样。要核对已加入的内容，可以手动展开「当天整理记录」。

## 周报评价与月报的写作设置

桌面、Web 和 DSH Go 都在「模型设置」里选择模板和编写提示词。

- 打开「周报 → 模型设置 → 周报评价模板与提示词」调整评价方式。周报正文沿用单独的「周报模板」。
- 打开「月报与目标 → 月报 → 模型设置 → 月报模板与提示词」调整月报写法。DSH Go 在「月报与目标」页直接点「模型设置」。

选择模板后会显示完整的写作要求。

- 周报评价默认用「精简点评」，也可以选「只看问题」「数据核查」「完整评阅」。
- 月报默认用「成果速览」，也可以选「按项目汇总」「数据汇总」「完整月报」。
- 可以给任意预设补充提示词（最多 600 字）。例如「只说影响交付的问题，每项给一个解决办法，总共不超过 100 字」。
- 选「自定义」可以完全自己指定写法，仍然只依据记录中的事实和数据。字数、条数由模型按提示词控制。

点「保存设置」后再生成，已有报告保持原样。点「恢复默认」后需要保存设置才生效。
两套设置随工作区分别保存，连接同一工作区的设备共用设置。周报正文和月度目标复盘不受影响。

## 展开和收起报告

周报、周报评价、月报和目标达成情况默认收起。生成成功后只展开刚生成的那份。
点击标题可以展开或收起，阅读到文末也可以点「收起正文」。切换周、月或重新进入时，报告恢复收起状态。

桌面和 Web 可以同时展开周报和评价进行对照。收起时仍能复制 Markdown 或重新生成。
DSH Go 手机原生页一次展开一份，长文支持翻页，点「单独查看」可以进入详情并查看历史版本。
收起只改变显示，不改动文件。

## 记录流程

- 桌面和 Web 把「实际记录」与「整理记录」并排显示，窄屏会自动上下排列。两栏分别保存。
- 在「AI 对话」里选择记入日期，再点「整理这次对话」。只整理该日期在当前会话中的对话。长对话会分段提炼再汇总，预览会显示轮次和分段数。确认「加入整理记录」后才写入当天的整理稿。
- 在每日日志里，可以直接并入，也可以先用 AI 再整理。原文与整理稿有重叠或修改时会提示核对。桌面和 Web 可以直接编辑要追加的部分，手机可保留原记录，改好整理稿再操作。重复点击同一份整理稿不会再次追加完整内容。
- 「模型与参考记录」可以分别控制是否参考当天记录、是否使用工作区近期记录。查任务和联网搜索分开处理。公开网页搜索由 DSH 提供，默认关闭。
- 打开模板预览时会带入所选周的起止日期，保存时保留原模板的占位符。同一内置模板可以生成多个独立副本。

## What you get

- A **周报** icon in the sidebar opens **工作日志**. The tabs open the daily
  journal, AI chat, weekly report, and monthly report and goals in that order.
- The daily view autosaves **实际记录** (daily journal) and **整理记录** (staged
  notes) separately for the selected day. Both accept free-form Markdown.
  Paste or drop images into the daily journal. Weekly and monthly reports read
  the daily journal. Click **并入实际记录** to include staged notes there.
  **用 AI 再整理** previews a consolidated draft. **采用整理结果** updates the
  staged notes, which you can then merge into the journal.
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
  current version first. Choose **删除记录及全部备份** to delete the selected file
  and its managed backups together. A cleared journal entry appears while it
  has a saved backup.
- **AI 对话** has its own tab with a conversation picker and a **新对话** button.
  Conversations are saved by workspace. **整理这次对话** creates a separate
  draft using messages from the selected date. **加入整理记录** appends that
  draft to the day's staged notes. Open the record panels above the conversation
  to see the selected day's journal. On the web, press Enter to send and
  Shift + Enter to insert a line break.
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
  the conversation. You can reopen earlier reviews.
- **联网搜索** is off by default. With DSH web search configured, turning it on
  lets AI chat or a review look up public pages using the current message.
  Workspace journals and prior messages stay out of the search query.

## Files it writes

```
<workspace>/周报/2026-11-20.md           original daily notes
<workspace>/周报/2026-11-20 AI 整理.md    staged notes for the day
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
<workspace>/周报/模板/周报评价.json        weekly review template and prompt
<workspace>/周报/模板/月报.json            monthly summary template and prompt
```

An AI request sends relevant excerpts and selected images to the configured DSH
model. Chat uses the latest eight exchanges in the selected conversation and can
include the selected day's original and staged notes. Summarizing a conversation
uses all exchanges recorded on that date, in multiple model calls if necessary. The optional context includes up to 14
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

Open **模型与模板** in the weekly view. Select a template and click **编辑所选模板**.
The Markdown editor appears on the left and the rendered preview updates on the
right. In a narrow window the preview sits below the editor. An edit to a
built-in template starts a custom copy. Every custom template is a Markdown
file under `<workspace>/周报/模板/<名字>.md`, so you can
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

