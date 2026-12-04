import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { POST_SETUP_LOCKFILE } from "../packages/create-pi-extension/src/scaffold.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const TEMPLATE_ROOT = join(ROOT, "packages", "create-pi-extension", "template");
const CLI_PACKAGE_JSON = join(ROOT, "packages", "create-pi-extension", "package.json");
const ROOT_PACKAGE_JSON = join(ROOT, "package.json");
const ROOT_PACKAGE_LOCK = join(ROOT, "package-lock.json");
const ROOT_README = join(ROOT, "README.md");

const STANDARD_BADGES = [
  "Join dotfield.xyz on Discord",
  "CI",
  "Publish",
  "npm version",
  "npm downloads",
  "License: MIT",
  "Pi package",
  "Trusted Publishing",
];

const PUBLISHED_CLI_PACKAGE = "create-pi-extension";
const LEGACY_NPM_PACKAGE = "pi-extension-template";

const STANDARD_HEADINGS = [
  "## What this is",
  "## Features",
  "## Install",
  "## Quick start",
  "## Package contents",
  "## Development",
  "## Release",
  "## Docs",
  "## Security",
  "## Links",
  "## License",
];

function templatePath(...segments) {
  return join(TEMPLATE_ROOT, ...segments);
}

// Lockfiles a generated project can actually commit: the bundle ships none of them today,
// so `runPostSetup` decides the route. Keep in sync with scripts/sync-template.ts.
const BUNDLE_LOCKFILES = ["package-lock.json", "bun.lock", "bun.lockb"];

function availableLockfiles() {
  const lockfiles = new Set(BUNDLE_LOCKFILES.filter((name) => existsSync(templatePath(name))));
  lockfiles.add(POST_SETUP_LOCKFILE);
  return lockfiles;
}

function gitignoredNames(gitignore) {
  return gitignore
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => line.replace(/^\/+|\/+$/g, ""));
}

test("synced template contains expected scaffold files", () => {
  for (const relativePath of [
    "package.json",
    "README.md",
    "extensions/index.ts",
    "docs/examples.md",
    ".github/workflows/ci.yml",
  ]) {
    assert.ok(existsSync(templatePath(relativePath)), `missing ${relativePath}`);
  }
});

test("synced template excludes monorepo paths", () => {
  assert.equal(existsSync(templatePath("packages")), false);
  assert.equal(existsSync(templatePath(".git")), false);
  assert.equal(existsSync(templatePath("package-lock.json")), false);
  assert.equal(existsSync(templatePath("ROADMAP.md")), false);
  for (const path of [
    "docs/github-template.md",
    "docs/repository-settings.md",
    "docs/template-sync.md",
    "docs/typescript.md",
    "scripts/sync-template.ts",
    "tests/create-pi-extension-cli.test.mjs",
    "tests/sync-template.test.mjs",
  ]) {
    assert.equal(existsSync(templatePath(path)), false, `CLI template must omit bootstrap-only ${path}`);
  }
});

test("synced template test script only references files that exist", () => {
  const templatePackageJson = JSON.parse(readFileSync(templatePath("package.json"), "utf8"));
  const [, ...testArgs] = templatePackageJson.scripts.test.split(/\s+/).filter(Boolean);
  const testFiles = testArgs.filter((arg) => arg.startsWith("tests/"));

  assert.ok(testFiles.length > 0, "template test script must still run the package test suite");
  for (const testFile of testFiles) {
    assert.ok(existsSync(templatePath(testFile)), `template test script references missing ${testFile}`);
  }
  assert.equal(
    existsSync(templatePath("tests/create-pi-extension-cli.test.mjs")),
    false,
    "scaffolded packages must not run the create-pi-extension CLI suite",
  );
});

test("template publishes every file the scaffold README links", () => {
  const templatePackageJson = JSON.parse(readFileSync(templatePath("package.json"), "utf8"));
  const scaffoldReadme = readFileSync(templatePath("README.md"), "utf8");
  const published = templatePackageJson.files.map((entry) => entry.replace(/^\.\//, ""));
  const isPublished = (target) =>
    published.some(
      (entry) => entry === target || (entry.endsWith("/") && target.startsWith(entry)),
    );

  for (const [, link] of scaffoldReadme.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
    const target = link.split("#", 1)[0].trim();
    if (!target || /^(?:https?:|mailto:|npm:)/.test(target) || target.startsWith("../")) continue;
    assert.ok(
      isPublished(target),
      `template files must include ${target} because the scaffold README links it`,
    );
  }
});

test("synced template package.json is standalone", () => {
  const templatePackageJson = JSON.parse(readFileSync(templatePath("package.json"), "utf8"));
  assert.equal(templatePackageJson.workspaces, undefined);
  assert.equal(templatePackageJson.scripts?.["sync:template"], undefined);
  assert.equal(templatePackageJson.scripts?.["sync:template:check"], undefined);
  assert.equal(templatePackageJson.name, "pi-extension-template");
  assert.equal(templatePackageJson.scripts?.["pack:check"], "npm pack --dry-run");
  assert.equal(templatePackageJson.scripts?.["review:guardrails"], "node scripts/check-review-guardrails.mjs");
  assert.match(templatePackageJson.scripts?.ci, /npm run review:guardrails/);
});

test("bundled CI workflow installs from the lockfile the scaffold actually writes", () => {
  const workflow = readFileSync(templatePath(".github", "workflows", "ci.yml"), "utf8");
  const available = availableLockfiles();
  const ignored = gitignoredNames(readFileSync(templatePath(".gitignore"), "utf8"));

  const installsFromNpmLockfile = /^\s*-\s*run:\s*npm ci\s*$/m.test(workflow);
  const installsFromBunLockfile = /^\s*-\s*run:\s*bun install\b.*--frozen-lockfile/m.test(workflow);
  const requestsNpmCache = /^\s*cache:\s*["']?npm\b/m.test(workflow);

  assert.ok(
    installsFromNpmLockfile || installsFromBunLockfile,
    "bundled CI must install from a lockfile so a clean cache still reproduces the dependency tree",
  );

  // `actions/setup-node` fails outright when `cache: npm` has no npm lockfile to hash, and
  // `npm ci` refuses to run without one, so each install step needs a committable lockfile.
  const requirements = [
    { step: "npm ci", when: installsFromNpmLockfile, lockfiles: ["package-lock.json"] },
    { step: "cache: npm", when: requestsNpmCache, lockfiles: ["package-lock.json"] },
    { step: "bun install --frozen-lockfile", when: installsFromBunLockfile, lockfiles: ["bun.lock", "bun.lockb"] },
  ];

  for (const { step, when, lockfiles } of requirements) {
    if (!when) continue;
    assert.ok(
      lockfiles.some((name) => available.has(name)),
      `bundled CI step \`${step}\` needs ${lockfiles.join(" or ")}, but the bundle ships none of them and post-setup writes ${POST_SETUP_LOCKFILE}`,
    );
    assert.ok(
      lockfiles.some((name) => !ignored.includes(name)),
      `bundled .gitignore must not exclude every lockfile \`${step}\` reads (${lockfiles.join(", ")})`,
    );
  }
});

test("synced template README comes from scaffold source", () => {
  const scaffoldReadme = readFileSync(join(ROOT, "scaffold", "package-readme.md"), "utf8");
  const templateReadme = readFileSync(templatePath("README.md"), "utf8");
  assert.equal(templateReadme, scaffoldReadme);
  assert.match(templateReadme, /PACKAGE_DISPLAY_NAME/);
  assert.doesNotMatch(templateReadme, /bunx create-pi-extension/);
  assert.match(templateReadme, /PACKAGE_NAME@PACKAGE_VERSION/);
});

test("repository README advertises the live npm CLI package", () => {
  const readme = readFileSync(ROOT_README, "utf8");

  assert.match(readme, new RegExp(String.raw`img\.shields\.io/npm/v/${PUBLISHED_CLI_PACKAGE}`));
  assert.match(readme, new RegExp(String.raw`img\.shields\.io/npm/dm/${PUBLISHED_CLI_PACKAGE}`));
  assert.match(readme, /## Links[\s\S]*?npmjs\.com\/package\/create-pi-extension/);
  assert.doesNotMatch(
    readme.match(/## Links[\s\S]*?(?=\n## |$)/)?.[0] ?? "",
    new RegExp(`npmjs\.com/package/${LEGACY_NPM_PACKAGE}`),
  );
  assert.match(readme, /bunx create-pi-extension@latest/);

  for (const heading of ["## Install", "## Quick start"]) {
    const start = readme.indexOf(heading);
    assert.ok(start >= 0, `${heading} missing`);
    const end = readme.indexOf("\n## ", start + 1);
    const section = end === -1 ? readme.slice(start) : readme.slice(start, end);

    for (const [, command] of section.matchAll(/`([^`]+)`/g)) {
      if (!/(?:bunx|npm install|pi install)/.test(command)) continue;
      assert.doesNotMatch(
        command,
        new RegExp(LEGACY_NPM_PACKAGE),
        `${heading} install command must not advertise the legacy npm package: ${command}`,
      );
      if (/bunx create-pi/.test(command)) {
        assert.match(command, new RegExp(PUBLISHED_CLI_PACKAGE));
      }
    }
  }
});

test("repository and scaffold READMEs keep the standard public contract", () => {
  for (const readmePath of [ROOT_README, join(ROOT, "scaffold", "package-readme.md")]) {
    const readme = readFileSync(readmePath, "utf8");

    for (const badge of STANDARD_BADGES) {
      assert.ok(readme.includes(`[![${badge}]`), `${badge} badge missing in ${readmePath}`);
    }

    const headings = [...readme.matchAll(/^##[ \t]+.*$/gm)].map(([heading]) => heading);
    let previousIndex = -1;
    for (const heading of STANDARD_HEADINGS) {
      const headingIndex = headings.indexOf(heading);
      assert.ok(headingIndex > previousIndex, `${heading} missing or out of order in ${readmePath}`);
      previousIndex = headingIndex;
    }

    assert.match(readme, /buymeacoffee\.com\/ekawano114m/);
  }
});

test("published CLI version stays independent of the private template source version", () => {
  const rootPackageJson = JSON.parse(readFileSync(ROOT_PACKAGE_JSON, "utf8"));
  const cliPackageJson = JSON.parse(readFileSync(CLI_PACKAGE_JSON, "utf8"));
  const packageLock = JSON.parse(readFileSync(ROOT_PACKAGE_LOCK, "utf8"));
  assert.equal(cliPackageJson.name, "create-pi-extension");
  assert.equal(packageLock.version, rootPackageJson.version);
  assert.equal(packageLock.packages?.[""]?.version, rootPackageJson.version);
  assert.equal(packageLock.packages?.["packages/create-pi-extension"]?.version, cliPackageJson.version);
  assert.equal(JSON.parse(readFileSync(templatePath("package.json"), "utf8")).version, rootPackageJson.version);
});
