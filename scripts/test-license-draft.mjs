import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";

const root = "target/release-review";
mkdirSync(root, { recursive: true });
const directories = () => readdirSync(root, { withFileTypes: true })
  .filter(entry => entry.isDirectory() && /^license-texts-[A-Za-z0-9]+$/.test(entry.name))
  .map(entry => entry.name);
const before = new Set(directories());
const created = () => directories().filter(name => !before.has(name));
function run(script, args = [], expectedError = null) {
  const result = spawnSync(process.execPath, [script, ...args], {
    encoding: "utf8", timeout: 240000, maxBuffer: 4 * 1024 * 1024,
    stdio: expectedError ? "pipe" : "inherit",
  });
  if (result.error) throw result.error;
  if (expectedError) {
    assert.notEqual(result.status, 0, "Invalid input accepted");
    assert.ok(result.stderr?.includes(expectedError), "Unexpected rejection reason");
  } else {
    assert.equal(result.status, 0, "License review subprocess failed");
  }
}

try {
  run("scripts/collect-license-inventory.mjs", ["--collect-texts"]);
  const names = created();
  assert.equal(names.length, 1, "Expected exactly one fresh review directory");
  const dir = join(root, names[0]);
  const draftPath = join(dir, "THIRD-PARTY-NOTICES-DRAFT.txt");
  const indexPath = join(dir, "index.json");
  const originalIndex = readFileSync(indexPath);
  const index = JSON.parse(originalIndex);
  run("scripts/prepare-notices-draft.mjs", [dir]);
  const draft = readFileSync(draftPath, "utf8");
  assert.ok(draft.startsWith("WINMATO-NOTICES-DRAFT-NOT-FOR-DISTRIBUTION\n"), "Draft marker missing");
  assert.ok(draft.includes("=== UNRESOLVED REVIEW ITEMS ==="), "Review items missing");
  assert.ok(draft.includes("=== MPL-2.0 SOURCE AVAILABILITY REVIEW ==="), "MPL source review missing");
  assert.ok(draft.includes("https://github.com/soc/option-ext/tree/272f22fc9ea1ac6b08f01704af52c4ac338df4e2"), "Pinned option-ext source missing");
  const mplSection = draft.split("=== MPL-2.0 SOURCE AVAILABILITY REVIEW ===")[1]
    ?.split("=== WEBVIEW2 SDK REVIEW ===")[0];
  assert.ok(mplSection, "MPL source section missing");
  for (const name of ["cssparser", "cssparser-macros", "dtoa-short", "option-ext", "selectors"]) {
    assert.ok(mplSection.includes(JSON.stringify(name)), "MPL source record missing: " + name);
  }
  assert.ok(draft.includes("https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.3800.47/License"), "Version-specific SDK license missing");
  const sdk = JSON.parse(draft.split("=== WEBVIEW2 SDK REVIEW ===")[1]
    .split("=== UNRESOLVED REVIEW ITEMS ===")[0]);
  assert.equal(sdk.noticeSha256["LICENSE.txt"], "0af8f1b807512aae39c2ac1aa4d0cae65cabecb6fd554b8439a5162a0d6eca55");
  assert.equal(sdk.noticeSha256["NOTICE.txt"], "106423785c5b7eba0a8e61d1837f2132e9c828e20ad530f565d981c1df60dd90");
  assert.equal(draft.match(/^=== Upstream .+ ===$/gm)?.length, 5, "Pinned upstream file sections missing");

  // A corrupted lock hash must fail before processing any texts.
  index.lockHashes.cargo = "0".repeat(64);
  writeFileSync(indexPath, JSON.stringify(index));
  run("scripts/prepare-notices-draft.mjs", [dir], "Lockfile changed; regenerate license inventory");
  writeFileSync(indexPath, originalIndex);

  // A modified local license must fail before accessing the upstream network.
  const copy = [...index.rust, ...index.npm].flatMap(pkg => pkg.evidence.files)
    .find(file => file.status === "read" && /^\d{5,}\.license$/.test(file.reviewCopy ?? ""));
  assert.ok(copy, "No license copy to test");
  writeFileSync(join(dir, copy.reviewCopy), "Synthetic corrupted review file");
  run("scripts/prepare-notices-draft.mjs", [dir], "Review file hash mismatch");
  console.log("License draft verification: generation, five pinned files and two rejection cases passed");
} finally {
  for (const name of created()) rmSync(join(root, name), { recursive: true, force: true });
}
