import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// The root `typebox` devDependency has to stay exactly equal to the pin
// `@earendil-works/pi-coding-agent` declares, so npm hoists one TypeBox instance and the
// schemas this package builds are the same class family the host validates with
// (docs/pi-sdk-compatibility.md, 1.5.0 migration notes). Every other root version, 1.4.x
// and patch bumps included, makes npm install a second copy under the host package, which
// is why Dependabot ignores typebox version updates (.github/dependabot.yml) and why the
// pin only moves as part of a coordinated pi-sdk bump.
const HOST_ENTRY = "node_modules/@earendil-works/pi-coding-agent";
const TYPEBOX_ENTRY = /(?:^|\/)node_modules\/typebox$/;
const BUMPED = "1.4.8"; // the version Dependabot proposed in the closed pull/175

const readJson = (url) => JSON.parse(readFileSync(url, "utf8"));
const packageJson = readJson(new URL("../package.json", import.meta.url));
const packageLock = readJson(new URL("../package-lock.json", import.meta.url));

// Expected values come from the committed files, so the guard keeps passing after a
// coordinated pin move (host pin and root pin change together) and only fails on drift.
const ROOT_PIN = packageJson.devDependencies.typebox;
const HOST_PIN = packageLock.packages[HOST_ENTRY].dependencies.typebox;
const nested = (path) => `${HOST_ENTRY}/${path}`;
const inMessage = (value) => value.replaceAll(".", "\\.");

function typeboxCopies(lockfile) {
  return Object.entries(lockfile.packages ?? {})
    .filter(([path]) => TYPEBOX_ENTRY.test(path))
    .map(([path, entry]) => ({ path, version: entry.version }));
}

function nestedHostCopy(version) {
  return {
    version,
    resolved: `https://registry.npmjs.org/typebox/-/typebox-${version}.tgz`,
    integrity: "sha512-planted-defect=",
    dev: true,
  };
}

function assertSingleTypeboxCopy({ packageJson, packageLock }) {
  const copies = typeboxCopies(packageLock);
  assert.equal(
    copies.length,
    1,
    `package-lock.json must hold exactly one node_modules/**/typebox copy, found: ${
      copies.map((copy) => `${copy.path}@${copy.version}`).join(", ") || "(none)"
    }`,
  );

  const rootPin = packageJson.devDependencies?.typebox;
  assert.ok(rootPin, "package.json devDependencies.typebox must pin typebox");
  const hostPin = packageLock.packages?.[HOST_ENTRY]?.dependencies?.typebox;
  assert.ok(hostPin, `${HOST_ENTRY} must declare dependencies.typebox in package-lock.json`);

  assert.equal(
    copies[0].version,
    rootPin,
    `the installed typebox copy must equal the package.json pin ${rootPin}, found ${copies[0].version}`,
  );
  assert.equal(
    copies[0].version,
    hostPin,
    `the root typebox pin must follow the ${HOST_ENTRY} pin ${hostPin}, not ${copies[0].version}: any other root version installs a second TypeBox copy`,
  );
  assert.equal(
    packageJson.peerDependencies?.typebox,
    "*",
    'peerDependencies.typebox must stay "*" so the Pi host provides the single TypeBox copy',
  );
}

test("typebox resolves to one copy pinned by pi-coding-agent", () => {
  assert.doesNotThrow(() => assertSingleTypeboxCopy({ packageJson, packageLock }));
  assert.equal(ROOT_PIN, HOST_PIN);
});

test("a bumped root pin installs a second copy and fails closed", () => {
  // The shape of the closed typebox bump: the root entry moves to 1.4.8 and npm nests the
  // host's own copy underneath pi-coding-agent, so the tree holds two TypeBox instances.
  const bumpedManifest = structuredClone(packageJson);
  bumpedManifest.devDependencies.typebox = BUMPED;
  const bumpedLock = structuredClone(packageLock);
  bumpedLock.packages["node_modules/typebox"].version = BUMPED;
  bumpedLock.packages[nested("node_modules/typebox")] = nestedHostCopy(HOST_PIN);

  assert.throws(
    () => assertSingleTypeboxCopy({ packageJson: bumpedManifest, packageLock: bumpedLock }),
    (error) => {
      assert.match(error.message, /exactly one node_modules\/\*\*\/typebox copy/);
      assert.ok(error.message.includes(`${nested("node_modules/typebox")}@${HOST_PIN}`), error.message);
      return true;
    },
  );
});

test("a single hoisted copy that contradicts the host pin still fails closed", () => {
  const bumpedManifest = structuredClone(packageJson);
  bumpedManifest.devDependencies.typebox = BUMPED;
  const bumpedLock = structuredClone(packageLock);
  bumpedLock.packages["node_modules/typebox"].version = BUMPED;

  assert.throws(
    () => assertSingleTypeboxCopy({ packageJson: bumpedManifest, packageLock: bumpedLock }),
    new RegExp(`must follow the ${inMessage(HOST_ENTRY)} pin ${inMessage(HOST_PIN)}, not ${inMessage(BUMPED)}`),
  );
});

test("a lockfile that drifts from the root pin fails closed", () => {
  const driftedLock = structuredClone(packageLock);
  driftedLock.packages["node_modules/typebox"].version = BUMPED;

  assert.throws(
    () => assertSingleTypeboxCopy({ packageJson, packageLock: driftedLock }),
    new RegExp(`must equal the package\\.json pin ${inMessage(ROOT_PIN)}, found ${inMessage(BUMPED)}`),
  );
});

test("a narrowed typebox peer range fails closed", () => {
  const narrowedManifest = structuredClone(packageJson);
  narrowedManifest.peerDependencies.typebox = ROOT_PIN;

  assert.throws(
    () => assertSingleTypeboxCopy({ packageJson: narrowedManifest, packageLock }),
    /peerDependencies\.typebox must stay "\*"/,
  );
});

test("a lockfile without the host pin fails closed instead of passing silently", () => {
  const hostlessLock = structuredClone(packageLock);
  delete hostlessLock.packages[HOST_ENTRY].dependencies.typebox;

  assert.throws(
    () => assertSingleTypeboxCopy({ packageJson, packageLock: hostlessLock }),
    /must declare dependencies\.typebox in package-lock\.json/,
  );
});
