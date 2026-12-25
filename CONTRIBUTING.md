# Contributing

Thanks for helping make Local Study Workbench better.

## Ground rules

1. **Do not submit unauthorized course handouts, paid question banks or third-party images.** We cannot accept material you do not have the right to redistribute.
2. Every test fixture you submit must be **constructed by you** or come with clear proof that you are allowed to redistribute it. Add a note in the fixture or its pull request describing its origin.
3. A new data source must be implemented as an **adapter** (read it from a directory you configure locally). Do not hard-code or copy the content into this repository.
4. Never commit personal study state, screenshots, backups, credentials, API keys, tokens, cookies or local machine paths.
5. Keep changes small and focused. Preserve the local-first, provider-neutral behavior and the existing naming (`study-workbench`).

## How to propose a change

1. Fork or create a branch from a fresh checkout, then install dependencies for DSH development as described in the README.
2. Run the checks before opening a pull request:

   ```bash
   node --check index.js
   node --check client.js
   npm test
   npm pack --dry-run
   ```

3. In the pull request explain what changed, which test covers it and whether it adds a new adapter or data-source format.
4. For data source adapters: document the input layout, only read files from the explicitly configured local directory, and keep the friendlier message for a missing/unconfigured source.

## Security

Please do not report secrets in a public issue. If a secret was committed, rotate it immediately and tell the maintainers privately.
