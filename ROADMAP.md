# Roadmap

> Living roadmap for `pi-extension-template` — the template source for new Pi
> extension OSS projects. The published npm artifact is
> [`create-pi-extension`](https://www.npmjs.com/package/create-pi-extension)
> (the scaffold CLI). The repository root is template source, not published.

This file exists so the **Weekly maintenance seed planner** (and any human
maintainer) can pick the next bounded micro-maintenance candidate without
re-discovering project state. Update it whenever a release ships, a major item
is resolved, or the seed backlog is exhausted.

Release snapshot checked: **2026-11-23 UTC**.

---

## 1. Current status

| Aspect | State |
|---|---|
| Latest GitHub release / tag | [`v0.3.4`](https://github.com/eiei114/pi-extension-template/releases/tag/v0.3.4) (2026-11-07 UTC) |
| Root `package.json` version | `0.3.1` (private template source; retained for generated scaffold projects) |
| `create-pi-extension` on npm | **Published** — npm `latest` is `0.3.4`, matching the [CLI workspace manifest](packages/create-pi-extension/package.json). |
| Legacy `pi-extension-template` on npm | `0.1.6` is still available and tagged `latest`, but is **deprecated**. The npm deprecation message recommends `bunx create-pi-extension`. |
| CI (`.github/workflows/ci.yml`) | Green on `main`. Runs typecheck, `sync:template`, tests, `smoke:pi`, `review:guardrails`, `pack:check`, and template-sync assertions. |
| Pi SDK alignment | Examples are pinned to Pi **1.8.0** (`@earendil-works/*` devDeps at `1.8.0`). `ctx.hasUI` guards, lifecycle events, and TUI custom entries verified against the actual host. |
| Example coverage | Extension (`hello`, typed tool, TUI dashboard, skill-bridge, package-layout), Agent Skill, prompt template, theme (all 51 tokens), plus entrypoint-shape checks. |
| Tests | `greeting`, `format-table`, `config-contract`, `error-contract`, `create-pi-extension` CLI scaffold (unscoped + scoped), `smoke` (theme tokens, manifest entries, workflow shape, stale-doc guard), runtime entrypoint shapes, package contents, `review-guardrails`, `sync-template`. |

### 1.1 What is healthy

- **CI is reliable and fast** (~30 s). Template-sync assertions prevent the
  bundled CLI template from drifting from repository source.
- **Dependabot** keeps `@earendil-works/*` and `typebox` current via a weekly
  multi-ecosystem group; PRs merge cleanly because examples track the latest
  patterns.
- **Examples use the pinned Pi SDK 1.8.0**, the current dev/test pin set by
  [PR #174](https://github.com/eiei114/pi-extension-template/pull/174). CI
  typechecks the examples and runs an offline Pi smoke test, not interactive
  end-to-end tests (see §1.2). Earlier work added entrypoint runtime-shape
  checks (PR #117) and package-content checks (PR #118); PR #141 prepared the
  0.3.4 release for the earlier 1.5.0 compatibility baseline, and PR #119
  updated the SDK to the earlier 0.99.1 baseline.
- **Release plumbing is well-documented** (`docs/release.md`,
  `docs/publish-rerun-rollout.md`, `auto-release.yml` → `publish.yml` handoff).
- **Publish workflow races fixed** — concurrent publish runs are serialized (PR #98).
- **Onboarding docs accurate** — README and npm badges point at live
  `create-pi-extension` (DOT-1539); stale follow-up references removed
  (DOT-1218); CHANGELOG structure reconciled (DOT-1693).

### 1.2 What is at risk

- **Onboarding confusion** — the deprecated `pi-extension-template@0.1.6`
  remains available on npm. Direct new users to `bunx create-pi-extension`;
  the npm deprecation does not affect use of this repository as a GitHub Template.
- **Runtime coverage is still partial** — entrypoint shape checks catch export
  regressions without launching Pi. CI also runs [`smoke:pi`](scripts/pi-sdk-smoke.mjs),
  which launches the pinned Pi CLI in offline RPC mode and checks extension
  startup and the extension-handled `?template` response without model inference.
  This does not validate every example or cover interactive or model-backed
  end-to-end flows.
- **Release snapshot drift** — the published CLI and the private template source are versioned separately. Check the GitHub release, npm `latest`, and both manifests when updating this snapshot.

---

## 2. Project purpose & priorities

`pi-extension-template` is the **onboarding template** for the Pi package
ecosystem. Its job is to make a new contributor productive in minutes:

1. `bunx create-pi-extension my-pi-package` → working, CI-green Pi package.
2. Copy-pasteable examples for every Pi resource type (extension, skill, prompt,
   theme) that match the *current* Pi SDK.
3. A trustworthy, reproducible publish path (npm Trusted Publishing).

**Priorities (in order):**

1. **Keep onboarding docs accurate** — README badges and install paths must
   reference the live `create-pi-extension` npm package, not the legacy root
   name.
2. **Keep examples correct** against the latest Pi SDK (the template's core
   value proposition is "examples that compile and run today").
3. **Keep the scaffold CLI ergonomic** (interactive defaults, scoped names,
   non-interactive mode for CI).
4. **Minimal, intentional docs** (Pi OSS minimal-docs policy: `docs/` is
   optional, bootstrap docs get cleaned up after generation).
5. **Low-risk maintenance hygiene** (changelog accuracy, dependency grouping,
   stale-reference cleanup).

---

## 3. Short-term goals (next 1–2 releases)

### CLI ergonomics and broader scaffold validation

Goal: make the CLI usable non-interactively and extend verification without
sacrificing the minimal template surface.

- **Completed (S-08, [PR #144](https://github.com/eiei114/pi-extension-template/pull/144)):** `create-pi-extension --yes my-pkg` scaffolds without prompts using a positional package name; `create-pi-extension --version` prints the CLI version.
- **Completed (S-07):** Consolidated GitHub Template setup and repository settings into the [template setup checklist](docs/template-checklist.md). The standalone TypeScript guide remains outside this consolidation.
- **Completed (S-09):** Dependabot groups Pi SDK updates in `pi-sdk` and handles GitHub Actions updates separately (see the S-09 evidence below).
- Extend runtime validation beyond entrypoint shape checks and offline RPC smoke
  to cover more examples and interactive or end-to-end flows.

---

## 4. Known technical debt

| ID | Item | Severity | Ownership | Notes |
|---|---|---|---|---|
| TD-01 | ~~`create-pi-extension` not on npm~~ — **resolved** for `0.1.8` / `0.2.x` publishes; keep `publish.yml` diagnostics for first-time forks | ~~Blocker~~ Closed (this repo) | **Human** for new forks | README + `publish.yml` now distinguish unregistered package vs already-published skip. |
| TD-02 | ~~Deprecate the legacy `pi-extension-template` npm package~~ — **resolved** (DOT-714) | ~~High~~ Closed | **Human** (npm ownership) | `0.1.6` remains available on npm with the deprecation message `Use: bunx create-pi-extension`. |
| TD-03 | Broader Pi runtime validation of examples remains open | Medium | AI | Export-shape checks validate entrypoints; the [offline RPC smoke](scripts/pi-sdk-smoke.mjs) checks selected behavior in the real Pi host without model inference. Full example coverage and interactive or model-backed end-to-end validation remain open (see §3). |
| TD-04 | ~~`CHANGELOG.md` has duplicate headers / undated versions~~ — **resolved** (DOT-1693) | ~~Low~~ Closed | AI | All shipped versions now have ISO dates; `Unreleased` holds only pending work. |
| TD-05 | ~~Docs reference resolved follow-up placeholders~~ — **resolved** (DOT-1218) | ~~Low~~ Closed | AI | Regression test in `tests/smoke.test.mjs` guards against reintroduction. |
| TD-06 | ~~GitHub Template and repository settings docs labeled delete-or-merge but still standalone~~ — **resolved** (DOT-4097) | ~~Low~~ Closed | AI | Consolidated in the setup checklist. The separate TypeScript guide remains optional. |
| TD-07 | Root `package.json` `author` is still the `YOUR_NAME` placeholder | Low | AI | Cosmetic; template source only. Tracked here only — not a bounded seed (the one-field change is <30 min). |
| TD-08 | ~~CLI manifest metadata needed normalization~~ — **fixed** (DOT-3730) | ~~Low~~ Closed | AI | `npm pkg fix` normalized the CLI workspace's `bin` path and `repository.url`. Whether the publish warning stopped recurring is unverified. |

> **Human-owned areas** (per project policy): release/publish, npm ownership,
> secrets, billing, permissions. AI agents must not perform these; flag them
> and stop.

---

## 5. Maintenance seed backlog

Each seed is intentionally bounded to **30–90 minutes** so the weekly planner
can promote one into a backlog issue. Promote in roughly the listed order;
earlier seeds unblock or de-risk later ones. When a seed is completed, strike
it through and move the detail into the relevant release section above.

| Seed | Title | Estimate | Depends on | Why needed |
|---|---|---|---|---|
| **S-01** ✅ | ~~Add `ROADMAP.md` to the repository~~ — done (PR #63, DOT-858) | — | — | — |
| **S-02** ✅ | ~~Diagnose + clarify `publish.yml` `E404` failure~~ — done (DOT-1228, DOT-1744) | ~60 min | — | — |
| **S-03** ✅ | ~~Hardening: README must not advertise a 404 npm package~~ — done (DOT-1539) | ~30 min | — | — |
| **S-04** ✅ | ~~Reconcile `CHANGELOG.md` (dates, no dup headers)~~ — done (DOT-1693, PR #105) | ~45 min | — | — |
| **S-05** ✅ | ~~Remove stale follow-up issue references from docs~~ — done (DOT-1218) | ~30 min | — | — |
| **S-06** ✅ | ~~Add extension entrypoint shape assertion test~~ — done (PR #117) | — | — | Runtime shape checks catch export regressions before scaffolding. |
| **S-07** ✅ | ~~Consolidate bootstrap docs (minimal-docs policy)~~ — done (DOT-4097) | ~75 min | — | Both setup paths now lead to one checklist. |
| **S-08** ✅ | ~~Non-interactive flags for `create-pi-extension` CLI~~ — done ([PR #144](https://github.com/eiei114/pi-extension-template/pull/144)) | ~90 min | — | Use `--yes` with a positional package name for scripted scaffolding; use `--version` to print the CLI version. |
| **S-09** ✅ | ~~Group `@earendil-works/*` Dependabot updates~~ — done (DOT-4098) | ~30 min | — | Pi SDK bumps use a dedicated npm group; Actions updates are separate. |
| **S-10** ✅ | ~~Normalize the CLI workspace manifest with `npm pkg fix`~~ — done (DOT-3730) | ~30 min | — | Prevents silent auto-correction of these fields (TD-08). |

### Seed detail + acceptance criteria

**S-01 — Add `ROADMAP.md`** ✅
- [x] `ROADMAP.md` exists at repo root and is linked from `README.md` (Docs section).
- [x] `npm run ci` passes; `scaffold/package-readme.md` cross-link considered.
- [x] Status snapshot, priorities, and ≥3 seeds with acceptance criteria present.
- *Status: ✅ complete — `ROADMAP.md` added and linked from `README.md` in PR #63 (DOT-858).*

**S-02 — Diagnose + clarify `publish.yml` `E404` failure** ✅
- [x] `publish.yml` distinguishes "package name not registered on npm" from "version already published" and prints an actionable message for the former.
- [x] `docs/release.md` gains a "First publish / Trusted Publisher not configured" troubleshooting subsection.
- [x] CI still green. (Does **not** perform the publish — that is human-owned.)
- *Status: ✅ complete — publish diagnostics and release troubleshooting shipped in PR #73 (DOT-1228); ROADMAP reconciliation and doc regression guard in DOT-1744.*

**S-03 — README must not advertise a 404 npm package** ✅
- [x] npm badge + Quick start point at the live `create-pi-extension` package on npm.
- [x] No install/quick-start command advertises the legacy `pi-extension-template` npm name.
- [x] `npm run ci` passes.
- *Status: ✅ complete — README install paths use `create-pi-extension@latest`, root `package.json` is marked `private`, and sync tests guard npm badge targets (DOT-1539).*

**S-04 — Reconcile `CHANGELOG.md`** ✅
- [x] Every `[x.y.z]` header that shipped has a real ISO date.
- [x] No duplicate `### Changed` blocks under `Unreleased`; released items under their version headers.
- [x] `npm run ci` passes.
- *Status: ✅ complete — CHANGELOG structure reconciled in PR #105 (DOT-1693).*

**S-05 — Remove stale follow-up issue references from docs** ✅
- [x] `grep -rn "DOT-710\|05-implement-create-pi-extension-cli\|follow-up issue \`[0-9]" docs/` returns nothing stale.
- [x] Cross-links point to current docs or are removed.
- [x] `npm run ci` passes.
- *Status: ✅ complete — stale DOT-710 reference removed from `docs/template-sync.md`; regression test added in `tests/smoke.test.mjs` (DOT-1218).*

**S-06 — Extension entrypoint shape assertion test** ✅
- [x] A test loads each `pi.extensions` entrypoint and asserts a function-valued default export, then invokes it with a proxy API object.
- [x] Test fails loudly if an entrypoint regresses; runs in CI.
- [x] `npm run ci` passes.
- *Status: ✅ complete — runtime entrypoint shape coverage added in PR #117.*

**S-07 — Consolidate bootstrap docs** ✅
- [x] GitHub Template and repository settings instructions consolidated in `docs/template-checklist.md`; both original pages removed.
- [x] README routes both setup paths to the checklist; no live links to the removed pages.
- [x] `npm run ci` passes (including `pack:check` file list).

**S-08 — Non-interactive CLI flags** ✅ ([PR #144](https://github.com/eiei114/pi-extension-template/pull/144))
- [x] `create-pi-extension --version` prints the CLI package version.
- [x] `create-pi-extension --yes my-pkg` scaffolds with defaults and no prompts. The package name is positional; `--name` is not supported.
- [x] CLI tests cover the version output and prompt-free scaffolding with `--yes`, including on a TTY.

**S-09 — Grouped Dependabot updates** ✅
- [x] [`.github/dependabot.yml`](.github/dependabot.yml) defines the dedicated npm group `pi-sdk` for `@earendil-works/*` and a separate `github-actions` ecosystem.
- [x] [Dependabot PR #142](https://github.com/eiei114/pi-extension-template/pull/142) shows four Pi SDK updates grouped in one PR. This is evidence of grouping, not of a merge.

**S-10 — Apply `npm pkg fix`** ✅
- [x] `npm pkg fix` is a no-op on `packages/create-pi-extension` `package.json`.
- [x] `npm run ci` passes.
- *Status: ✅ complete — `bin` and `repository.url` normalized in `packages/create-pi-extension/package.json` (DOT-3730).*
- Publish warning follow-up: no publish logs were checked for this snapshot, so warning clearance is not confirmed.

---

## 6. How the weekly planner uses this file

1. Read §1 (status) and §4 (debt) to confirm nothing changed since last week.
2. Pick the **first non-struck seed in §5** whose dependencies are met and
   whose ownership allows an AI run. Closed debt entries such as TD-02 do not
   need new seeds.
3. Promote it to a backlog issue scoped to the listed acceptance criteria.
4. When the seed's PR merges, strike the row here and record it under the
   target release in §3.

## 7. Conventions

- **Dependency pins:** every root `devDependency` is an exact pin — the
  `@earendil-works/*` SDK set, `typebox`, `@types/node` and `typescript`. A
  scaffolded project must install and typecheck identically today and next
  week ("examples that compile and run today"), so nothing floats: `latest`
  or caret ranges would let TypeBox majors or typecheck behavior change
  between two installs on the same day (`pi-oss-version-bump-rules`: pin when
  reproducibility matters). `scripts/sync-template.ts` fails when a bundled
  `@earendil-works/*` devDependency disagrees with the root pin, so a
  root-only bump cannot publish a stale bundle. Dependabot owns routine
  bumps; run `npm run sync:template` in the same PR. `peerDependencies` stay
  `"*"` — scaffolded packages consume the host's SDK, the exact pins are
  dev/test only.
- **Versioning:** `packages/create-pi-extension/package.json` is the published
  CLI version and release source. The private root version belongs to generated
  template projects and is not bumped for a CLI release. Bump the workspace via
  `npm version <patch|minor|major> --workspace create-pi-extension
  --no-git-tag-version`; `auto-release.yml` tags and dispatches `publish.yml`.
- **Changelog:** keep `Unreleased` for unreleased work; date every released
  header.
- **Docs:** follow the Pi OSS minimal-docs policy — `docs/` is optional and
  bootstrap docs are delete-or-merge after setup.
- **Publish:** npm Trusted Publishing only. Never add `NPM_TOKEN`. Publish
  actions are human-owned.
