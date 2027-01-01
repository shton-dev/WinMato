import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, basename, resolve, relative, isAbsolute } from "node:path";
import { existsSync, lstatSync, realpathSync, mkdtempSync } from "node:fs";
import { createHash } from "node:crypto";

const args = process.argv.slice(2);
if (args.some(arg => arg !== "--collect-texts") || args.length > 1) {
  throw new Error("Usage: node scripts/collect-license-inventory.mjs [--collect-texts]");
}
const collectTexts = args.includes("--collect-texts");
const result = spawnSync("cargo", [
  "metadata", "--locked", "--format-version", "1",
  "--filter-platform", "x86_64-pc-windows-msvc",
], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
if (result.error || result.status !== 0) {
  throw new Error("Cargo metadata failed; check the locked dependencies and toolchain");
}
const metadata = JSON.parse(result.stdout);
if (!metadata.resolve) throw new Error("Cargo dependency graph is missing");
const workspace = new Set(metadata.workspace_members);
const nodes = new Map(metadata.resolve.nodes.map(node => [node.id, node]));
const reachable = new Set();
const pending = [...workspace];
while (pending.length) {
  const id = pending.pop();
  if (reachable.has(id)) continue;
  reachable.add(id);
  const node = nodes.get(id);
  if (!node) throw new Error("Missing Cargo resolution node");
  for (const dep of node.deps) {
    if (dep.dep_kinds.some(kind => kind.kind !== "dev")) pending.push(dep.pkg);
  }
}

function candidates(directory) {
  return readdirSync(directory, { withFileTypes: true })
    .filter(entry => entry.isFile() && /^(licen[cs]e|copying|notice|copyright|authors)([._-]|$)/i.test(entry.name))
    .map(entry => entry.name).sort();
}

// Text collection is opt-in and kept in a fresh local review directory.
mkdirSync("target/release-review", { recursive: true });
const reviewDir = collectTexts ? mkdtempSync(join("target/release-review", "license-texts-")) : null;
let collectedBytes = 0;
let collectedFiles = 0;
// Public inventory contains relative names and hashes, not text or absolute paths.
function inspectFiles(directory, declared = null) {
  if (!existsSync(directory)) return { installed: false, files: [], reviewRequired: true };
  const root = realpathSync(directory);
  const names = new Set(candidates(root));
  if (declared) names.add(declared);
  const files = [...names].sort().map(name => {
    const path = resolve(root, name);
    const rel = relative(root, path);
    if (!rel || rel === ".." || rel.startsWith("../") || rel.startsWith("..\\") || isAbsolute(rel)) {
      return { name: basename(name), status: "outside-package" };
    }
    if (!existsSync(path)) return { name: rel, status: "missing" };
    const info = lstatSync(path);
    if (!info.isFile() || info.size > 4 * 1024 * 1024) return { name: rel, status: "unsupported-file" };
    const actual = relative(root, realpathSync(path));
    if (actual === ".." || actual.startsWith("../") || actual.startsWith("..\\") || isAbsolute(actual)) {
      return { name: rel, status: "outside-package" };
    }
    const bytes = readFileSync(path);
    const evidence = { name: rel, status: "read", bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") };
    if (reviewDir) {
      collectedBytes += bytes.length;
      if (collectedBytes > 64 * 1024 * 1024) throw new Error("License text collection exceeds size limit");
      evidence.reviewCopy = String(++collectedFiles).padStart(5, "0") + ".license";
      writeFileSync(join(reviewDir, evidence.reviewCopy), bytes, { flag: "wx" });
    }
    return evidence;
  });
  return { installed: true, files, reviewRequired: files.length === 0 || files.some(file => file.status !== "read") };
}

// A normal-edge path is review evidence, not proof of linkage in the final EXE.
const normalReachable = new Set();
const normalPending = [...workspace];
while (normalPending.length) {
  const id = normalPending.pop();
  if (normalReachable.has(id)) continue;
  normalReachable.add(id);
  const node = nodes.get(id);
  if (!node) throw new Error("Missing Cargo resolution node");
  for (const dep of node.deps) {
    if (dep.dep_kinds.some(kind => kind.kind == null)) normalPending.push(dep.pkg);
  }
}
function sourceRevision(pkg) {
  const path = join(dirname(pkg.manifest_path), ".cargo_vcs_info.json");
  if (!existsSync(path)) return null;
  const info = lstatSync(path);
  if (!info.isFile() || info.size > 64 * 1024) return null;
  try {
    const vcs = JSON.parse(readFileSync(path, "utf8"));
    const sha = vcs.git?.sha1;
    return typeof sha === "string" && /^[a-f0-9]{40}$/i.test(sha) ? sha : null;
  } catch {
    return null;
  }
}
function upstreamRepository(pkg) {
  try {
    const url = new URL(pkg.repository);
    if (url.protocol !== "https:" || url.hostname !== "github.com" ||
        url.username || url.password || url.search || url.hash ||
        !/^\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/?$/.test(url.pathname)) return null;
    return url.origin + url.pathname;
  } catch { return null; }
}

// Compare the conservative metadata inventory with the application-specific
// Cargo tree. Discard paths and other raw output before writing review evidence.
function appTree(edges) {
  const result = spawnSync("cargo", [
    "tree", "--locked", "--package", "winmato-app",
    "--target", "x86_64-pc-windows-msvc", "--edges", edges,
    "--prefix", "none", "--format", "{p}",
  ], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (result.error || result.status !== 0) throw new Error("Application Cargo tree failed");
  const keys = new Set();
  for (const line of result.stdout.split(/\r?\n/).filter(line => line.trim())) {
    const match = /^([A-Za-z0-9_-]+) v([^\s]+)(?:\s|$)/.exec(line.trim());
    if (!match) throw new Error("Unexpected Cargo tree output");
    keys.add(match[1] + "@" + match[2]);
  }
  if (!keys.has("winmato-app@0.1.0") && ![...keys].some(key => key.startsWith("winmato-app@"))) {
    throw new Error("Application root missing from Cargo tree");
  }
  return keys;
}
const appBuild = appTree("normal,build");
const appRuntimeCandidates = appTree("normal,no-proc-macro");

const rust = metadata.packages
  .filter(pkg => reachable.has(pkg.id) && !workspace.has(pkg.id))
  .map(pkg => ({
    name: pkg.name, version: pkg.version, license: pkg.license ?? null,
    upstreamRepository: upstreamRepository(pkg), sourceRevision: sourceRevision(pkg),
    normalEdgeReachable: normalReachable.has(pkg.id),
    appBuildTree: appBuild.has(pkg.name + "@" + pkg.version),
    appNormalWithoutProcMacros: appRuntimeCandidates.has(pkg.name + "@" + pkg.version),
    proceduralMacro: pkg.targets.some(target => target.kind.includes("proc-macro")),
    declaredLicenseFile: pkg.license_file ? basename(pkg.license_file) : null,
    candidateFiles: candidates(dirname(pkg.manifest_path)),
    evidence: inspectFiles(dirname(pkg.manifest_path), pkg.license_file ? relative(dirname(pkg.manifest_path), resolve(dirname(pkg.manifest_path), pkg.license_file)) : null),
  })).sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));

const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));
if (!lock.packages) throw new Error("npm lockfile package inventory missing");
const npm = Object.entries(lock.packages).filter(([path]) => path !== "").map(([path, pkg]) => ({
  name: pkg.name ?? path.split("node_modules/").at(-1),
  version: pkg.version ?? null,
  license: pkg.license ?? null,
  dev: pkg.dev === true,
  optional: pkg.optional === true,
  evidence: inspectFiles(path),
})).sort((a, b) => a.name.localeCompare(b.name) || String(a.version).localeCompare(String(b.version)));

function reviewReasons(pkg, ecosystem) {
  const reasons = [];
  if (ecosystem === "Rust" && !pkg.license && !pkg.declaredLicenseFile) reasons.push("missing-declaration");
  if (!pkg.evidence.installed) return [...reasons, "not-installed"];
  if (!pkg.evidence.files.length) reasons.push("no-candidate-files");
  for (const file of pkg.evidence.files) {
    if (file.status !== "read") reasons.push(file.status);
  }
  if (pkg.evidence.files.some(file => file.status === "read" && file.bytes === 0)) reasons.push("empty-file");
  return [...new Set(reasons)].sort();
}

const reviewItems = [
  ...rust.map(pkg => ({ ecosystem: "Rust", pkg })),
  ...npm.map(pkg => ({ ecosystem: "npm", pkg })),
].map(({ ecosystem, pkg }) => ({
  ecosystem, name: pkg.name, version: pkg.version, license: pkg.license,
  ...(ecosystem === "Rust" ? {
    upstreamRepository: pkg.upstreamRepository, sourceRevision: pkg.sourceRevision,
    normalEdgeReachable: pkg.normalEdgeReachable, proceduralMacro: pkg.proceduralMacro,
    appBuildTree: pkg.appBuildTree, appNormalWithoutProcMacros: pkg.appNormalWithoutProcMacros,
  } : { dev: pkg.dev, optional: pkg.optional }),
  reasons: reviewReasons(pkg, ecosystem),
})).filter(item => item.reasons.length > 0);

const report = {
  target: "x86_64-pc-windows-msvc",
  lockHashes: {
    cargo: createHash("sha256").update(readFileSync("Cargo.lock")).digest("hex"),
    npm: createHash("sha256").update(readFileSync("package-lock.json")).digest("hex"),
  },
  appTreeEvidence: {
    build: [...appBuild].sort(),
    normalWithoutProcMacros: [...appRuntimeCandidates].sort(),
    limitation: "Name/version matches are not proof of binary linkage; distinct sources with identical names and versions are not distinguished.",
  },
  scope: "Review inventory, not an exact binary bill of materials. Rust normal/build dependency candidates; npm all locked packages including build and optional dependencies.",
  limitation: "License expressions and file hashes are review evidence only; file contents are not published. Review actual license texts, notices, bundled native components, Rust standard library, and distribution obligations separately.",
  reviewSummary: {
    rustMissingDeclaration: rust.filter(pkg => !pkg.license && !pkg.declaredLicenseFile).length,
    rustFileReviewRequired: rust.filter(pkg => pkg.evidence.reviewRequired).length,
    npmNotInstalled: npm.filter(pkg => !pkg.evidence.installed).length,
    npmInstalledFileReviewRequired: npm.filter(pkg => pkg.evidence.installed && pkg.evidence.reviewRequired).length,
  },
  reviewItems,
  rust, npm,
};
mkdirSync("target/release-review", { recursive: true });
writeFileSync("target/release-review/dependency-licenses.json", JSON.stringify(report, null, 2) + "\n");
if (reviewDir) {
  writeFileSync(join(reviewDir, "index.json"), JSON.stringify(report, null, 2) + "\n", { flag: "wx" });
  console.log(`Local review copies: ${collectedFiles} files. Review directory: ${reviewDir}`);
}
console.log(`License inventory generated: Rust ${rust.length}, npm ${npm.length}; review required.`);
console.log("Review summary:", JSON.stringify(report.reviewSummary));
for (const item of reviewItems.filter(item => item.reasons.some(reason => reason !== "not-installed"))) {
  console.log("License review item:", JSON.stringify(item));
}
