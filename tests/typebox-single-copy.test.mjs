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
const ROOT_ENTRY = "node_modules/typebox";
const NESTED_ENTRY = `${HOST_ENTRY}/node_modules/typebox`;
const TYPEBOX_ENTRY = /(?:^|\/)node_modules\/typebox$/;
const BUMPED = "1.4.8"; // the version Dependabot proposed in the closed pull/175

const readJson = (url) => JSON.parse(readFileSync(url, "utf8"));
const packageJson = readJson(new URL("../package.json", import.meta.url));
const packageLock = readJson(new URL("../package-lock.json", import.meta.url));

// Committed pins, so the drift fixtures below follow a coordinated pin move instead of
// hardcoding today's version.
const ROOT_PIN = packageJson.devDependencies.typebox;
const HOST_PIN = packageLock.packages[HOST_ENTRY].dependencies.typebox;
const inMessage = (value) => value.replaceAll(".", "\\.");

// Single-copy starting point: exactly what `npm ci` resolves on this repository today.
const installed = () => ({
  packageJson: {
    devDependencies: { typebox: ROOT_PIN },
    peerDependencies: { typebox: "*" },
  },
  packageLock: {
    packages: {
      [HOST_ENTRY]: {
        version: packageLock.packages[HOST_ENTRY].version,
        dependencies: { typebox: HOST_PIN },
      },
      [ROOT_ENTRY]: { version: ROOT_PIN },
    },
  },
});

function typeboxCopies(lockfile) {
  return Object.entries(lockfile.packages ?? {})
    .filter(([path]) => TYPEBOX_ENTRY.test(path))
    .map(([path, entry]) => ({ path, version: entry.version }));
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
  assert.deepEqual(
    typeboxCopies(packageLock).map((copy) => `${copy.path}@${copy.version}`),
    [`${ROOT_ENTRY}@${ROOT_PIN}`],
  );
});

test("a bumped root pin installs a second copy and fails closed", () => {
  // The shape of the closed typebox bump: the root entry moves to 1.4.8 and npm nests the
  // host's own copy underneath pi-coding-agent, so the tree holds two TypeBox instances.
  const bumped = installed();
  bumped.packageJson.devDependencies.typebox = BUMPED;
  bumped.packageLock.packages[ROOT_ENTRY].version = BUMPED;
  bumped.packageLock.packages[NESTED_ENTRY] = { version: HOST_PIN, dev: true };

  assert.throws(
    () => assertSingleTypeboxCopy(bumped),
    (error) => {
      assert.match(error.message, /exactly one node_modules\/\*\*\/typebox copy/);
      assert.ok(error.message.includes(`${NESTED_ENTRY}@${HOST_PIN}`), error.message);
      assert.ok(error.message.includes(`${ROOT_ENTRY}@${BUMPED}`), error.message);
      return true;
    },
  );
});

test("a single hoisted copy that contradicts the host pin still fails closed", () => {
  const bumped = installed();
  bumped.packageJson.devDependencies.typebox = BUMPED;
  bumped.packageLock.packages[ROOT_ENTRY].version = BUMPED;

  assert.throws(
    () => assertSingleTypeboxCopy(bumped),
    new RegExp(`must follow the ${inMessage(HOST_ENTRY)} pin ${inMessage(HOST_PIN)}, not ${inMessage(BUMPED)}`),
  );
});

test("a lockfile that drifts from the root pin fails closed", () => {
  const drifted = installed();
  drifted.packageLock.packages[ROOT_ENTRY].version = BUMPED;

  assert.throws(
    () => assertSingleTypeboxCopy(drifted),
    new RegExp(`must equal the package\\.json pin ${inMessage(ROOT_PIN)}, found ${inMessage(BUMPED)}`),
  );
});

test("a narrowed typebox peer range fails closed", () => {
  const narrowed = installed();
  narrowed.packageJson.peerDependencies.typebox = ROOT_PIN;

  assert.throws(() => assertSingleTypeboxCopy(narrowed), /peerDependencies\.typebox must stay "\*"/);
});

test("a missing host pin fails closed instead of passing silently", () => {
  const hostless = installed();
  delete hostless.packageLock.packages[HOST_ENTRY].dependencies.typebox;

  assert.throws(
    () => assertSingleTypeboxCopy(hostless),
    /must declare dependencies\.typebox in package-lock\.json/,
  );
});
