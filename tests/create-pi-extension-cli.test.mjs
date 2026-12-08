import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import {
  assertNoPlaceholders,
  assertOutputDirectoryAvailable,
  BOOTSTRAP_DOC_PATHS,
  resolveOutputDirectory,
  scaffoldProject,
} from "../packages/create-pi-extension/src/scaffold.mjs";
import {
  formatOwnerSlug,
  getRepositoryMetadata,
  parsePackageArg,
  resolveOwnerSlug,
} from "../packages/create-pi-extension/src/utils.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const CLI = join(ROOT, "packages", "create-pi-extension", "src", "cli.mjs");
const FAKE_TTY_PRELOAD = pathToFileURL(
  join(ROOT, "tests", "fixtures", "fake-tty-preload.mjs"),
).href;
const FAKE_POST_SETUP_PRELOAD = pathToFileURL(
  join(ROOT, "tests", "fixtures", "fake-post-setup-preload.mjs"),
).href;
const CLI_VERSION = JSON.parse(
  readFileSync(join(ROOT, "packages", "create-pi-extension", "package.json"), "utf8"),
).version;

const FIXTURE_OPTIONS = {
  packageName: "fixture-pi-package",
  displayName: "fixture-pi-package",
  description: "Fixture Pi package",
  author: "Fixture Author",
  ownerRepo: "fixture-owner/fixture-pi-package",
  licenseYear: 2026,
};

// The scaffold resolves the GitHub owner from git config, so CLI runs must not
// depend on the host's real identity (or on CI having none). Stub a global config
// per run; individual tests override GIT_CONFIG_GLOBAL to exercise other identities.
const STUB_GIT_IDENTITY = "[user]\n\tname = Fixture Owner\n[github]\n\tuser = fixture-owner\n";

function writeGitConfig(cwd, name, contents) {
  const configPath = join(cwd, name);
  writeFileSync(configPath, contents, "utf8");
  return configPath;
}

function runCli(args, cwd, env = {}) {
  const cliEnv = {
    ...process.env,
    CREATE_PI_EXTENSION_SKIP_POST_SETUP: "1",
    CREATE_PI_EXTENSION_AUTHOR: "Test Author",
    GIT_CONFIG_GLOBAL: writeGitConfig(cwd, "test-gitconfig", STUB_GIT_IDENTITY),
    GIT_CONFIG_NOSYSTEM: "1",
    ...env,
  };
  if (!Object.hasOwn(env, "CREATE_PI_EXTENSION_YES")) {
    delete cliEnv.CREATE_PI_EXTENSION_YES;
  }

  return execFileSync(process.execPath, [CLI, ...(Array.isArray(args) ? args : [args])], {
    cwd,
    env: cliEnv,
    encoding: "utf8",
  });
}

function runCliOnTty(args, cwd, env = {}) {
  const cliEnv = {
    ...process.env,
    CREATE_PI_EXTENSION_SKIP_POST_SETUP: "1",
    CREATE_PI_EXTENSION_AUTHOR: "Test Author",
    GIT_CONFIG_GLOBAL: writeGitConfig(cwd, "test-gitconfig", STUB_GIT_IDENTITY),
    GIT_CONFIG_NOSYSTEM: "1",
    ...env,
  };
  delete cliEnv.CREATE_PI_EXTENSION_YES;

  return execFileSync(process.execPath, ["--import", FAKE_TTY_PRELOAD, CLI, ...args], {
    cwd,
    env: cliEnv,
    encoding: "utf8",
    input: "",
    stdio: ["pipe", "pipe", "pipe"],
    timeout: 15_000,
  });
}

function readProject(cwd, directoryName) {
  const projectDir = join(cwd, directoryName);
  const packageJson = JSON.parse(readFileSync(join(projectDir, "package.json"), "utf8"));
  const readme = readFileSync(join(projectDir, "README.md"), "utf8");
  const license = readFileSync(join(projectDir, "LICENSE"), "utf8");
  return { projectDir, packageJson, readme, license };
}

test("formatOwnerSlug normalizes git user.name values for GitHub owner defaults", () => {
  assert.equal(formatOwnerSlug("Ada Lovelace"), "ada-lovelace");
  assert.equal(formatOwnerSlug("Mixed Case!"), "mixed-case");
  assert.equal(formatOwnerSlug("already-slug"), "already-slug");
  assert.equal(formatOwnerSlug("山田 太郎"), "");
  assert.equal(formatOwnerSlug("!!!"), "");
});

test("resolveOwnerSlug prefers git owner lookup and otherwise uses fallback", () => {
  assert.equal(resolveOwnerSlug("fallback-owner", () => ""), "fallback-owner");
  assert.equal(resolveOwnerSlug("fallback-owner", () => "configured-owner"), "configured-owner");
  assert.equal(resolveOwnerSlug("fallback-owner", () => "My GitHub"), "My GitHub");
});

test("getRepositoryMetadata centralizes GitHub repository URLs", () => {
  assert.deepEqual(getRepositoryMetadata("fixture-owner/fixture-pi-package"), {
    owner: "fixture-owner",
    repo: "fixture-pi-package",
    url: "git+https://github.com/fixture-owner/fixture-pi-package.git",
    bugsUrl: "https://github.com/fixture-owner/fixture-pi-package/issues",
    homepage: "https://github.com/fixture-owner/fixture-pi-package#readme",
  });
});

test("create-pi-extension scaffolds an unscoped package", () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "create-pi-extension-"));
  try {
    runCli("my-pi-package", tempRoot);
    const { packageJson, readme, license } = readProject(tempRoot, "my-pi-package");

    assert.equal(packageJson.name, "my-pi-package");
    assert.equal(packageJson.author, "Test Author");
    assert.equal(packageJson.private, undefined);
    assert.match(packageJson.repository.url, /^git\+https:\/\/github\.com\/.+\/my-pi-package\.git$/);
    assert.equal(packageJson.scripts.ci, "npm run typecheck && npm test && npm run smoke:pi && npm run review:guardrails && npm run pack:check");
    assert.equal(packageJson.scripts["sync:template"], undefined);
    assert.equal(packageJson.scripts["sync:template:check"], undefined);
    assert.equal(packageJson.scripts["pack:check"], "npm pack --dry-run");
    assert.equal(packageJson.scripts["review:guardrails"], "node scripts/check-review-guardrails.mjs");
    assert.match(readme, /my-pi-package/);
    assert.doesNotMatch(readme, /PACKAGE_NAME|OWNER\/REPO|YOUR_NAME/);
    assert.match(readme, new RegExp(`npm:my-pi-package@${packageJson.version.replaceAll(".", "\\.")}`));
    assert.match(license, /Test Author/);
    assert.doesNotMatch(license, /YOUR_NAME/);
    // Post-setup is skipped here, so no lockfile is written; see the clean-cache CI install
    // test below for the lockfile a real run produces.
    assert.equal(existsSync(join(tempRoot, "my-pi-package", "package-lock.json")), false);
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("create-pi-extension scaffolds into an existing empty directory", () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "create-pi-extension-empty-"));
  const packageName = "empty-target";
  const outputDir = join(tempRoot, packageName);
  try {
    mkdirSync(outputDir);

    runCli(["--yes", packageName], tempRoot);

    const { packageJson, readme } = readProject(tempRoot, packageName);
    assert.equal(packageJson.name, packageName);
    assert.match(readme, /empty-target/);
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("create-pi-extension rejects a nonempty directory without changing its contents", () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "create-pi-extension-nonempty-"));
  const packageName = "nonempty-target";
  const outputDir = join(tempRoot, packageName);
  const sentinelPath = join(outputDir, "README.md");
  const sentinel = "Existing project notes.\n";
  try {
    mkdirSync(outputDir);
    writeFileSync(sentinelPath, sentinel, "utf8");

    assert.throws(() => runCli(["--yes", packageName], tempRoot), (error) => {
      assert.equal(error.status, 1);
      assert.equal(error.stderr.trimEnd(), `Output directory already exists and is not empty: ${outputDir}`);
      return true;
    });
    assert.deepEqual(readdirSync(outputDir), ["README.md"]);
    assert.equal(readFileSync(sentinelPath, "utf8"), sentinel);
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("create-pi-extension prints the manifest version for --version and -v", () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "create-pi-extension-version-"));
  try {
    assert.equal(runCli(["--version"], tempRoot), `${CLI_VERSION}\n`);
    assert.equal(runCli(["-v"], tempRoot), `${CLI_VERSION}\n`);
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("create-pi-extension --yes and -y work before or after the package name without the env var", () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "create-pi-extension-yes-"));
  try {
    for (const args of [
      ["--yes", "yes-before"],
      ["yes-after", "--yes"],
      ["-y", "short-before"],
      ["short-after", "-y"],
    ]) {
      runCli(args, tempRoot);
      assert.ok(existsSync(join(tempRoot, args.find((arg) => !arg.startsWith("-")), "package.json")));
    }
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("create-pi-extension --yes and -y scaffold on a TTY with no input", { timeout: 60_000 }, () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "create-pi-extension-tty-"));
  try {
    for (const args of [
      ["--yes", "tty-yes-before"],
      ["tty-yes-after", "--yes"],
      ["-y", "tty-short-before"],
      ["tty-short-after", "-y"],
    ]) {
      runCliOnTty(args, tempRoot);
      assert.ok(existsSync(join(tempRoot, args.find((arg) => !arg.startsWith("-")), "package.json")));
    }
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("create-pi-extension --help documents every supported environment variable", () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "create-pi-extension-help-"));
  try {
    for (const args of [["--help"], ["-h"]]) {
      const output = runCli(args, tempRoot);
      assert.match(output, /Usage: create-pi-extension \[options\] <package-name>/);
      assert.match(output, /^Environment:$/m);
      for (const variable of [
        "CREATE_PI_EXTENSION_YES",
        "CREATE_PI_EXTENSION_SKIP_POST_SETUP",
        "CREATE_PI_EXTENSION_AUTHOR",
      ]) {
        assert.match(output, new RegExp(`^  ${variable}=`, "m"), `${variable} missing from --help output`);
      }
      assert.match(output, /CREATE_PI_EXTENSION_AUTHOR=<author>\s+Author when not prompting \(default: git user\.name, else Pi Developer\)/);
    }
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("create-pi-extension trims CREATE_PI_EXTENSION_AUTHOR and falls back when it is blank", () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "create-pi-extension-author-"));
  // The scaffold stamps LICENSE with the current year (cli.mjs licenseYear), so the
  // assertion must not hard-code a year: a fixed 2026 would fail on every later clock.
  const copyrightPrefix = "Copyright \\(c\\) \\d{4} ";
  const startYear = new Date().getFullYear();
  const assertCopyright = (license, author) => {
    assert.match(license, new RegExp(`${copyrightPrefix}${author}`));
    const match = license.match(/Copyright \(c\) (\d{4})/);
    assert.ok(match, `LICENSE is missing a copyright line: ${license.split("\n")[0]}`);
    const year = Number(match[1]);
    // The scaffold reads the clock during the run, so accept the year at the start of the
    // test or right now; a mid-run new-year rollover stays green, anything else fails.
    assert.ok(
      year === startYear || year === new Date().getFullYear(),
      `LICENSE copyright year ${year} must come from the system clock (${startYear} at test start)`,
    );
  };
  try {
    runCli(["--yes", "trimmed-author"], tempRoot, { CREATE_PI_EXTENSION_AUTHOR: "  Ada Lovelace  " });
    const trimmed = readProject(tempRoot, "trimmed-author");
    assert.equal(trimmed.packageJson.author, "Ada Lovelace");
    assertCopyright(trimmed.license, "Ada Lovelace");

    runCli(["--yes", "blank-author"], tempRoot, {
      CREATE_PI_EXTENSION_AUTHOR: "   ",
      // No user.name, but a resolvable GitHub owner keeps the non-interactive run valid.
      GIT_CONFIG_GLOBAL: writeGitConfig(tempRoot, "github-only-gitconfig", "[github]\n\tuser = fixture-owner\n"),
      GIT_CONFIG_NOSYSTEM: "1",
    });
    const blank = readProject(tempRoot, "blank-author");
    assert.equal(blank.packageJson.author, "Pi Developer");
    assertCopyright(blank.license, "Pi Developer");
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("create-pi-extension fails a non-interactive run when no GitHub owner is configured", () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "create-pi-extension-no-owner-"));
  try {
    assert.throws(
      () =>
        runCli(["--yes", "no-owner-pkg"], tempRoot, {
          GIT_CONFIG_GLOBAL: join(tempRoot, "no-gitconfig"),
          GIT_CONFIG_NOSYSTEM: "1",
        }),
      (error) => {
        assert.equal(error.status, 1);
        const stderr = error.stderr.toString();
        assert.match(stderr, /Could not resolve a GitHub owner/);
        assert.match(stderr, /git config --global github\.user/);
        assert.match(stderr, /CREATE_PI_EXTENSION_YES unset/);
        assert.match(stderr, /GitHub owner\/repo prompt/);
        return true;
      },
    );
    assert.equal(existsSync(join(tempRoot, "no-owner-pkg")), false, "failed run must not create the output directory");
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("create-pi-extension fails a non-interactive run when user.name has no slugifiable ASCII characters", () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "create-pi-extension-nonascii-owner-"));
  try {
    assert.throws(
      () =>
        runCli(["--yes", "nonascii-owner-pkg"], tempRoot, {
          GIT_CONFIG_GLOBAL: writeGitConfig(tempRoot, "nonascii-gitconfig", "[user]\n\tname = 山田 太郎\n"),
          GIT_CONFIG_NOSYSTEM: "1",
        }),
      (error) => {
        assert.equal(error.status, 1);
        const stderr = error.stderr.toString();
        assert.match(stderr, /Could not resolve a GitHub owner/);
        assert.match(stderr, /git config --global github\.user/);
        assert.match(stderr, /GitHub owner\/repo prompt/);
        return true;
      },
    );
    assert.equal(existsSync(join(tempRoot, "nonascii-owner-pkg")), false, "failed run must not create the output directory");
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("create-pi-extension keeps git config github.user as the owner source of truth", () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "create-pi-extension-github-user-"));
  try {
    runCli(["--yes", "configured-owner-pkg"], tempRoot, {
      GIT_CONFIG_GLOBAL: writeGitConfig(
        tempRoot,
        "github-user-gitconfig",
        "[user]\n\tname = Someone Else\n[github]\n\tuser = configured-owner\n",
      ),
      GIT_CONFIG_NOSYSTEM: "1",
    });
    const { packageJson } = readProject(tempRoot, "configured-owner-pkg");
    assert.equal(packageJson.repository.url, "git+https://github.com/configured-owner/configured-owner-pkg.git");
    assert.equal(packageJson.bugs.url, "https://github.com/configured-owner/configured-owner-pkg/issues");
    assert.equal(packageJson.homepage, "https://github.com/configured-owner/configured-owner-pkg#readme");
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("assertNoPlaceholders rejects a file containing the your-name owner placeholder", () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "create-pi-extension-your-name-"));
  try {
    const manifestPath = join(tempRoot, "package.json");
    writeFileSync(
      manifestPath,
      `${JSON.stringify({ homepage: "https://github.com/your-name/some-repo#readme" }, null, 2)}\n`,
      "utf8",
    );
    assert.throws(() => assertNoPlaceholders(tempRoot), (error) => {
      assert.match(error.message, /Unreplaced template placeholders remain/);
      assert.match(error.message, /package\.json/);
      return true;
    });

    // Only the placeholder owner is rejected: a package or repo whose name merely
    // starts with `your-name` is not an unreplaced placeholder.
    const allowedRoot = join(tempRoot, "allowed");
    mkdirSync(allowedRoot, { recursive: true });
    writeFileSync(
      join(allowedRoot, "package.json"),
      `${JSON.stringify(
        {
          name: "your-name-tools",
          repository: { url: "git+https://github.com/fixture-owner/your-name-tools.git" },
        },
        null,
        2,
      )}\n`,
      "utf8",
    );
    assert.doesNotThrow(() => assertNoPlaceholders(allowedRoot));
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("create-pi-extension interactive owner prompt starts empty when the owner is unresolved", { timeout: 30_000 }, async () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "create-pi-extension-interactive-owner-"));
  try {
    const cliEnv = {
      ...process.env,
      CREATE_PI_EXTENSION_SKIP_POST_SETUP: "1",
      CREATE_PI_EXTENSION_AUTHOR: "Test Author",
      GIT_CONFIG_GLOBAL: join(tempRoot, "no-gitconfig"),
      GIT_CONFIG_NOSYSTEM: "1",
    };
    delete cliEnv.CREATE_PI_EXTENSION_YES;

    const child = spawn(process.execPath, ["--import", FAKE_TTY_PRELOAD, CLI, "interactive-owner-pkg"], {
      cwd: tempRoot,
      env: cliEnv,
      stdio: ["pipe", "pipe", "pipe"],
    });
    // clack submits on \r in raw mode. Answer each prompt as it renders: accept the
    // display name, description and author defaults, then type the owner/repo. A
    // pre-filled placeholder would corrupt the typed value and fail owner/repo
    // validation, so the run would time out instead of scaffolding.
    const steps = [
      ["Display name", "\r"],
      ["Description", "\r"],
      ["Author", "\r"],
      ["GitHub owner/repo", "typed-owner/interactive-owner-pkg\r"],
    ];
    let next = 0;
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
      while (next < steps.length && stdout.includes(steps[next][0])) {
        child.stdin.write(steps[next][1]);
        next += 1;
        if (next === steps.length) {
          child.stdin.end();
        }
      }
    });
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    const exitCode = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        child.kill();
        reject(new Error(`interactive run timed out.\n${stdout}\n${stderr}`));
      }, 20_000);
      child.on("error", reject);
      child.on("exit", (code) => {
        clearTimeout(timer);
        resolve(code);
      });
    });
    assert.equal(exitCode, 0, stderr);
    const { packageJson } = readProject(tempRoot, "interactive-owner-pkg");
    assert.equal(packageJson.repository.url, "git+https://github.com/typed-owner/interactive-owner-pkg.git");
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("create-pi-extension rejects unknown flags with an error and usage text", () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "create-pi-extension-unknown-"));
  try {
    assert.throws(
      () => runCli(["unknown-flag-pkg", "--unknown"], tempRoot),
      (error) => {
        assert.equal(error.status, 1);
        assert.match(error.stderr.toString(), /Unknown option: --unknown/);
        assert.match(error.stderr.toString(), /Usage: create-pi-extension \[options\] <package-name>/);
        return true;
      },
    );
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("create-pi-extension scaffolds a scoped package without extra scope prompt", () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "create-pi-extension-"));
  try {
    runCli("@my-scope/my-pi-tool", tempRoot);
    const { packageJson } = readProject(tempRoot, "my-pi-tool");

    assert.equal(packageJson.name, "@my-scope/my-pi-tool");
    assert.equal(packageJson.private, undefined);
    assert.ok(existsSync(join(tempRoot, "my-pi-tool", "package.json")));
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("create-pi-extension scaffold manifest is unchanged by npm pkg fix", () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "create-pi-extension-pkgfix-"));
  try {
    runCli("pkg-fix-pkg", tempRoot, { CREATE_PI_EXTENSION_SKIP_POST_SETUP: "1" });
    const manifestPath = join(tempRoot, "pkg-fix-pkg", "package.json");
    const before = readFileSync(manifestPath);

    execFileSync(process.platform === "win32" ? "npm.cmd" : "npm", ["pkg", "fix"], {
      cwd: join(tempRoot, "pkg-fix-pkg"),
      encoding: "utf8",
      shell: process.platform === "win32",
    });

    assert.ok(readFileSync(manifestPath).equals(before), "npm pkg fix must leave the scaffolded package.json byte-identical");
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("create-pi-extension keeps output directories inside the current root", () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "create-pi-extension-path-"));
  try {
    assert.equal(resolveOutputDirectory(tempRoot, "safe-package"), join(tempRoot, "safe-package"));

    const invalidDirectoryNames = [
      ".",
      "..",
      "../outside",
      "..\\outside",
      "nested/project",
      "nested\\project",
      "/absolute-project",
      "C:\\absolute-project",
      "C:drive-relative",
    ];

    for (const fixture of invalidDirectoryNames) {
      assert.throws(
        () => resolveOutputDirectory(tempRoot, fixture),
        /Output directory must be a single relative directory name|Output directory escapes current working directory/,
        `expected ${fixture} to be rejected before any filesystem probe`,
      );
    }
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("create-pi-extension rejects scoped package names that smuggle path syntax", () => {
  assert.deepEqual(parsePackageArg("@my-scope/safe-package"), {
    packageName: "@my-scope/safe-package",
    directoryName: "safe-package",
    isScoped: true,
  });

  const invalidPackageNames = [
    "@my-scope/..",
    "@my-scope/nested/project",
    "@my-scope/nested\\project",
    "@my-scope/C:drive-relative",
  ];

  for (const fixture of invalidPackageNames) {
    assert.throws(
      () => parsePackageArg(fixture),
      /Invalid scoped package name/,
      `expected ${fixture} to be rejected as a path-boundary fixture`,
    );
  }
});

test("create-pi-extension rejects an empty output-directory symbolic link", () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "create-pi-extension-link-"));
  const outsideRoot = mkdtempSync(join(tmpdir(), "create-pi-extension-outside-"));
  try {
    const outputDir = join(tempRoot, "linked-package");
    symlinkSync(outsideRoot, outputDir, "junction");

    assert.throws(() => assertOutputDirectoryAvailable(outputDir), /Output path exists but is unsafe/);
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
    rmSync(outsideRoot, { recursive: true, force: true });
  }
});

test("create-pi-extension omits bootstrap docs and prints next steps", () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "create-pi-extension-"));
  try {
    const output = runCli("cleanup-pkg", tempRoot);
    const projectDir = join(tempRoot, "cleanup-pkg");

    for (const relativePath of BOOTSTRAP_DOC_PATHS) {
      assert.equal(existsSync(join(projectDir, relativePath)), false, `expected ${relativePath} to be removed`);
    }

    assert.doesNotMatch(output, /Removed bootstrap docs:/);
    assert.match(output, /Edit extensions\//);
    assert.match(output, /Run bun run ci/);
    assert.match(output, /Enter the project directory: cd cleanup-pkg/);
    assert.match(output, /Try pi -e \./);

    const enterProjectDirectory = output.indexOf("Enter the project directory: cd cleanup-pkg");
    assert.ok(enterProjectDirectory < output.indexOf("Edit extensions/"));
    assert.ok(enterProjectDirectory < output.indexOf("Run bun run ci"));
    assert.ok(enterProjectDirectory < output.indexOf("Try pi -e ."));
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("create-pi-extension replaces template placeholders in scaffold output", () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "create-pi-extension-"));
  const projectDir = join(tempRoot, "fixture-pi-package");
  try {
    scaffoldProject(projectDir, FIXTURE_OPTIONS);

    const packageJson = JSON.parse(readFileSync(join(projectDir, "package.json"), "utf8"));
    const readme = readFileSync(join(projectDir, "README.md"), "utf8");
    const license = readFileSync(join(projectDir, "LICENSE"), "utf8");

    assert.deepEqual(
      {
        name: packageJson.name,
        author: packageJson.author,
        description: packageJson.description,
        repository: packageJson.repository,
        homepage: packageJson.homepage,
        bugs: packageJson.bugs,
      },
      {
        name: "fixture-pi-package",
        author: "Fixture Author",
        description: "Fixture Pi package",
        repository: {
          type: "git",
          url: "git+https://github.com/fixture-owner/fixture-pi-package.git",
        },
        homepage: "https://github.com/fixture-owner/fixture-pi-package#readme",
        bugs: {
          url: "https://github.com/fixture-owner/fixture-pi-package/issues",
        },
      },
    );
    assert.match(readme, /fixture-pi-package/);
    assert.match(readme, /https:\/\/github\.com\/fixture-owner\/fixture-pi-package/);
    assert.doesNotMatch(readme, /PACKAGE_NAME|OWNER\/REPO|YOUR_NAME|\bOWNER\b|\bREPO\b/);
    assert.match(license, /Copyright \(c\) 2026 Fixture Author/);
    assert.doesNotMatch(license, /YOUR_NAME/);
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("create-pi-extension scaffold output excludes monorepo paths from bundled template", () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "create-pi-extension-"));
  const projectDir = join(tempRoot, "fixture-pi-package");
  try {
    scaffoldProject(projectDir, FIXTURE_OPTIONS);

    assert.equal(existsSync(join(projectDir, "packages")), false);
    assert.equal(existsSync(join(projectDir, ".git")), false);
    assert.equal(existsSync(join(projectDir, "node_modules")), false);
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("scaffold replacement preserves executable repository identifiers and valid test syntax", () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "create-pi-extension-tokens-"));
  const projectDir = join(tempRoot, "fixture-pi-package");
  try {
    scaffoldProject(projectDir, FIXTURE_OPTIONS);
    const smokePath = join(projectDir, "tests/smoke.test.mjs");
    const smoke = readFileSync(smokePath, "utf8");
    assert.match(smoke, /const REPOSITORY_ONLY_PACKAGE_PATHS/);
    assert.doesNotThrow(() => execFileSync(process.execPath, ["--check", smokePath], { encoding: "utf8" }));
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("create-pi-extension runs git init and npm install when post-setup is enabled", { timeout: 120_000 }, () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "create-pi-extension-"));
  try {
    const run = spawnSync(process.execPath, [CLI, "post-setup-pkg"], {
      cwd: tempRoot,
      env: {
        ...process.env,
        CREATE_PI_EXTENSION_YES: "1",
        CREATE_PI_EXTENSION_AUTHOR: "Test Author",
        GIT_CONFIG_GLOBAL: writeGitConfig(tempRoot, "test-gitconfig", STUB_GIT_IDENTITY),
        GIT_CONFIG_NOSYSTEM: "1",
      },
      encoding: "utf8",
    });
    assert.equal(run.status, 0, run.stderr);

    const projectDir = join(tempRoot, "post-setup-pkg");
    assert.ok(existsSync(join(projectDir, ".git")));
    assert.ok(existsSync(join(projectDir, "node_modules")));
    assert.ok(existsSync(join(projectDir, "package-lock.json")));
    // Post-setup must spawn `npm install` without a shell: Node deprecates passing args
    // with a shell (DEP0190), and the warning used to reach every scaffolded user.
    assert.doesNotMatch(run.stderr, /DEP0190/, "post-setup must not print a shell-spawn deprecation warning");
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("generated project's CI install step succeeds from a clean cache", { timeout: 300_000 }, () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "create-pi-extension-ci-install-"));
  try {
    execFileSync(process.execPath, [CLI, "--yes", "ci-install-pkg"], {
      cwd: tempRoot,
      env: {
        ...process.env,
        CREATE_PI_EXTENSION_AUTHOR: "Test Author",
        GIT_CONFIG_GLOBAL: writeGitConfig(tempRoot, "test-gitconfig", STUB_GIT_IDENTITY),
        GIT_CONFIG_NOSYSTEM: "1",
      },
      stdio: "pipe",
    });

    const projectDir = join(tempRoot, "ci-install-pkg");
    const workflow = readFileSync(join(projectDir, ".github", "workflows", "ci.yml"), "utf8");
    // The bundled workflow installs with `npm ci` behind `cache: npm`. Both need the lockfile
    // post-setup writes, so run exactly that step on a tree with no node_modules.
    assert.match(workflow, /^\s*cache:\s*npm\s*$/m);
    assert.match(workflow, /^\s*-\s*run:\s*npm ci\s*$/m);
    assert.ok(existsSync(join(projectDir, "package-lock.json")));

    rmSync(join(projectDir, "node_modules"), { recursive: true, force: true });
    execFileSync(process.platform === "win32" ? "npm.cmd" : "npm", ["ci"], {
      cwd: projectDir,
      encoding: "utf8",
      stdio: "pipe",
      shell: process.platform === "win32",
    });

    assert.ok(existsSync(join(projectDir, "node_modules", "typescript")));
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

// Post-setup failure and success output must be diagnosable without depending on the
// host's real git/npm binaries (or their absence), so these runs stub the exec calls
// through a preload instead of manipulating PATH.
function runCliWithFakePostSetup(mode, packageName, cwd) {
  return spawnSync(process.execPath, ["--import", FAKE_POST_SETUP_PRELOAD, CLI, "--yes", packageName], {
    cwd,
    env: {
      ...process.env,
      CREATE_PI_EXTENSION_SKIP_POST_SETUP: "",
      CREATE_PI_EXTENSION_AUTHOR: "Test Author",
      FAKE_POST_SETUP_MODE: mode,
    },
    encoding: "utf8",
    timeout: 30_000,
  });
}

function assertKeptDirectoryAndRecovery(stderr, outputDir) {
  assert.ok(existsSync(join(outputDir, "package.json")), "the scaffolded directory must be kept, not deleted");
  assert.match(stderr, new RegExp(`The project directory was kept at ${outputDir.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\.`));
  assert.match(stderr, /fix the environment and run `git init` and `npm install` in that directory/);
  assert.match(stderr, /or delete .* and re-run create-pi-extension\./);
}

test("create-pi-extension reports a missing git with the leftover directory and resume steps", () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "create-pi-extension-no-git-"));
  try {
    const run = runCliWithFakePostSetup("git-enoent", "no-git-pkg", tempRoot);
    const outputDir = join(tempRoot, "no-git-pkg");
    assert.equal(run.status, 1, run.stderr);
    assert.match(run.stderr, /Post-setup step `git init` failed: git is not on PATH \(ENOENT\)\./);
    assertKeptDirectoryAndRecovery(run.stderr, outputDir);
    assert.doesNotMatch(run.stdout, /Next steps:|Created /, "a failed run must not claim success");
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("create-pi-extension reports a missing npm with the leftover directory and resume steps", () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "create-pi-extension-no-npm-"));
  try {
    // `npm install` goes through the shell, so a missing npm surfaces as the shell's
    // `command not found` exit (127) instead of a spawn ENOENT like `git init`.
    const run = runCliWithFakePostSetup("npm-not-found", "no-npm-pkg", tempRoot);
    const outputDir = join(tempRoot, "no-npm-pkg");
    assert.equal(run.status, 1, run.stderr);
    assert.match(run.stderr, /Post-setup step `npm install` failed with exit code 127\./);
    assertKeptDirectoryAndRecovery(run.stderr, outputDir);
    assert.doesNotMatch(run.stdout, /Next steps:|Created /, "a failed run must not claim success");
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("create-pi-extension names the step and exit code when npm install exits non-zero", () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "create-pi-extension-install-fails-"));
  try {
    const run = runCliWithFakePostSetup("install-fails", "install-fails-pkg", tempRoot);
    const outputDir = join(tempRoot, "install-fails-pkg");
    assert.equal(run.status, 1, run.stderr);
    assert.match(run.stderr, /Post-setup step `npm install` failed with exit code 3\./);
    assert.doesNotMatch(run.stderr, /Command failed/, "the bare child error must be translated");
    assertKeptDirectoryAndRecovery(run.stderr, outputDir);
    assert.doesNotMatch(run.stdout, /Next steps:|Created /, "a failed run must not claim success");
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test("create-pi-extension keeps the success output byte-identical when post-setup succeeds", () => {
  const tempRoot = mkdtempSync(join(tmpdir(), "create-pi-extension-post-setup-ok-"));
  try {
    const run = runCliWithFakePostSetup("ok", "post-setup-ok-pkg", tempRoot);
    const outputDir = join(tempRoot, "post-setup-ok-pkg");
    assert.equal(run.status, 0, run.stderr);
    assert.equal(run.stderr, "");
    assert.equal(
      run.stdout,
      "\nNext steps:\n" +
        "  1. Enter the project directory: cd post-setup-ok-pkg\n" +
        "  2. Edit extensions/\n" +
        "  3. Run bun run ci\n" +
        "  4. Try pi -e .\n" +
        `\nCreated post-setup-ok-pkg at ${outputDir}\n`,
    );
    assert.ok(existsSync(join(outputDir, "package-lock.json")));
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});
