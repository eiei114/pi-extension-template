// Test fixture preloaded via `node --import` to stub the child processes the
// create-pi-extension CLI spawns, so post-setup tests never depend on the host's
// real git or npm binaries. FAKE_POST_SETUP_MODE selects the behavior:
//   git-enoent    - `git init` throws a spawn ENOENT error (git missing from PATH)
//   npm-not-found - `npm install` exits 127, the shell's `command not found` status
//                   (npm missing from PATH; the CLI runs npm through the shell, so a
//                   missing npm is a non-zero shell exit, not a spawn ENOENT)
//   install-fails - `npm install` exits non-zero (status 3)
//   ok            - both steps succeed and the lockfile post-setup checks is written
// `git config` lookups (owner/author resolution) always answer from fixtures.
//
// The patch must run before any ESM import of node:child_process: builtin ESM
// named exports snapshot the CJS exports object when the facade is first
// instantiated, so patching through createRequire here (a preload runs before
// the CLI module graph) is what makes the stubs visible to scaffold.mjs.
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const childProcess = createRequire(import.meta.url)("node:child_process");
const mode = process.env.FAKE_POST_SETUP_MODE;

function spawnEnoent(tool) {
  return Object.assign(new Error(`spawnSync ${tool} ENOENT`), { code: "ENOENT" });
}

childProcess.execFileSync = (file, args) => {
  if (file === "git" && args[0] === "config") {
    return args[1] === "github.user" ? "fixture-owner\n" : "Fixture Owner\n";
  }
  if (file === "git" && args[0] === "init") {
    if (mode === "git-enoent") {
      throw spawnEnoent("git");
    }
    return "";
  }
  throw new Error(`fake-post-setup preload: unexpected execFileSync call: ${file} ${args.join(" ")}`);
};

childProcess.execSync = (command, options) => {
  if (command !== "npm install") {
    throw new Error(`fake-post-setup preload: unexpected execSync call: ${command}`);
  }
  if (mode === "npm-not-found") {
    // execSync runs `npm install` through the shell, so a missing npm is the shell's
    // own `command not found` exit (127 in POSIX sh), not a direct-spawn ENOENT.
    throw Object.assign(new Error("Command failed: npm install"), { status: 127 });
  }
  if (mode === "install-fails") {
    throw Object.assign(new Error("Command failed: npm install"), { status: 3 });
  }
  writeFileSync(join(options.cwd, "package-lock.json"), "{}\n");
  return "";
};
