# Troubleshooting

## The banner says “尚未配置资料源”

This is the normal state after a fresh installation: **no data source is bundled**. Set the plugin's `skillDir` configuration or `STUDY_WORKBENCH_SKILL_DIR` to a local directory you are allowed to use (see [DATA_SOURCES.md](DATA_SOURCES.md)). The workbench still starts and you can use **刷题 → ＋ 导入** to add your own questions without configuring anything.

## I set the path but still see no material

- Check the path exists and is an absolute directory path.
- The setting wins over the environment variable. Clear the setting if you expected the variable to be used.
- Make sure the relevant files are under `references/*.md` or `examples/*.md` as documented.
- Use **刷题 / 速查 → 重新读取** or reload the page; a missing or inaccessible directory is treated as unconfigured rather than an error.

## `npm test` cannot import the plugin

The tests need Node.js 22+ (Node 24 is what was used for validation). Run them from the repository root:

```bash
node --test tests/*.test.mjs
```

## The assistant says “当前没有可用模型”

Configure a model provider in DSH settings → Model, then reopen the assistant. The workbench never ships, asks for or saves an API key. All other tabs (notes, practice, wrong-answer book) work without a model.

## Where is my data stored / how do I reset it?

By default `~/.dsh/study-workbench/` (`%USERPROFILE%\.dsh\study-workbench\` on Windows). It holds `state.json`, imported questions and papers. Delete the directory or back it up yourself. `STUDY_WORKBENCH_DATA_DIR` can point to a separate directory for tests or another profile.

## Image questions or OCR look wrong

Known issues, not yet fixed: image questions and OCR options can be split incorrectly, some sources have no explicit answer, and some options/stem pairs need human review. Prefer importing a clean markdown copy and double check the displayed answer before trusting automatic scoring. Other bank formats may need an adapter.

## I installed an older version of this plugin

Earlier builds used a different route prefix and state directory. This public release uses `study-workbench` naming and a new `~/.dsh/study-workbench` directory; it does not migrate old state. Back up anything you need from the old location and re-import your own questions if necessary.

## A note about third-party compatibility

See [THIRD_PARTY.md](../THIRD_PARTY.md). The workbench is not affiliated with or endorsed by any third-party course provider. You choose whether you have a local reference available.
