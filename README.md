# Pi Extension Template

[![Join dotfield.xyz on Discord](https://img.shields.io/badge/Join%20dotfield.xyz%20on%20Discord-5865F2?logo=discord&logoColor=white)](https://discord.gg/4945dXZVW5)

[![CI](https://github.com/eiei114/pi-extension-template/actions/workflows/ci.yml/badge.svg)](https://github.com/eiei114/pi-extension-template/actions/workflows/ci.yml)
[![Publish](https://github.com/eiei114/pi-extension-template/actions/workflows/publish.yml/badge.svg)](https://github.com/eiei114/pi-extension-template/actions/workflows/publish.yml)
[![npm version](https://img.shields.io/npm/v/create-pi-extension.svg)](https://www.npmjs.com/package/create-pi-extension)
[![npm downloads](https://img.shields.io/npm/dm/create-pi-extension.svg)](https://www.npmjs.com/package/create-pi-extension)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Pi package](https://img.shields.io/badge/pi-package-purple.svg)](https://pi.dev/packages)
[![Trusted Publishing](https://img.shields.io/badge/npm-Trusted%20Publishing-blue.svg)](docs/release.md)
<a href="https://buymeacoffee.com/ekawano114m"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me A Coffee" width="217" height="60"></a>

> Template for building Pi packages with extensions, Agent Skills, prompts, and themes.

## What this is

This repository is the **template source** for new Pi extension OSS projects. The published npm package is [`create-pi-extension`](https://www.npmjs.com/package/create-pi-extension) (the scaffold CLI). The repository root is **not** published to npm.

`create-pi-extension` is live on npm — use `bunx create-pi-extension@latest` to scaffold a new project.

## Features

- Interactive `create-pi-extension` CLI for scoped and unscoped package names.
- TypeScript-first examples for extensions, Agent Skills, prompts, themes, tools, and TUI components.
- GitHub Actions CI, npm Trusted Publishing, security policy, issue templates, and release automation.
- Canonical public README with standard badges, install paths, quick start, package contents, and security guidance.
- Canonical scaffold README shared by CLI-first generation and the GitHub Template setup checklist.

## Install

Create a new Pi extension package with the published CLI:

```bash
bunx create-pi-extension@latest my-pi-package
```

## Quick start

### Primary path (recommended)

Scaffold a new project with the published CLI:

```bash
bunx create-pi-extension@latest my-pi-package
```

The CLI copies the bundled template, replaces placeholders, and removes bootstrap docs. By default, it then runs `git init` followed by `npm install` in the new directory, so have Git and Node.js (for `npm`) available on your `PATH`. `npm install` writes the `package-lock.json` that the generated `.github/workflows/ci.yml` installs from with `npm ci`, so commit it. Follow the [CLI setup checklist](docs/template-checklist.md#primary-path-create-pi-extension-recommended) to finish setup.

To skip those commands on a new scaffold, set `CREATE_PI_EXTENSION_SKIP_POST_SETUP=1` (see the [PowerShell example and recovery steps](docs/template-checklist.md#scaffold-post-setup)). If only post-setup failed, keep the generated files and finish setup inside the new directory instead of rerunning the scaffolder.

For a scoped package name:

```bash
bunx create-pi-extension@latest @my-scope/my-pi-tool
```

For non-interactive scaffolding, add `--yes` (or `-y`) before or after the package name. This accepts the default prompt answers; it does not skip post-setup. Use `--version` (or `-v`) to print the CLI version.

The GitHub owner in the generated repository URLs comes from `git config github.user`, then from a slugified `git config user.name`. When neither resolves an owner (for example, a Git name without ASCII characters), a non-interactive run fails before creating anything: set `git config --global github.user <login>`, or rerun in a terminal without `--yes` and with `CREATE_PI_EXTENSION_YES` unset (that override disables the prompts) and answer the `GitHub owner/repo` prompt. In interactive mode that prompt starts empty instead of pre-filling the `your-name` placeholder.

The author default for non-interactive runs comes from `git config user.name`, and falls back to `Pi Developer` when Git has no configured name (as on many CI machines). Set `CREATE_PI_EXTENSION_AUTHOR` to supply the author deliberately; it takes precedence over the Git name, and its surrounding whitespace is trimmed before the value is written to `package.json` and `LICENSE`. An unset, empty or whitespace-only value counts as not set and falls back to the Git name, then to `Pi Developer`:

```bash
CREATE_PI_EXTENSION_AUTHOR="Ada Lovelace" bunx create-pi-extension@latest --yes my-pi-package
```

PowerShell:

```powershell
$env:CREATE_PI_EXTENSION_AUTHOR = 'Ada Lovelace'
try {
    bunx create-pi-extension@latest --yes my-pi-package
} finally {
    Remove-Item Env:CREATE_PI_EXTENSION_AUTHOR
}
```

### Secondary path: GitHub Template

Prefer GitHub-first onboarding? Follow the [GitHub Template setup checklist](docs/template-checklist.md#secondary-path-github-template) for public and private creation commands, the standard package README, repository settings, and post-generation cleanup.

## Legacy npm package

Do **not** use `pi install npm:pi-extension-template` as the main onboarding path. That legacy [`pi-extension-template`](https://www.npmjs.com/package/pi-extension-template) npm package predates the scaffold CLI and is not maintained as the onboarding artifact. Use **`create-pi-extension`** to scaffold a new project instead. After you publish your own extension, install it with `pi install npm:YOUR_PACKAGE_NAME` as documented in that project's README.

## Package contents

| Path | Purpose |
|---|---|
| Repository root | Template source (not published to npm) |
| `packages/create-pi-extension/` | Published scaffold CLI |
| `scaffold/` | Generated-package README source synced into the bundled template |
| `docs/` | Maintainer docs and template bootstrap guides |

## Development

```bash
npm install
npm run ci
```

`npm run ci` runs typecheck, `sync:template`, tests, `smoke:pi`, `review:guardrails`, a `create-pi-extension` pack check, and template sync assertions.

`smoke:pi` exercises selected extension behavior in the pinned Pi host offline. It does not provide interactive or model-backed end-to-end coverage. See the [Pi SDK compatibility guide](docs/pi-sdk-compatibility.md#runtime-verification) for details.

See [`CONTRIBUTING.md`](CONTRIBUTING.md) and [`docs/template-sync.md`](docs/template-sync.md).

## Release

Releases publish **`create-pi-extension`** to npm through Trusted Publishing. The root template source is not published.

See [`docs/release.md`](docs/release.md) for setup details.

## Docs

- [Template setup checklist](docs/template-checklist.md) — CLI and GitHub Template setup, repository settings, and cleanup
- [`docs/template-sync.md`](docs/template-sync.md) — refresh `packages/create-pi-extension/template/` before CLI publish
- [`docs/template-sync-checklist.md`](docs/template-sync-checklist.md) — checklist for syncing and verifying the bundled template
- [`docs/examples.md`](docs/examples.md) — extension, skill, prompt, and theme examples
- [`docs/release.md`](docs/release.md) — Trusted Publishing and monorepo publish path
- [`docs/publish-local-validation.md`](docs/publish-local-validation.md) — local checks before merge or publish dispatch
- [`ROADMAP.md`](ROADMAP.md) — current status, priorities, and the maintenance seed backlog

## Security

Pi packages can execute code with your local permissions. Review extensions before installing third-party packages.

For vulnerability reporting, see [`SECURITY.md`](SECURITY.md).

## Links

- npm (`create-pi-extension`): https://www.npmjs.com/package/create-pi-extension
- GitHub: https://github.com/eiei114/pi-extension-template
- Issues: https://github.com/eiei114/pi-extension-template/issues

## License

MIT
