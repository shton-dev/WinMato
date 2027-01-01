import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, basename } from "node:path";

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

const rust = metadata.packages
  .filter(pkg => reachable.has(pkg.id) && !workspace.has(pkg.id))
  .map(pkg => ({
    name: pkg.name, version: pkg.version, license: pkg.license ?? null,
    declaredLicenseFile: pkg.license_file ? basename(pkg.license_file) : null,
    candidateFiles: candidates(dirname(pkg.manifest_path)),
  })).sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));

const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));
if (!lock.packages) throw new Error("npm lockfile package inventory missing");
const npm = Object.entries(lock.packages).filter(([path]) => path !== "").map(([path, pkg]) => ({
  name: pkg.name ?? path.split("node_modules/").at(-1),
  version: pkg.version ?? null,
  license: pkg.license ?? null,
  dev: pkg.dev === true,
  optional: pkg.optional === true,
})).sort((a, b) => a.name.localeCompare(b.name) || String(a.version).localeCompare(String(b.version)));

const report = {
  target: "x86_64-pc-windows-msvc",
  scope: "Review inventory, not an exact binary bill of materials. Rust normal/build dependency candidates; npm all locked packages including build and optional dependencies.",
  limitation: "License expressions and filenames are metadata only. Review actual license texts, notices, bundled native components, Rust standard library, and distribution obligations separately.",
  rust, npm,
};
mkdirSync("target/release-review", { recursive: true });
writeFileSync("target/release-review/dependency-licenses.json", JSON.stringify(report, null, 2) + "\n");
console.log(`License inventory generated: Rust ${rust.length}, npm ${npm.length}; review required.`);
