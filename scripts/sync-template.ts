import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");
const TEMPLATE_DEST = join(ROOT, "packages", "create-pi-extension", "template");

const TOP_LEVEL_EXCLUSIONS = new Set([
  "packages",
  "node_modules",
  ".git",
  "bun.lock",
  "bun.lockb",
  "scaffold",
  "package-lock.json",
  // Maintainer-only planning doc for pi-extension-template; not for scaffolded packages.
  "ROADMAP.md",
]);

const PACKAGE_README = join(ROOT, "scaffold", "package-readme.md");
const CLI_TEMPLATE_EXCLUSIONS = new Set([
  "docs/github-template.md",
  "docs/repository-settings.md",
  "docs/template-sync.md",
  "docs/typescript.md",
  // Repository-only tooling: scaffolded packages have no monorepo template to sync and no
  // CLI package to test, so shipping these tests makes `bun run ci` fail on the first run.
  "scripts/sync-template.ts",
  "tests/create-pi-extension-cli.test.mjs",
  "tests/sync-template.test.mjs",
]);

function shouldExclude(relativePath: string): boolean {
  const normalized = relativePath.replaceAll("\\", "/");
  if (normalized === "README.md") {
    return true;
  }
  if (CLI_TEMPLATE_EXCLUSIONS.has(normalized)) {
    return true;
  }

  const topLevel = normalized.split("/")[0];
  if (TOP_LEVEL_EXCLUSIONS.has(topLevel)) {
    return true;
  }

  return normalized.split("/").some((segment) => segment === "node_modules" || segment === ".git");
}

function copyDirectory(source: string, destination: string, relativePath = ""): void {
  for (const entry of readdirSync(source, { withFileTypes: true })) {
    const nextRelativePath = relativePath ? `${relativePath}/${entry.name}` : entry.name;
    if (shouldExclude(nextRelativePath)) {
      continue;
    }

    const sourcePath = join(source, entry.name);
    const destinationPath = join(destination, entry.name);

    if (entry.isDirectory()) {
      mkdirSync(destinationPath, { recursive: true });
      copyDirectory(sourcePath, destinationPath, nextRelativePath);
      continue;
    }

    if (!entry.isFile()) {
      continue;
    }

    mkdirSync(dirname(destinationPath), { recursive: true });
    copyFileSync(sourcePath, destinationPath);
  }
}

function standaloneTestScript(testScript: unknown): string | undefined {
  if (typeof testScript !== "string") {
    return undefined;
  }
  const [command, ...args] = testScript.split(/\s+/).filter(Boolean);
  // Keep only test files that exist in the synced template, so the generated project never
  // runs a repository-only suite (and never drifts when the root test list changes).
  const keptArgs = args.filter(
    (arg) => !arg.startsWith("tests/") || existsSync(join(TEMPLATE_DEST, arg)),
  );
  return [command, ...keptArgs].join(" ");
}

function stripMonorepoFields(packageJsonPath: string): void {
  const packageJson = JSON.parse(readFileSync(packageJsonPath, "utf8")) as Record<string, unknown>;
  delete packageJson.workspaces;
  if (packageJson.scripts && typeof packageJson.scripts === "object") {
    const scripts = { ...(packageJson.scripts as Record<string, string>) };
    delete scripts["sync:template"];
    delete scripts["sync:template:check"];
    // Remove monorepo-specific workspace references from CI and pack:check
    scripts.ci = "npm run typecheck && npm test && npm run smoke:pi && npm run review:guardrails && npm run pack:check";
    scripts["pack:check"] = "npm pack --dry-run";
    const testScript = standaloneTestScript(scripts.test);
    if (testScript) {
      scripts.test = testScript;
    }
    packageJson.scripts = scripts;
  }
  writeFileSync(packageJsonPath, `${JSON.stringify(packageJson, null, 2)}\n`);
}

// The published CLI must ship the same SDK pins the template develops against: a root-only
// bump (e.g. a Dependabot PR that never ran sync:template) would otherwise publish a bundle
// that silently pins an older SDK than the repository advertises.
export function assertBundledSdkPins(
  bundledPackageJsonPath: string,
  rootPackageJsonPath: string = join(ROOT, "package.json"),
): void {
  const rootDev = (JSON.parse(readFileSync(rootPackageJsonPath, "utf8")).devDependencies ??
    {}) as Record<string, string>;
  const bundledDev = (JSON.parse(readFileSync(bundledPackageJsonPath, "utf8")).devDependencies ??
    {}) as Record<string, string>;
  const sdkNames = new Set(
    [...Object.keys(rootDev), ...Object.keys(bundledDev)].filter((name) =>
      name.startsWith("@earendil-works/"),
    ),
  );
  for (const name of sdkNames) {
    if (rootDev[name] !== bundledDev[name]) {
      throw new Error(
        `Bundled template devDependency ${name} is ${bundledDev[name] ?? "(missing)"} but the root pins ${rootDev[name] ?? "(missing)"}; run \`npm run sync:template\` so the published CLI ships the root SDK pins.`,
      );
    }
  }
}

function main(): void {
  if (existsSync(TEMPLATE_DEST)) {
    rmSync(TEMPLATE_DEST, { recursive: true, force: true });
  }
  mkdirSync(TEMPLATE_DEST, { recursive: true });

  copyDirectory(ROOT, TEMPLATE_DEST);
  if (!existsSync(PACKAGE_README)) {
    throw new Error(`Missing scaffold README source: ${relative(ROOT, PACKAGE_README)}`);
  }
  copyFileSync(PACKAGE_README, join(TEMPLATE_DEST, "README.md"));
  stripMonorepoFields(join(TEMPLATE_DEST, "package.json"));
  assertBundledSdkPins(join(TEMPLATE_DEST, "package.json"));

  const fileCount = countFiles(TEMPLATE_DEST);
  console.log(
    `Synced template to ${relative(ROOT, TEMPLATE_DEST)} (${fileCount} files).`,
  );
}

function countFiles(directory: string): number {
  let count = 0;
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const entryPath = join(directory, entry.name);
    if (entry.isDirectory()) {
      count += countFiles(entryPath);
    } else if (entry.isFile()) {
      count += 1;
    }
  }
  return count;
}

// Only run the sync when executed directly; tests import assertBundledSdkPins.
if (import.meta.main) {
  main();
}
