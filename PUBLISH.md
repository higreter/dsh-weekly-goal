# 上架 dsh-weekly-goal 到 DSH 插件市场

> 结论先说：**DSH 的「插件市场」不是上传包的地方**，它是读取公共精选目录
> [awesome-dsh-plugin/awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin)
> 的浏览器。所谓「上架」= 把插件放到一个公开 GitHub 仓库（并可选发到 npm），
> 再给那个目录仓库提一个 PR，**只加一个 YAML 文件**。合并后，本机以及所有人
> 的 dshmarket 详情页、列表页会自动出现这个插件。

本目录 `dsh-weekly-goal/` 已经是按发布名整理好的独立副本（与本机正在运行的
`dsh-weekly-report/` link 安装互不影响），可以直接作为新仓库的内容推上去。

---

## 0. 已经替你准备好的东西

| 文件 | 用途 |
| --- | --- |
| `package.json` | 包名 `dsh-weekly-goal`，版本 `0.6.4`；已声明 `dsh.bundle`（安装必需）、`dsh.client`；补齐了 `author` / `license` / `homepage` / `repository` / `keywords`（含 `dsh-plugin`）/ `publishConfig`，并把 `LICENSE` 加入 `files` |
| `LICENSE` | MIT，署名 `Dashboard` |
| `client.js` / `index.js` / `cordis.patch.yml` / `README.md` | 包名、路由前缀 `/plugins/dsh-weekly-goal`、slot id `weekly-goal`、localStorage 命名空间全部一致改名 |
| `assets/icon-180.png` | 180×180 **位图**图标（目录的 `icon:` 不收 SVG） |
| `marketplace/higreter__dsh-weekly-goal.yml` | 目录条目草稿，见第 4 步 |
| `locale/*.json` | 中英文标题/描述（无包名引用，照搬） |

> 目录 CI 的硬性要求里，`dsh.bundle` manifest、真实可用代码、描述属实这几条
> 都满足了。`icon:` 指向 GitHub 图床的位图也准备好了；**`screenshots.json`
> 故意没写**——没有真实截图就别声明，否则会变成 404，让 CI/维护者抓到断链。

---

## 1. 在 GitHub 建仓库（你本人操作）

1. 打开 <https://github.com/new>，仓库名填 **`dsh-weekly-goal`**，owner 选
   **`higreter`**，设为 **Public**。
2. **不要**勾选初始化 README / .gitignore / License —— 本目录里已经有同名文件，
   勾了会导致第一次 push 冲突。
3. 建好后进仓库页，点右侧 ⚙️ 旁的 **Topics / Add topics**，加上
   **`dsh-plugin`**（目录对活跃度/归类有要求，这个 topic 是收录条件之一）。

仓库地址将是 `https://github.com/higreter/dsh-weekly-goal`。
`package.json` 里的 `repository.url` 与 `marketplace/...yml` 里的 `url` 都按这个写好了。

---

## 2. 把本目录推成仓库根（你本人操作）

`dsh-weekly-goal/` 要成为**仓库根目录内容**，而不是仓库里的一个子文件夹。
用你给的身份（`Dashboard <yh15662632894@gmail.com>`）初始化并提交：

```powershell
cd D:\催化剂\agents-from-scrtach\dsh-weekly-goal

git init
git config user.name  "Dashboard"
git config user.email "yh15662632894@gmail.com"

git add .
git commit -m "Initial release of dsh-weekly-goal"

git branch -M main
git remote add origin https://github.com/higreter/dsh-weekly-goal.git
git push -u origin main
```

> 认证：HTTPS 推送用 GitHub Personal Access Token 当密码（或 `gh auth login`）。
> 如果你更习惯 SSH，把 remote 换成
> `git@github.com:higreter/dsh-weekly-goal.git` 即可。
>
> 推送后确认三个链接能在未登录状态下打开（目录 CI 会抓）：
> - `https://github.com/higreter/dsh-weekly-goal`
> - `https://raw.githubusercontent.com/higreter/dsh-weekly-goal/main/package.json`
> - `https://raw.githubusercontent.com/higreter/dsh-weekly-goal/main/assets/icon-180.png`

> ⚠️ **仓库必须创建满 1 天**才能过目录的 CI（防止 PR 前几分钟临时建的空壳
> 仓库）。今天建好、把功能整理妥当，明天再提 PR 最稳。

---

## 3. 发到 npm（推荐，你本人操作）

发 npm 不是收录的硬条件，但 marketplace 的安装命令默认从 registry 取包，
且目录会核对「已发布包的 `repository` 指回收录的仓库」，所以建议发。

```powershell
cd D:\催化剂\agents-from-scrtach\dsh-weekly-goal

npm login                       # 用 higreter 的 npm 账号
npm publish --access public
```

`dsh-weekly-goal` 这个名字已经占用并发布过（`0.4.0` 已于 2026-12-09 上线，
`0.6.4` 是后续版本，不走新包的 staged 审核）。

> ⚠️ **新包名在 `npm publish` 成功的那一刻还不一定装得上**：npm 有时先留一个
> `0.0.0-stage` 占位，或 tarball 几分钟内返回 `Not found`。提交前务必按产物核对，
> 而不是看终端打印的 `+ dsh-weekly-goal@0.6.4`：
>
> ```powershell
> npm view dsh-weekly-goal dist-tags.latest version   # 都应是 0.6.4
> npm view dsh-weekly-goal dist.tarball               # 复制这个 URL 下载验证能解开
> npm pack dsh-weekly-goal@0.6.4 --dry-run            # 能列出 index.js/client.js 等
> ```
>
> 国内默认走 `registry.npmmirror.com` 镜像，可能滞后几小时都把占位版当 latest。
> 拿一个干净 profile 真装一遍再提交：`dsh plugin --profile <名字> add dsh-weekly-goal`。
> 镜像落后时可 `curl -X PUT https://registry.npmmirror.com/dsh-weekly-goal/sync` 催同步。

---

## 4. 给精选目录提 PR（你本人操作）

1. Fork <https://github.com/awesome-dsh-plugin/awesome-dsh-plugin>（或直接 clone 后开分支）。
2. 在 **`data/plugins/`** 下新增**一个文件**，文件名必须是
   **`higreter__dsh-weekly-goal.yml`**（`owner__repo`，与 `url` 推出的 slug 一致；
   CI 会逐字核对）。
3. 内容直接用本目录的
   [`marketplace/higreter__dsh-weekly-goal.yml`](./marketplace/higreter__dsh-weekly-goal.yml)，
   整体复制过去即可：

   ```yaml
   url: https://github.com/higreter/dsh-weekly-goal
   name: higreter/dsh-weekly-goal
   category: workflow
   description:
     en: A workspace journal for DeepSeek Harness that records daily work and learning notes, then uses your configured model to generate weekly and monthly reports and AI-assisted goal reviews, with optional templates, version history and an AI chat tab.
     zh: 为 DeepSeek Harness 提供工作日志，记录每天的工作与学习内容，再用已配置的模型生成周报、月报和 AI 目标复盘，支持可选模板、版本历史与 AI 对话。
   icon: https://raw.githubusercontent.com/higreter/dsh-weekly-goal/main/assets/icon-180.png
   ```

   要点：
   - `description.en` **必填、单行、以句号结尾**；含 `: ` 时必须加引号（本例没有）。
   - `category: workflow` 取自目录允许值；分类贴不贴切由维护者看，不会因此打回。
   - **文件里不要写注释**（YAML 里的注释会被当成条目数据）。
   - **不要手工编辑两个 README**，它们是脚本从 `data/plugins/*.yml` 生成的。

4. 本地先跑目录自带的校验（等价于 CI 的条目检查，能提前发现文件名/url 写错）：

   ```sh
   npm ci && node scripts/generate-readme.mjs
   ```

5. 开 PR，**只加这一个文件**。PR 合并后 `main` 会自动重新生成 README，
   dshmarket 的列表与详情页随之出现该插件。

---

## 5. 维护者会人工核对什么

- 描述是否**属实**（会读源码逐句核）：本插件确有每日笔记、周报/月报、月度目标
  复盘、可选模型与模板、版本历史、AI 对话；草稿没有写任何夸大数字或虚构 API。
- 代码真实可用（不是占位/纯 README 仓库）、仓库活跃、`dsh.bundle` 存在。
- `repository` 字段指回收录仓库、依赖指向原作者、条目不与已有条目重复、PR 没动
  别人的条目。

---

## 附：本机当前安装的说明

本机 profile 里仍然是以 `link:D:/催化剂/agents-from-scrtach/dsh-weekly-report`
方式安装的 **`dsh-weekly-report`**（旧名），它和这次发布的
`dsh-weekly-goal/` 是两个独立目录，互不干扰——所以改新目录**不会**弄坏正在
跑的周报面板。

想让本机也用发布名，可以等 npm 上 `dsh-weekly-goal@0.6.4` 可安装后，另开一个
profile 用 `dsh plugin add dsh-weekly-goal` 安装验证；或直接把新目录重新 link 安装。
在此之前别去动 `dsh-weekly-report/` 的 `package.json` name，否则 cordis 会按新名
`require('dsh-weekly-goal')` 找不到本地包。
