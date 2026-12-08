import { execFileSync, execSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { getRepositoryMetadata } from "./utils.mjs";

const PACKAGE_ROOT = fileURLToPath(new URL("..", import.meta.url));
const TEMPLATE_ROOT = join(PACKAGE_ROOT, "template");

// `your-name` is the former unresolved-owner fallback. Match it only as a whole GitHub
// owner token, so a package or repo named `your-name-tools` still scaffolds.
const PLACEHOLDER_PATTERN =
  /PACKAGE_NAME|PACKAGE_DISPLAY_NAME|PACKAGE_VERSION|OWNER\/REPO|YOUR_NAME|(?<![\w.-])your-name(?![\w.-])|\bOWNER\b|\bREPO\b/;

export const BOOTSTRAP_DOC_PATHS = [
  "docs/github-template.md",
  "docs/repository-settings.md",
  "docs/template-sync.md",
  "docs/typescript.md",
];

export function resolveTemplateRoot() {
  if (!existsSync(TEMPLATE_ROOT)) {
    throw new Error(
      "Bundled template is missing. Run `bun run sync:template` from the pi-extension-template repository root.",
    );
  }
  return TEMPLATE_ROOT;
}

function copyDirectory(source, destination) {
  mkdirSync(destination, { recursive: true });
  for (const entry of readdirSync(source, { withFileTypes: true })) {
    const sourcePath = join(source, entry.name);
    const destinationPath = join(destination, entry.name);
    if (entry.isDirectory()) {
      copyDirectory(sourcePath, destinationPath);
      continue;
    }
    if (entry.isFile()) {
      mkdirSync(dirname(destinationPath), { recursive: true });
      copyFileSync(sourcePath, destinationPath);
    }
  }
}

function isTextFile(filePath) {
  try {
    const buffer = readFileSync(filePath);
    return !buffer.includes(0);
  } catch {
    return false;
  }
}

function applyTextReplacements(content, replacements, licenseYear) {
  // Match the same actual placeholder tokens the validator checks. Replacing
  // bare REPO substrings corrupts identifiers such as REPOSITORY_ONLY_PATHS.
  // One pass also prevents replacement values from being interpreted as tokens.
  const values = new Map(replacements);
  let next = content.replace(new RegExp(PLACEHOLDER_PATTERN.source, "g"), (token) => values.get(token) ?? token);
  next = next.replace(/Copyright \(c\) \d{4}/g, `Copyright (c) ${licenseYear}`);
  return next;
}

function walkFiles(directory, visitor) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const entryPath = join(directory, entry.name);
    if (entry.isDirectory()) {
      walkFiles(entryPath, visitor);
      continue;
    }
    if (entry.isFile()) {
      visitor(entryPath);
    }
  }
}

function patchPackageJson(packageJsonPath, options) {
  const repository = getRepositoryMetadata(options.ownerRepo);
  const packageJson = JSON.parse(readFileSync(packageJsonPath, "utf8"));

  packageJson.name = options.packageName;
  packageJson.description = options.description;
  packageJson.author = options.author;
  packageJson.repository = {
    type: "git",
    url: repository.url,
  };
  packageJson.bugs = {
    url: repository.bugsUrl,
  };
  packageJson.homepage = repository.homepage;
  // The template source stays private, but a scaffolded project must be publishable
  // like its generated README's Release section promises.
  delete packageJson.private;

  if (packageJson.scripts && typeof packageJson.scripts === "object") {
    const scripts = { ...packageJson.scripts };
    delete scripts["sync:template"];
    delete scripts["sync:template:check"];
    scripts.ci = "npm run typecheck && npm test && npm run smoke:pi && npm run review:guardrails && npm run pack:check";
    scripts["pack:check"] = "npm pack --dry-run";
    packageJson.scripts = scripts;
  }

  writeFileSync(packageJsonPath, `${JSON.stringify(packageJson, null, 2)}\n`);
}

export function assertNoPlaceholders(outputDir) {
  const offenders = [];
  walkFiles(outputDir, (filePath) => {
    if (!isTextFile(filePath)) {
      return;
    }
    const content = readFileSync(filePath, "utf8");
    if (PLACEHOLDER_PATTERN.test(content)) {
      offenders.push(filePath);
    }
  });

  if (offenders.length > 0) {
    throw new Error(`Unreplaced template placeholders remain:\n${offenders.join("\n")}`);
  }
}

export function scaffoldProject(outputDir, options) {
  const templateRoot = resolveTemplateRoot();
  assertOutputDirectoryAvailable(outputDir);

  copyDirectory(templateRoot, outputDir);

  const repository = getRepositoryMetadata(options.ownerRepo);
  const templatePackageJson = JSON.parse(readFileSync(join(templateRoot, "package.json"), "utf8"));
  const replacements = [
    ["OWNER/REPO", `${repository.owner}/${repository.repo}`],
    ["PACKAGE_NAME", options.packageName],
    ["PACKAGE_DISPLAY_NAME", options.displayName],
    ["PACKAGE_VERSION", templatePackageJson.version],
    ["YOUR_NAME", options.author],
    ["OWNER", repository.owner],
    ["REPO", repository.repo],
  ];

  walkFiles(outputDir, (filePath) => {
    if (!isTextFile(filePath)) {
      return;
    }
    const original = readFileSync(filePath, "utf8");
    const replaced = applyTextReplacements(original, replacements, options.licenseYear);
    if (replaced !== original) {
      writeFileSync(filePath, replaced);
    }
  });

  patchPackageJson(join(outputDir, "package.json"), options);
  assertNoPlaceholders(outputDir);
}

export function cleanupBootstrapDocs(outputDir) {
  const removed = [];
  for (const relativePath of BOOTSTRAP_DOC_PATHS) {
    const filePath = join(outputDir, relativePath);
    if (existsSync(filePath)) {
      rmSync(filePath);
      removed.push(relativePath);
    }
  }
  return removed;
}

// The bundled `.github/workflows/ci.yml` installs with `npm ci` behind `cache: npm`, so
// post-setup has to leave the generated project with the matching lockfile. `bun install`
// writes only `bun.lock`, which makes the first CI run fail on a clean cache.
// tests/sync-template.test.mjs keeps this route and the bundled workflow in agreement.
export const POST_SETUP_LOCKFILE = "package-lock.json";

// By the time post-setup runs, the template is already copied and the bootstrap docs
// are already gone, so a failure must name the step and say what to do with the
// half-built directory instead of surfacing a bare `spawnSync git ENOENT`.
function describePostSetupError(step, tool, error) {
  if (error?.code === "ENOENT") {
    return `Post-setup step \`${step}\` failed: ${tool} is not on PATH (${error.code}).`;
  }
  if (typeof error?.status === "number") {
    return `Post-setup step \`${step}\` failed with exit code ${error.status}.`;
  }
  return `Post-setup step \`${step}\` failed: ${error instanceof Error ? error.message : String(error)}`;
}

function postSetupRecoveryNote(outputDir) {
  return (
    `The project directory was kept at ${outputDir}.\n` +
    "To continue, fix the environment and run `git init` and `npm install` in that directory, " +
    `or delete ${outputDir} and re-run create-pi-extension.`
  );
}

export function runPostSetup(outputDir) {
  if (process.env.CREATE_PI_EXTENSION_SKIP_POST_SETUP === "1") {
    return;
  }

  try {
    execFileSync("git", ["init"], { cwd: outputDir, stdio: "inherit" });
  } catch (error) {
    throw new Error(`${describePostSetupError("git init", "git", error)}\n${postSetupRecoveryNote(outputDir)}`);
  }
  // `npm` on Windows is the `npm.cmd` shim, which `execFileSync` cannot spawn without
  // `shell: true`; Node deprecates passing args with a shell (DEP0190), and users saw
  // that warning on every scaffold. The command is a fixed literal, so `execSync` is
  // both safe and warning-free.
  try {
    execSync("npm install", { cwd: outputDir, stdio: "inherit" });
  } catch (error) {
    throw new Error(`${describePostSetupError("npm install", "npm", error)}\n${postSetupRecoveryNote(outputDir)}`);
  }
  // A user `.npmrc` can turn lockfile writing off, which would silently reintroduce the
  // clean-cache CI failure this route exists to prevent. Fail while the cause is local.
  if (!existsSync(join(outputDir, POST_SETUP_LOCKFILE))) {
    throw new Error(
      `Post-setup did not write ${POST_SETUP_LOCKFILE}, so the bundled CI workflow cannot run \`npm ci\`. Check your npm package-lock setting.\n${postSetupRecoveryNote(outputDir)}`,
    );
  }
}

function assertSafeOutputDirectoryName(directoryName) {
  if (typeof directoryName !== "string" || !directoryName) {
    throw new Error("Output directory name is required.");
  }
  if (
    directoryName !== directoryName.trim() ||
    directoryName === "." ||
    directoryName === ".." ||
    directoryName.includes("/") ||
    directoryName.includes("\\") ||
    directoryName.includes(":")
  ) {
    throw new Error(`Output directory must be a single relative directory name: ${directoryName}`);
  }
}

export function resolveOutputDirectory(cwd, directoryName) {
  assertSafeOutputDirectoryName(directoryName);
  const root = resolve(cwd);
  const outputDir = resolve(root, directoryName);
  const relativePath = relative(root, outputDir);
  if (!relativePath || relativePath === ".." || relativePath.startsWith(`..${sep}`) || isAbsolute(relativePath)) {
    throw new Error(`Output directory escapes current working directory: ${directoryName}`);
  }
  return outputDir;
}

export function assertOutputDirectoryAvailable(outputDir) {
  if (!existsSync(outputDir)) {
    return;
  }
  if (lstatSync(outputDir).isSymbolicLink()) {
    throw new Error(`Output path exists but is unsafe: ${outputDir}`);
  }
  if (!statSync(outputDir).isDirectory()) {
    throw new Error(`Output path exists but is not a directory: ${outputDir}`);
  }
  const entries = readdirSync(outputDir);
  if (entries.length > 0) {
    throw new Error(`Output directory already exists and is not empty: ${outputDir}`);
  }
}
