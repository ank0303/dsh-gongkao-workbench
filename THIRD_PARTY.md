# Third-party compatibility and disclaimer

## Compatibility reference

Compatibility reference:
gongkao-huasheng13 skill
Author: WangJunqing-coder
Repository: https://github.com/WangJunqing-coder/huasheng13-skill
The upstream README states that the project is distributed under MIT. No files from that project are bundled in this repository.
This project is not affiliated with or endorsed by its author, 花生十三, or any related course provider.

## What this means in practice

- The reference is for **compatibility only**. If you install a compatible local reference skill yourself, you may point the workbench at your local copy through the `skillDir` plugin setting or the `STUDY_WORKBENCH_SKILL_DIR` environment variable.
- No files, text, images, question banks or other course material from that skill (or from the named provider) are included here. Nothing is downloaded automatically.
- The project's own MIT license applies only to the files in this repository. It is not a license from the author of the third-party project.
- The project does not claim to be official, authorized, recommended, partnered or the same as any teacher, course or institution.

## Dependencies at runtime

The plugin is plain ESM with Node.js built-ins and runs inside DeepSeek Harness (DSH). It declares `@deepseek-ai/dsh-client-ui-primitives` as a DSH peer exported by the host, like other DSH web client bundles. No third-party JavaScript package is vendored in this repository.

## Reporting a rights concern

If you believe a contribution infringes your rights, please open an issue with the relevant path and details. Do not submit unauthorized course materials, paid question banks or third-party images — see [CONTRIBUTING.md](CONTRIBUTING.md).
