# Template Sync Checklist

`create-pi-extension` CLI を publish する前に、テンプレートソース（このリポジトリルート）と CLI にバンドルされるテンプレートが一致していることを確認するためのチェックリスト。

## Before sync

- [ ] `docs/examples.md` が現在の extension / skill / prompt / theme の example を正しく説明している
- [ ] 新しく追加したファイルが `sync-template.ts` の exclude リストで除外されていない
- [ ] 削除したファイルが `sync-template.ts` の exclude リストから削除されている
- [ ] 新規 resource type（extension, skill, prompt, theme）を追加した場合、`docs/examples.md` に例を追記した
- [ ] `scaffold/package-readme.md` に新しい resource type の記述が反映されている（該当する場合）

## Run sync

- [ ] `bun run sync:template` を実行して `packages/create-pi-extension/template/` を再生成する
- [ ] 生成されたファイル数が期待通りであることを確認する（目安: 56 ファイル。`ROADMAP.md`、`scripts/sync-template.ts`、CLI・sync 用の repository-only テストは除外）

## Verify synced template

- [ ] `packages/create-pi-extension/template/` に必要なファイルがすべて含まれている
  - [ ] `package.json`（workspaces 削除・sync:template script 削除済み）
  - [ ] `README.md`（scaffold/package-readme.md の内容）
  - [ ] `extensions/hello.ts`, `extensions/index.ts`, `extensions/tui-dashboard.ts`, `extensions/skill-bridge/`, `extensions/package-layout/`
  - [ ] `skills/example-skill/SKILL.md`
  - [ ] `prompts/example.md`
  - [ ] `themes/example-theme.json`
  - [ ] `docs/examples.md`
  - [ ] `.github/workflows/ci.yml` と `.github/workflows/publish.yml`
- [ ] 除外されるべきディレクトリが含まれていないこと
  - [ ] `packages/` がない
  - [ ] `.git/` がない
  - [ ] `node_modules/` がない
  - [ ] `package-lock.json` がない（バンドルには含めない。生成先の npm lockfile は CLI の post-setup が `npm install` で書き、`npm ci` を使う生成先 CI がそれを読む）

## Verify template package.json

- [ ] `workspaces` フィールドが削除されている
- [ ] `scripts.ci` が `"npm run typecheck && npm test && npm run smoke:pi && npm run review:guardrails && npm run pack:check"` になっている
- [ ] `scripts["sync:template"]` と `scripts["sync:template:check"]` が削除されている
- [ ] `scripts["pack:check"]` が `"npm pack --dry-run"` になっている
- [ ] バンドル済みテンプレートの `version` が root `package.json` と一致している（CLI workspace の公開バージョンとは独立）

## CI check

以下はテンプレートのリポジトリルート（生成されたプロジェクトではない）で実行する。

- [ ] `npm run typecheck` が通る
- [ ] `npm test` が通る（リポジトリルート専用の CLI テスト `tests/create-pi-extension-cli.test.mjs` を含む）
- [ ] `npm run sync:template:check` でバンドル済みテンプレートを再生成し、リポジトリルート専用の `tests/sync-template.test.mjs` が通る

CLI テストと同期テストは生成されたプロジェクトに含まれない。次のセクションの `npm run ci` は、生成されたプロジェクトのルートで実行する別の確認。

## CLI scaffold test（オプションだが推奨）

- [ ] 一時ディレクトリで `node packages/create-pi-extension/src/cli.mjs test-refresh-pkg` を実行する
- [ ] 生成されたプロジェクトで `npm run ci` が通る
- [ ] `pi -e .` が extension をロードできる（Pi が利用可能な環境で）

## Before publish

- [ ] [`docs/publish-local-validation.md`](publish-local-validation.md) の手順（`npm ci`、`npm run ci`、tarball 確認）が通る
- [ ] CHANGELOG.md に新しいバージョンのリリースノートを追記した
- [ ] 既存の issue / PR と競合していないことを確認した
- [ ] `docs/release.md` の手順に従って publish する準備ができている

## Post-publish

- [ ] `npm view create-pi-extension` で新しいバージョンが反映されていることを確認する
- [ ] 新しいバージョンの CLI で scaffold して動作確認する
