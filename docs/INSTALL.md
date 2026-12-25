# 小白安装说明｜公考学习工作台（DSH 插件）

这份说明写给**没装过插件、也不太用命令行**的人。总共就两步：**先装 DSH，再装本插件**。

> 本插件是 [DeepSeek Harness（DSH）](https://github.com/deepseek-ai/deepseek-harness) 的插件，不能单独运行，需要先装好 DSH。
> 本仓库**不内置任何课程或题库**，资料由你自己准备并配置。

---

## 方式 A：让 AI 助手（豆包 / WorkBuddy 等）帮你装

把下面整段话**复制给豆包或你正在用的 AI 助手**，它就能照着一步步帮你做完：

```text
请帮我在本机安装公考学习工作台（DSH 插件），我完全不懂命令行，按下面顺序做，每一步做完告诉我结果：

1. 检查我电脑上有没有装 DeepSeek Harness（DSH）。没有的话，帮我从官网 https://deepseek.com/harness 下载 Windows 64 位桌面安装包（或 macOS Apple 芯片版），双击安装并打开。
2. 打开 DSH 后，先在「设置 → 模型」里登录或配置一个我能用的模型（API Key 只填在 DSH 里，不要发给我、不要写进任何公开文件）。
3. 如果我没有模型可用，请再帮我装一个可选的模型插件 dsh-our-free-model（第三方开源项目，装不装随我）：按它自己的说明安装——仓库 https://github.com/Ebony-Vinyl/dsh-our-free-model（npm 包名 dsh-our-free-model），装完重启 DSH，按它 README 的说明配置免 Key 模型。装之前先读它的 README 和许可，确认它符合我的需要。
4. 帮我执行这一条命令安装本插件（在 DSH 的命令行里，默认 desktop profile）：
   dsh plugin --profile desktop add github:ank0303/dsh-gongkao-workbench
   如果提示找不到 dsh 命令，就先找到 DSH 的安装目录，从那里打开终端再运行；或者用 DSH 界面里的「插件 → 添加插件」填写仓库地址 https://github.com/ank0303/dsh-gongkao-workbench。
5. 装完重启 DSH，确认左侧栏出现「公考学习工作台」。
6. 告诉我怎么填资料源（skillDir 或 STUDY_WORKBENCH_SKILL_DIR），但我自己有权使用的资料在哪里我会告诉你，不要替我下载任何课程或题库，也不要改动我原有的个人资料文件。

注意：不要上传我的 API Key、账号信息或学习记录；不要改动与本插件无关的个人文件。
```

> 如果 AI 助手帮到一半卡住，把报错原文发给我，我帮你看。

---

## 方式 B：自己动手（10 分钟）

### 第 1 步：安装 DSH

- **Windows 64 位 / macOS Apple 芯片**：去 [DeepSeek Harness 官网](https://deepseek.com/harness) 下载桌面安装包，双击安装。桌面版自带运行环境，**不用装 Node.js**。
- **Linux / Intel Mac / 服务器**：先装 Node.js 22.19+ 或 24+，然后运行 `npx @deepseek-ai/dsh web`，浏览器打开本地地址。

打开 DSH，在 **设置 → 模型** 里登录或填一个模型提供方（没有模型的话「学习助手」不能用，但刷题、错题、笔记仍可用）。

> **可选：没有模型？** 可以另外装第三方插件 [dsh-our-free-model](https://github.com/Ebony-Vinyl/dsh-our-free-model)（npm 包名 `dsh-our-free-model`），它用于在 DSH 里方便地配置免 Key 的免费模型。它是别人维护的独立开源项目，不是本插件的一部分；装不装、用不用由你决定，安装前请先看它自己的 README 与许可。文档里只给名字和链接，没有替你装。

### 第 2 步：安装本插件

**最稳的一条命令**（已实测可用）：在 DSH 的终端里运行：

```powershell
dsh plugin --profile desktop add github:ank0303/dsh-gongkao-workbench
```

然后**重启 DSH**，左侧栏会出现「**公考学习工作台**」。

如果命令行不好找，也可以：
- 在 DSH 的「插件 / 插件市场」里选择「添加本地或 GitHub 插件」，填 `https://github.com/ank0303/dsh-gongkao-workbench`；
- 或者先把仓库下载到本地，用 `dsh plugin --profile desktop add "你下载的文件夹路径"`。

> 插件市场收录后，也可以直接在 DSH 设置 → 插件市场里搜 `dsh-gongkao-workbench`。

### 第 3 步：配置你自己的资料（可选）

刚装好时顶部会显示「**尚未配置资料源**」，这是正常的——本插件**不内置任何课程或题库**。

你可以任选一种方式使用：

1. **直接导入题目**：打开「刷题 → ＋ 导入」，粘贴自己的题目；或把 `.md` / `.txt` / `.json` 放到 `~/.dsh/study-workbench/questions/`。
2. **配置资料目录**：把你有权使用的本地资料放到一个文件夹（可含 `references/*.md` 速查、`examples/*.md` 练习），然后：
   - 在插件设置的 `skillDir` 填这个文件夹的**绝对路径**；或
   - 设置环境变量 `STUDY_WORKBENCH_SKILL_DIR` 指向它。

不会配置？同样可以把这步交给豆包：

```text
我刚装好 DSH 的「公考学习工作台」插件，现在显示「尚未配置资料源」。
请帮我：把我指定的本地资料文件夹配置成 skillDir（或 STUDY_WORKBENCH_SKILL_DIR），
只读取我指定的目录，不要下载任何课程/题库，不要修改我原来的资料文件。
```

---

## 隐私与边界（重要）

- **学习记录默认只保存在本机**：`~/.dsh/study-workbench/`（Windows 为 `%USERPROFILE%\.dsh\study-workbench\`），不上传、不进代码仓库。
- **使用右侧「学习助手」时**：题目会发送给你在 DSH 中选择的模型供应商；请遵守该供应商的条款，不要把敏感材料发给不信任的供应商。
- 本插件**不内置课程、不内置题库、不捆绑第三方 skill**；仓库里只提供「导入」和「本地目录配置」能力。
- 关于公考真题库的来源线索，见 [README.md](../README.md) 的「数据源线索」一节——**只给链接，不复制内容**，是否下载由你决定并遵守对方许可。

---

## 常见问题

| 现象 | 原因 / 处理 |
|---|---|
| 左侧栏没看到「公考学习工作台」 | 装完需要**重启 DSH**；或确认安装的是 `dsh-gongkao-workbench` 且当前是 `desktop` profile |
| 显示「尚未配置资料源」 | 正常，见上面第 3 步；也可直接点「＋ 导入」 |
| 助手提示「当前没有可用模型」 | 到 DSH 设置 → 模型里配置一个模型；本插件不保存任何 API Key |
| 提示找不到 `dsh` 命令 | 桌面版需从 DSH 安装目录打开终端；或用 DSH 界面里的插件安装入口 |
| 安装时网络超时 | 可先手动下载仓库到本地，再用 `dsh plugin --profile desktop add "本地路径"` |

更多排错见 [docs/TROUBLESHOOTING.md](TROUBLESHOOTING.md)。
