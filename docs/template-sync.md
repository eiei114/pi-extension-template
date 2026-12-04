# Template sync for create-pi-extension

The `create-pi-extension` CLI package ships a generated copy of the **template source** (this repository root). Maintainers refresh that bundle before publishing the CLI.

## Command

From the repository root:

```bash
bun run sync:template
```

This writes to `packages/create-pi-extension/template/`. The directory is gitignored because it is generated output.

## What gets copied

[`scripts/sync-template.ts`](../scripts/sync-template.ts) is the source of truth
for what goes into the CLI bundle. It walks the repository directory and copies
regular files recursively; it does not use Git's tracked-file list or
`.gitignore` as a filter. Run sync from a clean checkout: unrelated local files
can be copied if they don't match an exclusion.

- **Top-level exclusions:** `packages/`, `scaffold/`, `node_modules/`, `.git/`,
  `package-lock.json`, `bun.lock`, `bun.lockb`, and the maintainer-only
  `ROADMAP.md`.
- **Nested exclusions:** `.git` and `node_modules` are also skipped at any depth.
- **Path-specific exclusions:** the script's `CLI_TEMPLATE_EXCLUSIONS` list
  skips specific repository-only docs, tooling, and tests, such as this page,
  `scripts/sync-template.ts`, and `tests/sync-template.test.mjs`.
- **README replacement:** sync skips the root `README.md` and copies
  `scaffold/package-readme.md` separately as the bundle's `README.md`.

These rules apply when building the bundle. Later, when the CLI creates a new
project from that bundle, it removes any bootstrap docs still present in the
generated project. That cleanup is separate from the sync exclusions.

## Lockfiles

The bundle ships no lockfile. This repository's `package-lock.json` resolves the
`packages/*` workspaces, so it does not describe a generated standalone package.
Instead, the CLI's post-setup runs `npm install` in the new project and writes a
`package-lock.json` there; that is the lockfile the bundled
`.github/workflows/ci.yml` installs from with `npm ci` behind `cache: npm`.
`tests/sync-template.test.mjs` fails if the bundled workflow's install step and
the lockfile post-setup writes stop agreeing, so changing either side needs the
other.

## Package versions

The generated template keeps the version in the root `package.json`. The published
CLI has its own version in `packages/create-pi-extension/package.json`; template
sync does not change it. The release workflows use the CLI workspace version.

## Template package.json cleanup

The synced `template/package.json` has monorepo-only fields removed (`workspaces`, `sync:template` script) so the bundled template stays a standalone Pi package.

## CI check

`npm run ci` runs typecheck, `sync:template`, the full test suite, `npm run smoke:pi`, `review:guardrails`, the `create-pi-extension` pack check, and `tests/sync-template.test.mjs`.
`npm run smoke:pi` is an offline RPC smoke check in the pinned Pi host; it does not cover interactive use or model-backed behavior.

## README link guard

`review:guardrails` fails when a scaffolded package's markdown links a path the
`create-pi-extension` tarball does not ship. It scans the pre-sync
[`scaffold/package-readme.md`](../scaffold/package-readme.md) as well as the synced
`template/README.md` and `template/docs/**`, comparing against `npm pack --dry-run --json`
rather than the hand-maintained `files` array, so a bad link names the file you edited
instead of surfacing later as a template sync mismatch.

## See also

- [`docs/template-sync-checklist.md`](template-sync-checklist.md) — maintainer checklist before publishing the CLI
- [`packages/create-pi-extension/`](../packages/create-pi-extension/) — scaffold CLI source
