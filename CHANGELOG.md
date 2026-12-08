# Changelog

All notable changes to this project will be documented in this file.

This project follows semantic versioning.

## [Unreleased]

## [0.3.10] - 2026-12-08

### Fixed

- `create-pi-extension` now reports a failed post-setup step as an action instead of a bare child-process error. A host without `git` gets ``Post-setup step `git init` failed: git is not on PATH (ENOENT).`` instead of `spawnSync git ENOENT`. `npm install` runs through the shell, so a missing `npm` comes back as the shell's own `command not found` exit and is reported as ``Post-setup step `npm install` failed with exit code 127.`` — a non-zero exit from either step names the step and its exit code instead of a bare `Command failed`. The child's own output is still printed unchanged.
- Every post-setup failure (including the existing missing-lockfile guard, whose text is kept) now ends with a recovery note: the scaffolded directory was kept, its path, and the two ways forward — fix the environment and run `git init` and `npm install` in that directory, or delete it and re-run `create-pi-extension`. The scaffold never deletes the half-built directory and never prints the success output when a step failed; the successful path's output and exit code 0 are unchanged.

### Added

- `tests/create-pi-extension-cli.test.mjs` covers the missing-git, missing-npm, non-zero-install and happy post-setup paths. The runs stub the exec calls through `tests/fixtures/fake-post-setup-preload.mjs`, so they are deterministic and never depend on the host's real `git`/`npm` binaries.

## [0.3.9] - 2026-12-07

### Fixed

- `create-pi-extension` no longer invents a placeholder GitHub owner when neither `git config github.user` nor a slugifiable `git config user.name` resolves one (for example, a `user.name` without ASCII characters). Non-interactive runs (`--yes`/`-y`, `CREATE_PI_EXTENSION_YES=1`) now fail with exit code 1 before creating any directory, naming both fixes: set `git config --global github.user <login>`, or rerun in a terminal without `--yes` and with `CREATE_PI_EXTENSION_YES` unset and answer the `GitHub owner/repo` prompt. A configured `github.user` keeps being used unchanged, and in interactive mode the unresolved `GitHub owner/repo` prompt starts empty instead of pre-filled with the placeholder owner.

### Added

- The scaffold placeholder guard now also rejects the former fallback owner slug, so any path that still produces it fails the scaffold instead of shipping a manifest whose `repository`, `bugs` and `homepage` URLs point at a nonexistent GitHub account. `tests/create-pi-extension-cli.test.mjs` covers the unresolved-owner failures (missing identity and non-ASCII `user.name`), the configured `github.user` path, the empty interactive owner prompt and the placeholder rejection; CLI test runs stub `git config` instead of relying on the host's real identity.

## [0.3.8] - 2026-12-05

### Fixed

- The bundled template's devDependency set is now fully exact-pinned: `typebox` moves from `latest` to `1.3.27` (the version already installed and pinned by `pi-coding-agent` 1.7.0), and `@types/node` (`26.6.11`) and `typescript` (`7.0.2`) lose their carets. A project scaffolded today and next week now installs and typechecks identically; the policy is recorded in `ROADMAP.md` §7 "Dependency pins". `@earendil-works/*` peer ranges stay `"*"` and no runtime dependency is added.

### Added

- `scripts/sync-template.ts` fails after `stripMonorepoFields` when a bundled `@earendil-works/*` devDependency disagrees with the root pin, naming both versions, so a root-only SDK bump cannot publish a CLI whose bundle pins an older SDK. `tests/sync-template.test.mjs` proves the guard with a planted mismatch and asserts the synced bundle's devDependencies equal the root's exactly; `docs/template-sync.md` documents the guard.

## [0.3.7] - 2026-12-05

### Fixed

- A scaffolded project's bundled `review:guardrails` now fails on a README link the npm tarball drops **before** `sync:template` copies the file, instead of only after a confusing template sync mismatch. `checkMarkdownTarballLinks` is the single owner of "a scaffolded package's markdown may only link files the npm tarball ships": it scans the pre-sync `scaffold/package-readme.md` alongside the synced `template/README.md` and `template/docs/**`, compares against `npm pack --dry-run --json` rather than the hand-maintained `files` array, and names the edited file plus the missing tarball entry in the failure.
- Directory links are no longer skipped silently. A `docs/` anchor used to bypass the tarball check entirely; it now has to resolve to at least one shipped entry, and a link to the package root (`../` from a nested doc) resolves against the tarball prefix instead of building an unmatcheable `template//`.

### Added

- `tests/sync-template.test.mjs` keeps its `files`-array assertion and now also requires the packed tarball to agree for the documented paths, so the hand-maintained array cannot drift from what npm ships. Planted-defect coverage proves a dropped-file link, a dropped-directory link and a package-root link behave as intended.
- `docs/template-sync.md` documents the guard (repository-only, excluded from the bundle).

## [0.3.6] - 2026-12-04

### Fixed

- A freshly scaffolded project's CI can now install from a clean cache. The bundled `.github/workflows/ci.yml` installs with `npm ci` behind `actions/setup-node`'s `cache: npm`, but `runPostSetup` ran `bun install`, which writes only `bun.lock`; `scripts/sync-template.ts` also excludes the monorepo `package-lock.json` from the bundle. The first CI run on GitHub therefore failed before running a single check. Post-setup now runs `npm install`, so the generated project has the `package-lock.json` its workflow installs from, and it fails locally when npm is configured not to write one. The bundled workflow is unchanged and stays a verbatim copy of this repository's CI.
- Post-setup no longer prints Node's `DEP0190` deprecation warning on Windows. `npm` is the `npm.cmd` shim there, so it has to be spawned through a shell; the command is now a fixed literal, which keeps Node from warning on every scaffold.

### Added

- `tests/sync-template.test.mjs` asserts that the bundled workflow's install step and the lockfile the scaffold writes agree: `npm ci` and `cache: npm` require a `package-lock.json` the bundle ships or post-setup produces, `bun install --frozen-lockfile` requires a Bun lockfile, and the bundled `.gitignore` must not exclude the lockfile the install step reads. A future template edit can no longer reintroduce the mismatch silently.
- `tests/create-pi-extension-cli.test.mjs` runs the generated project's own install step (`npm ci`) on a tree with no `node_modules` to prove it succeeds from a clean cache, and asserts post-setup does not print a shell-spawn deprecation warning.

### Changed

- `README.md`, `docs/template-checklist.md` and the generated `README.md` (`scaffold/package-readme.md`) document the npm install requirement: commit the generated `package-lock.json` because CI installs with `npm ci` behind `cache: npm`. The CLI `--help` text for `CREATE_PI_EXTENSION_SKIP_POST_SETUP` now says it skips `git init` and `npm install`.
- `docs/template-sync.md` and `docs/template-sync-checklist.md` explain why the bundle ships no lockfile and which lockfile the generated project commits instead.

## [0.3.5] - 2026-12-03

### Added

- Add `-v`/`--version` and `-y`/`--yes` flags to the `create-pi-extension` CLI. `--version` prints the CLI version, and `--yes` (or `-y`) scaffolds with defaults without prompts (equivalent to `CREATE_PI_EXTENSION_YES=1`). Both flags may appear before or after the package name; unknown options and unexpected extra arguments now fail with usage.
- Document `CREATE_PI_EXTENSION_AUTHOR` in the `create-pi-extension` `--help` environment block, the repository README and `docs/template-checklist.md`. The variable supplies the `author` default for non-interactive runs, ahead of `git config user.name`; its value is trimmed, and a blank value falls back to the Git name and then `Pi Developer`.

### Fixed

- Scaffolded projects no longer inherit the template source's `private: true`, so a fresh `create-pi-extension` package can be published as its generated README's Release section describes. The generated `repository.url` is now `git+https://github.com/<owner>/<repo>.git`, so `npm pkg fix` and `npm publish` no longer rewrite the manifest. The template source itself stays private and unpublished.
- Point the GitHub Template checklist at the same `git+https://github.com/OWNER/REPO.git` `repository.url` form so the manual path does not reintroduce the npm publish normalization warning.

## [0.3.4] - 2026-11-07

### Changed

- Bump the published `create-pi-extension` package to 0.3.4 for the Pi SDK 1.5.0 compatibility update.
- Upgrade the dev/test Pi SDK pins (`pi-agent-core`, `pi-ai`, `pi-coding-agent`, `pi-tui`) from 1.2.0 to 1.5.0 together, and re-record behavior-v2 runtime verification against the actual Pi 1.5.0 host. Public peer ranges stay `*`; `typebox` stays at 1.3.27 because `pi-coding-agent` 1.5.0 pins it exactly.
- Wrap the `template_greet` `mode` schema in `Type.Unsafe<GreetingMode>()`: Pi 1.5.0 types the published `StringEnum` as a pi-schema `Schema<T>`, which `Type.Object` infers as `unknown`. The emitted JSON Schema is unchanged.

## [0.3.3] - 2026-10-19

### Changed

- Show the generated project directory before the Pi load command in scaffold quickstarts.

## [0.3.2] - 2026-10-15

### Fixed

- Require observed second-host extension registration and handled feature responses in SDK reload/cleanup smoke; run the actual locally pinned Pi CLI and native host shell, with negative response-parser regressions.
- Keep entrypoint-loader input in a file so Windows Bun shims do not reject multiline eval arguments. Limit scaffold placeholder replacement to actual tokens so generated test identifiers remain executable.

### Changed

- Pin the dev/test Pi SDK packages to 1.2.0, record behavior-v2 runtime verification, and preserve wildcard public peers.
- Separate ordinary code merges from release/publication: release creation is manual on main; npm publication accepts only authorized tags, published releases or explicit dispatch. Keep Trusted Publishing and already-published-version skips.

## [0.3.1] - 2026-09-30

### Changed

- Update `@earendil-works/pi-*` dependencies to `0.99.1`.

## [0.3.0] - 2026-09-22

### Changed

- Scaffolded projects now get a standalone test suite: repository-only suites (`create-pi-extension` CLI, template sync) and `scripts/sync-template.ts` are excluded from the bundled template, and the generated `test` script only lists suites that exist in the generated project. A fresh `bunx create-pi-extension` project passes `bun run ci` on the first run.
- `review:guardrails` runs `npm pack` through the npm CLI instead of assuming `npm_execpath` points at npm, so `bun run ci` works in this repository and in scaffolded projects.
- Align maintainer docs with the actual `npm run ci` pipeline (`sync:template`, `review:guardrails`, and related checks).

### Fixed

- Include `SECURITY.md` in the published tarball. The scaffold README links it, and the generated-package guardrail failed when the file was missing from `files`.
- Serialize npm publish workflow runs so concurrent publishes no longer race.

### Deprecated

- The legacy npm package `pi-extension-template` is deprecated with the message `Use: bunx create-pi-extension`. Use the **Primary start path** (`bunx create-pi-extension`) or the **Secondary start path** (GitHub Template) instead.

### Migration

- Template consumers: replace `pi install npm:pi-extension-template` onboarding with `bunx create-pi-extension <package-name>`. The GitHub Template start path is unchanged, and this repository root stays private and unpublished.

## [0.2.1] - 2026-08-22

### Changed

- Align the Pi coding-agent and TUI development dependencies on the 0.84.2 SDK line so the dashboard example uses one compatible TUI type graph.
- Align README install paths and npm badges with the live `create-pi-extension` npm package; mark the repository root `package.json` as `private` so the template source is not advertised as a publish target.

## [0.2.0] - 2026-08-12

### Added

- Add generated-package review guardrails for release/version consistency and npm tarball/document link integrity.
- Add a schema-derived runtime config contract example with paired valid, missing, wrong-type, empty, and extra-field tests.

## [0.1.8] - 2026-08-11

### Changed

- Align the repository README with the public Pi extension README contract: standard community, CI, publish, npm, license, Pi package, Trusted Publishing, and funding badges plus canonical user-facing sections.
- Add the Discord community badge to `scaffold/package-readme.md` so CLI-generated packages start with the same badge set as maintained Pi extensions.
- Make the GitHub Template checklist copy the canonical scaffold README before placeholder replacement, giving the secondary setup path the same public README contract.
- Add sync tests that prevent required badges, funding links, canonical README sections, or workspace version metadata from drifting.

## [0.1.7] - 2026-07-20

### Added

- `create-pi-extension` interactive scaffold CLI with template copy, placeholder replacement, `git init`, and `bun install`.
- CLI smoke tests for unscoped and scoped package names.
- Repository README documents Primary (`bunx create-pi-extension`) and Secondary (`gh repo create --template`) start paths.
- `docs/template-checklist.md` splits Primary vs Secondary setup flows.
- CI `pack:check` validates the published `create-pi-extension` tarball (includes bundled `template/`).

### Changed

- Guard all example extension `ctx.ui` calls with `ctx.hasUI` so headless/RPC sessions stay safe (DOT-784, DOT-815).
- Refreshed extension examples to match current Pi 0.80.x docs: lifecycle events (`tool_execution_*`, `session_shutdown`), TUI-only custom entries (`appendEntry` + `registerEntryRenderer`), `ctx.hasUI` guards, and inline `pi.registerTool()` with `prepareArguments()` compatibility shims.
- Updated `docs/examples.md` and `docs/typescript.md` to document the refreshed patterns.
- Publish workflow now targets `create-pi-extension` in the monorepo: runs `sync:template`, validates CI, and publishes only `packages/create-pi-extension` through npm Trusted Publishing.
- Release docs updated for `create-pi-extension` Trusted Publisher settings and monorepo publish path.
- Template sync copies `scaffold/package-readme.md` into the bundled template instead of the repository README.

### Fixed

- CI now runs `sync:template` before CLI scaffold tests so the gitignored template bundle exists in clean checkouts.

## [0.1.6] - 2026-07-08

### Fixed

- Package metadata now points to the real GitHub repository so npm Trusted Publishing provenance validation can match this repo.

## [0.1.5] - 2026-07-07

### Fixed

- Publish workflow now checks the public npm registry API before OIDC setup so reruns for already-published versions exit green and skip `npm publish` intentionally.

### Changed

- Release docs and template checklist now describe canonical publish handoff and rerun behavior.
- Added `docs/publish-rerun-rollout.md` for downstream template consumers.

## [0.1.3] - 2026-06-19

### Changed

- CONTRIBUTING now reminds maintainers to run `npm pack --dry-run` after changing which `docs/` files ship in the package.

### Fixed

- README License section no longer ends with a literal `\n` placeholder.

## [0.1.2] - 2026-06-04

### Changed

- README and `docs/template-checklist.md` now follow the Pi OSS minimal-docs policy: `docs/` is optional, with explicit post-generation cleanup for template bootstrap docs.
- Template bootstrap docs (`github-template.md`, `repository-settings.md`, `typescript.md`) are labeled for delete-or-merge after setup.

## [0.1.1] - 2026-06-01

### Changed

- Publish workflow now supports npm publishing on merged package version bumps in addition to tags, releases, and manual dispatch.
- Publish workflow now installs a current npm CLI so npm Trusted Publishing OIDC is supported.
- CI and publish workflow commands no longer include literal trailing `\\n` text.

## [0.1.0] - 2026-05-29

### Added

- Initial Pi package template.
- Example extension, Agent Skill, prompt, and theme.
- CI and npm Trusted Publishing workflow.
