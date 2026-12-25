# Local Study Workbench · 公考学习工作台

面向公考备考的本地学习工作台，支持用户自有资料的练习、错题整理和复盘 —— **可练习、可复盘、可审计**。它是一个 DeepSeek Harness（DSH）插件：左边是速查、刷题、错题本、笔记与复习卡片，右边是可选的 AI 学习助手。

> 项目不内置任何第三方课程内容，也不代表任何老师、机构或第三方项目认可本项目。

## 它是什么，不是什么

- **是**：一个只读索引你本地资料目录的 DSH 学习工作台。读 `references/*.md` 作速查，读 `examples/*.md` 作练习；也支持你导入自己的题、记错题、写笔记和做限时模拟。
- **不是**：题库合集、课程搬运、第三方老师的官方客户端，也不是云同步服务。仓库**零课程内容**：没有题目、答案解析、讲义、课程截图或教师标识。
- 没有账号系统、遥测、广告或自动上传学习记录；不内置任何 API Key。

## 界面与演示

![公考学习工作台：总览页与可选学习助手（真实界面截图，匿名样例数据）](docs/screenshot-overview.png)

*以上为在隔离的 release-demo profile 中用仓库自带匿名样例数据运行新版插件时的真实界面截图；右侧助手为可选入口。*

![刷题：选对答案后判分（真实界面截图）](docs/screenshot-practice.png)

![错题本：错因标注（真实界面截图）](docs/screenshot-wrong-answer-book.png)

![速查：读取已配置的匿名资料源（真实界面截图）](docs/screenshot-quick-reference.png)

终端演示（Host 路由，无需模型；运行 `npm test` 会走同一套流程）：

```text
$ node --test tests/*.test.mjs
✔ starts with no configured data source and shows a friendly empty state
✔ reads a configured local data source and supports the main study loop
✔ plugin setting wins over STUDY_WORKBENCH_SKILL_DIR; missing directory degrades gracefully
```

在浏览器里，会看到顶部「LOCAL STUDY WORKBENCH / 公考学习工作台」，以及 `总览 · 规划 · 速查 · 刷题 · 错题本 · 笔记 · 卡片` 标签和右侧的「学习助手」。

## 环境要求、安装与启动

- **DSH**：`0.3.0-rc.4` 或之上同系列版本（`package.json` 的 `engines.dsh` 为 `^0.3.0-rc.4`，已在运行中的 `0.3.0-rc.4` 上校验）。
- **Node.js**：桌面版 DSH 自带运行环境，无需安装；`npx @deepseek-ai/dsh web` 方式需 Node.js 22.19+ 或 24+。插件本身只用 Node 内置模块，UI 依赖由 DSH 提供，不需要额外构建。

**完全新手 / 零命令行**：请直接看 [docs/INSTALL.md](docs/INSTALL.md)（含可直接复制给豆包等 AI 助手的代装提示词，以及一步一步的图文思路）。

**一条命令安装**（在 DSH 终端执行，已实测）：

```powershell
dsh plugin --profile desktop add github:ank0303/dsh-gongkao-workbench
```

装完重启 DSH，左侧栏会出现「公考学习工作台」。也可以把仓库下载到本地后用 DSH 的 **Plugins → Add plugin** 指向本地目录，不需要 `npm install`。首次打开时资料源为空，会显示「尚未配置资料源」，属正常现象。

如果只想试运行源码，在仓库根目录先做：

```bash
node --check index.js
node --check client.js
npm test
```

`npm test` 会创建临时数据目录并清理，不需要真实模型，也不会读写你本机 `~/.dsh` 里的学习数据。

## 配置你自己的资料

**核心规则**：资料目录是显式配置项，不会默认指向第三方 skill。

1. **插件设置优先**：在插件行的 `config.skillDir` 填写你本地资料目录的绝对路径。
2. **环境变量其次**：`STUDY_WORKBENCH_SKILL_DIR`。
3. **都没配置**：仍正常启动并显示「尚未配置资料源」；你仍可以在「刷题 → ＋ 导入」里添加自己的题目。

```yaml
- insert:
    - id: study-workbench
      name: 'dsh-gongkao-workbench'
      config:
        skillDir: 'C:\Users\your-name\study-materials'
```

```powershell
$env:STUDY_WORKBENCH_SKILL_DIR = 'C:\Users\your-name\study-materials'
```

资料目录结构、支持的 Markdown 格式、自己的题目导入方式和整卷做题目录，见 [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md)。**若你有权使用且已自行安装兼容的外部 skill**（见下文兼容说明），可以把 `skillDir` 指向它的本地目录 —— 本插件不下载、不捆绑该 skill；它只作为可选外部依赖。仓库中的 `tests/fixtures/sample-data/` 是**自造的匿名样例**，不是课程资料。

## 数据目录、隐私与本地优先

- 默认学习数据目录：`~/.dsh/study-workbench/`（Windows 为 `%USERPROFILE%\.dsh\study-workbench\`）。其中是 `state.json`（错题、记录、笔记、设置等）、你导入的题目与整卷。
- 用 `STUDY_WORKBENCH_DATA_DIR` 可以指定另一个数据目录（便于隔离或测试）。这些目录都**不入库**。
- 速查与练习只读取你指定的目录；插件不抓取内容，也没有遥测或同步。
- **助手是可选功能**。它复用 DSH 设置里选定的模型，对话保存在本机；把题目发给助手时，该题及所附参考文字会发给你选择的模型供应商。敏感材料请先确认该供应商条款。

## 不内置课程与题库

本仓库**零课程内容**：没有具体题目、答案解析、题库图片、PDF、课程讲义或教师照片／Logo。测试用的少量条目均为维护者自己构造的匿名样例（如「某班有 40 名学生」），仅用于验证代码路径。请勿把你的题库或 `state.json` 放进仓库。

## 数据源线索（不由本项目托管）

本仓库**不复制、不打包**任何第三方题库。如果你在寻找可以自己下载到本机的公考真题资料，下面是一份**社区整理、由其他作者维护**的公开仓库，标题描述的是该仓库自身的声明；它有自己的使用条款，与本项目无关，本项目不为其内容背书：

- [ProfessorZhi/gwy-zhenti](https://github.com/ProfessorZhi/gwy-zhenti) — 「全国公务员考试真题库：国考 · 省考，行测 · 申论」，一份试卷一个 Markdown 文件。

使用前请自行阅读并遵守该仓库的说明。**该仓库 README 的「版权与免责声明」称：试卷以粉笔整理版为主要来源、华图与公开网页为补充；著作权归原权利人所有；仅供学习与研究，不得用于商业用途。** 它**没有**给出可再分发的开源许可证，所以你不应把这些题目再复制进任何公开仓库。请把它当作「去原仓库下载、本机自己用」的一条线索，而不是授权。

怎么用：把从该仓库下载的 Markdown 按 [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md) 的目录结构放到自己的资料目录，再用插件设置 `skillDir` 或 `STUDY_WORKBENCH_SKILL_DIR` 指向它；格式不完全一致时需自行适配。

## 可选第三方兼容说明与免责声明

本项目保留了与另一份本地 skill 的**格式兼容**这一事实说明，详细信息见 [THIRD_PARTY.md](THIRD_PARTY.md)。摘录：

> Compatibility reference: gongkao-huasheng13 skill · Author: WangJunqing-coder · Repository: https://github.com/WangJunqing-coder/huasheng13-skill
>
> The upstream README states that the project is distributed under MIT. No files from that project are bundled in this repository. This project is not affiliated with or endorsed by its author, 花生十三, or any related course provider.

本插件不是官方，没有授权、推荐、合作或「老师同款」关系。若你的本地环境里装有该 skill，也完全由你自主决定是否把它配置为外部资料源；没有安装并不影响本插件启动或使用。

## 已知问题

以下问题如实保留，**尚未修复**：

- **图片题和 OCR 选项容易误切**：图片题干、图形选项可能被切错，自动判分只作参考。
- **部分资料可能缺少明确答案**：例如原文写「见原书答案页」时会被视为无内置答案。
- **个别题目的选项和题干需要人工复核**：不同排版可能让题干/选项错位，请先核对再相信判分。
- **不同来源的题库格式可能需要适配器**：原生只解析本文档描述的 Markdown 形式和简单 JSON，其它来源（HTML、PDF、图片）需自行转成可用文本或写适配器。

更多说明见 [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md)。本公开版只保证**新安装**可正常使用：内部路由与状态目录已改为中性 `study-workbench` 命名，不迁移旧版本的个人状态。

## 开发与测试

```bash
npm run check       # node --check index.js && node --check client.js
npm test            # node --test tests/*.test.mjs
npm pack --dry-run  # npm 包只应含运行文件，不含 tests / docs 以外的私密材料
```

- `tests/host.test.mjs` 用假的 DSH Host 上下文挂载插件，验证未配置资料源时的友好空状态、配置匿名夹具后的速查/练习/错题/笔记/卡片/模拟考试、配置优先级。
- `tests/fixtures/sample-data/` 只放自己构造的匿名样例，提交测试数据要求见 [CONTRIBUTING.md](CONTRIBUTING.md)。
- 贡献规则：不接受未经授权的课程讲义、付费题库和第三方图片；新资料源应做成适配器，不把内容直接写入仓库。

## 许可证

本仓库的 **MIT 许可证**（[LICENSE](LICENSE)）只适用于本仓库文件。版权人不写第三方老师或第三方 skill 作者；第三方名称与链接仅在 [THIRD_PARTY.md](THIRD_PARTY.md) 作为事实说明保留，不混入本项目的 MIT 版权声明。
