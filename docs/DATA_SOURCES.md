# Configuring your own study data

Local Study Workbench **ships with no course or question-bank content**. It only reads materials you already have permission to use on your own machine.

## Resolution order

1. **Plugin setting** — the `skillDir` field of this plugin row's DSH configuration. It takes priority.
2. **Environment variable** — `STUDY_WORKBENCH_SKILL_DIR`.
3. **Not configured** — the workbench shows a “尚未配置资料源” message, starts normally, and you can still import your own questions from the 刷题 tab.

There is no built-in default path and no third-party skill name is referenced by the plugin code. A path that does not exist is treated as unconfigured. The path is read on the Host and used only to index local files — it is never uploaded by this plugin.

### Example: set the plugin setting

In your DSH profile configuration, give the inserted bundle row a `config` section with an absolute path to a directory you own:

```yaml
- insert:
    - id: study-workbench
      name: 'dsh-gongkao-workbench'
      config:
        skillDir: 'C:\Users\your-name\study-materials'
```

### Example: environment variable

```powershell
$env:STUDY_WORKBENCH_SKILL_DIR = 'C:\Users\your-name\study-materials'
```

Restart DSH or reload the profile after changing the variable. If you have your own compatible local skill directory, you may point `skillDir` at that directory: the workbench only reads its `references/` and `examples/` subdirectories.

## Directory layout

```text
<your data directory>/
  references/          # optional quick-reference markdown files
    ziliao-basics.md   # filename prefix selects the module; "# Title" gives the display title
    ...
  examples/            # optional practice questions parsed from markdown
    ziliao-demo.md
```

The built-in module category is inferred from a filename prefix: `ziliao` → 资料分析, `shuliang` → 数量关系, `yanyu` → 言语理解, `panduan` → 判断推理, `changshi`/`shizheng` → 常识判断, `shenlun` → 申论, `strategy` → 策略与备考. Other filenames are grouped under 其他. Different sources often need a small adapter to normalize their markdown; see `tests/fixtures/sample-data/` for an anonymous example made for the public tests only.

### Practice markdown format

Questions in `examples/*.md` are delimited by a heading such as `## 练习 1：标题` or `### 练习 2：标题`. Inside each block, put the stem, options `A.` to `D.`, `解析：`, and `答案：B` on separate lines. A `## 一、分组` heading above them becomes a filename/id group.

### Import your own questions

The 刷题 tab's **＋ 导入** button pastes text or JSON; you can also drop `.md`, `.txt` or `.json` files into:

```text
~/.dsh/study-workbench/questions/
```

(On Windows, `%USERPROFILE%\.dsh\study-workbench\questions\`.) Files whose names start with `_` are ignored; `gwy-*.md` files are labelled as 真题. A JSON file is an array of `{ "module", "title", "body", "answer" }` objects. These imports are stored in your local state, not in this repository.

### Whole-paper practice

Markdown files in `~/.dsh/study-workbench/papers/` (optional) appear in 整卷做题. Markdown-only bundles are a simple starting format; sources with HTML, PDF or image-heavy pages will need an adapter that converts them to plain text you have the right to use.

## Data directory

Everything the workbench saves is local by default at `~/.dsh/study-workbench/` (state.json, notes, wrong answers, imported questions and papers). You can point that directory at an isolated location with `STUDY_WORKBENCH_DATA_DIR` — useful for development or a separate profile. It is never bundled, published or uploaded by this project. You can delete the directory to reset your study data.

## Privacy and local-first principles

- Your study records never leave your computer through this plugin; there is no telemetry, account system or remote sync.
- A data source is read only from the directory you specify. The configured location is not hard-coded and there is no network fetch for material.
- The assistant is optional. It uses the model selected in DSH settings and the conversation is saved locally. Sending a question to the assistant will send the configured reference excerpt/prompt text to that model provider — review your model provider's terms before using sensitive material.
- The repository contains only the application code and synthetic fixtures. Do not add your question bank, answers or `state.json` to it.


## Community data source pointer (not hosted here)

This repository **does not copy or bundle** any third-party question bank. If you are looking for public exam question collections to download to your own machine, here is one community-maintained repository that other authors run — described by its own title; it has its own usage terms and is unrelated to this project:

- [ProfessorZhi/gwy-zhenti](https://github.com/ProfessorZhi/gwy-zhenti) — community compilation of national and provincial civil-service exam past papers (行测 / 申论), one Markdown file per paper.

Please read that repository's own README first. Its copyright notice says the papers are based mainly on Fenbi's compiled editions with Huatu and public pages as supplements, that copyright belongs to the original rights holders, and that it is for study and research only, not for commercial use. It gives **no open-source license for redistribution**, so do not copy those questions into any public repository. Treat the link as a pointer to download from the original repo for your own local use, not as a grant of rights.

How: put the Markdown you downloaded into your own data directory using the layout in [Directory layout](#directory-layout) above, then point skillDir / STUDY_WORKBENCH_SKILL_DIR at it. If the format differs, write an adapter yourself.

