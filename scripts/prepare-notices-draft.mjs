import { readFileSync, writeFileSync, lstatSync } from "node:fs";
import { join, resolve } from "node:path";
import { createHash } from "node:crypto";

// Pinned upstream files identified from exact source revisions; not a legal approval.
const pins = [
  {
    "packages": [
      "alloc-stdlib@0.3.0"
    ],
    "repo": "dropbox/rust-alloc-no-stdlib",
    "revision": "0a81fd6928ea3b33c8cd484aa4575d50ffb98012",
    "path": "LICENSE",
    "blob": "cd496ba72eb37e83a44958358d1f89a8a28cbc15"
  },
  {
    "packages": [
      "tauri-plugin@2.8.1"
    ],
    "repo": "tauri-apps/tauri",
    "revision": "e8a798648533627cda58889c09ec970a47e56dc8",
    "path": "LICENSE-MIT",
    "blob": "b08530d59433b3060f4fad8751ac2610c0b0aff3"
  },
  {
    "packages": [
      "tauri-plugin@2.8.1"
    ],
    "repo": "tauri-apps/tauri",
    "revision": "e8a798648533627cda58889c09ec970a47e56dc8",
    "path": "LICENSE-APACHE-2.0",
    "blob": "f433b1a53f5b830a205fd2df78e2b34974656c7b"
  },
  {
    "packages": [
      "webview2-com@0.39.1",
      "webview2-com-sys@0.39.1"
    ],
    "repo": "wravery/webview2-rs",
    "revision": "edc2caf886175ccaebe86078c9cfe1ae2a187328",
    "path": "LICENSE",
    "blob": "de9a7e660e173136b351982a34f715af424ff812"
  },
  {
    "packages": [
      "webview2-com-macros@0.8.1"
    ],
    "repo": "wravery/webview2-rs",
    "revision": "dffa41a8a46d3f5565eefbff2de57d38d399f158",
    "path": "LICENSE",
    "blob": "de9a7e660e173136b351982a34f715af424ff812"
  }
];
const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
const decode = bytes => new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
const limit = 64 * 1024 * 1024;
const args = process.argv.slice(2);
if (args.length !== 1) throw new Error("Usage: node scripts/prepare-notices-draft.mjs <license-texts-directory>");
const directory = resolve(args[0]);
const index = JSON.parse(readFileSync(join(directory, "index.json"), "utf8"));
for (const [key, path] of [["cargo", "Cargo.lock"], ["npm", "package-lock.json"]]) {
  if (index.lockHashes?.[key] !== sha256(readFileSync(path))) throw new Error("Lockfile changed; regenerate license inventory");
}
const parts = ["WINMATO-NOTICES-DRAFT-NOT-FOR-DISTRIBUTION\n",
  "Review all included components, notices, source availability and native dependencies.\n",
  "This draft is not a complete or approved third-party notice.\n"];
let total = Buffer.byteLength(parts.join(""));
function append(value) {
  total += Buffer.byteLength(value);
  if (total > limit) throw new Error("Notice draft exceeds size limit");
  parts.push(value);
}
const packages = new Map(index.rust.map(pkg => [pkg.name + "@" + pkg.version, pkg]));
for (const [ecosystem, list] of [["Rust", index.rust], ["npm", index.npm]]) {
  for (const pkg of list) {
    if (!pkg.evidence.installed) continue;
    append("\n=== " + JSON.stringify({ ecosystem, name: pkg.name, version: pkg.version, license: pkg.license }) + " ===\n");
    for (const file of pkg.evidence.files.filter(file => file.status === "read")) {
      if (!/^\d{5,}\.license$/.test(file.reviewCopy ?? "")) throw new Error("Invalid or missing review copy");
      const path = join(directory, file.reviewCopy);
      const stat = lstatSync(path);
      if (!stat.isFile() || stat.size > 4 * 1024 * 1024) throw new Error("Invalid review file");
      const bytes = readFileSync(path);
      if (bytes.length !== file.bytes || sha256(bytes) !== file.sha256) throw new Error("Review file hash mismatch");
      append("\n--- " + JSON.stringify(file.name) + " ---\n" + decode(bytes) + "\n");
    }
  }
}
for (const pin of pins) {
  for (const key of pin.packages) {
    if (packages.get(key)?.sourceRevision !== pin.revision) throw new Error("Pinned source changed; review required");
  }
  const url = "https://raw.githubusercontent.com/" + pin.repo + "/" + pin.revision + "/" + pin.path;
  const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(30000) });
  if (!response.ok || !response.body) throw new Error("Pinned license fetch failed");
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > 4 * 1024 * 1024) throw new Error("Pinned license exceeds size limit");
    chunks.push(chunk);
  }
  const bytes = Buffer.concat(chunks);
  const blob = createHash("sha1").update("blob " + bytes.length + "\0").update(bytes).digest("hex");
  if (blob !== pin.blob) throw new Error("Pinned license Git blob mismatch");
  append("\n=== Upstream " + pin.packages.join(", ") + " ===\n" + url + "\n" + decode(bytes) + "\n");
}
// Source availability candidates for MPL-covered components. Verify the actual
// distribution and source archive availability before approving a final notice.
const mplSourceCandidates = [
  {
    "name": "cssparser",
    "version": "0.38.0",
    "revision": "d128a90e1203fc4afb959420d6dc5e24f77a3191",
    "source": "https://github.com/servo/rust-cssparser/tree/d128a90e1203fc4afb959420d6dc5e24f77a3191",
    "archive": "https://static.crates.io/crates/cssparser/cssparser-0.38.0.crate",
    "archiveSha256": "11119743ad110e8c1bdccd930d7f5c30c99e5fc76a7b63ec9807e84eef0c5f59"
  },
  {
    "name": "cssparser-macros",
    "version": "0.7.1",
    "revision": "d128a90e1203fc4afb959420d6dc5e24f77a3191",
    "source": "https://github.com/servo/rust-cssparser/tree/d128a90e1203fc4afb959420d6dc5e24f77a3191",
    "archive": "https://static.crates.io/crates/cssparser-macros/cssparser-macros-0.7.1.crate",
    "archiveSha256": "d045de693cb712d0b22c6a64be5b953f67b3ce00ab5ad3dd5d8b441886ab8e1a"
  },
  {
    "name": "dtoa-short",
    "version": "0.3.5",
    "revision": "2d905cdb8b2e08163dc0d015f529877fe657b4ef",
    "source": "https://github.com/upsuper/dtoa-short/tree/2d905cdb8b2e08163dc0d015f529877fe657b4ef",
    "archive": "https://static.crates.io/crates/dtoa-short/dtoa-short-0.3.5.crate",
    "archiveSha256": "cd1511a7b6a56299bd043a9c167a6d2bfb37bf84a6dfceaba651168adfb43c87"
  },
  {
    "name": "option-ext",
    "version": "0.2.0",
    "revision": "272f22fc9ea1ac6b08f01704af52c4ac338df4e2",
    "source": "https://github.com/soc/option-ext/tree/272f22fc9ea1ac6b08f01704af52c4ac338df4e2",
    "archive": "https://static.crates.io/crates/option-ext/option-ext-0.2.0.crate",
    "archiveSha256": "04744f49eae99ab78e0d5c0b603ab218f515ea8cfe5a456d7629ad883a3b6e7d"
  },
  {
    "name": "selectors",
    "version": "0.41.0",
    "revision": "34d25f741765a0bdb894f8271852e633299352d8",
    "source": "https://github.com/servo/stylo/tree/34d25f741765a0bdb894f8271852e633299352d8/selectors",
    "archive": "https://static.crates.io/crates/selectors/selectors-0.41.0.crate",
    "archiveSha256": "8322aebea94a6cc288ff884e8a49bdbceef60206c400c6c46d22e62fc4fd91a6"
  }
];
const pinnedMplKeys = new Set(mplSourceCandidates.map(note => note.name + "@" + note.version));
for (const pkg of index.rust) {
  if (/\bMPL-2\.0\b/.test(pkg.license ?? "") &&
      !pinnedMplKeys.has(pkg.name + "@" + pkg.version)) {
    throw new Error("Unreviewed MPL dependency; review required");
  }
}
append("\n=== MPL-2.0 SOURCE AVAILABILITY REVIEW ===\n");
for (const note of mplSourceCandidates) {
  const pkg = packages.get(note.name + "@" + note.version);
  if (pkg?.sourceRevision !== note.revision || pkg.license !== "MPL-2.0") {
    throw new Error("MPL source record changed; review required");
  }
  append(JSON.stringify({ ...note, appNormalWithoutProcMacros: pkg.appNormalWithoutProcMacros }, null, 2) + "\n");
}
append("License: https://www.mozilla.org/MPL/2.0/\n");
append("Archive hashes are recorded from Cargo.lock, not a verification of downloaded archives. Confirm source availability, any modifications and the applicable distribution obligations.\n");
const sdk = {
  package: "Microsoft.Web.WebView2",
  version: "1.0.3800.47",
  packagePage: "https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.3800.47",
  licensePage: "https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.3800.47/License",
  upstreamSource: "https://github.com/wravery/webview2-rs/blob/edc2caf886175ccaebe86078c9cfe1ae2a187328/crates/update-bindings/src/main.rs",
  upstreamBindingsRevision: "edc2caf886175ccaebe86078c9cfe1ae2a187328",
  evidence: "https://github.com/shton-dev/WinMato/actions/runs/53234631999",
  sdkArchiveSha256: "56c9f26bdd07916a2d1949fb58a5c7e434dfa1173577dca879206050c4e718db",
  noticeSha256: {
    "LICENSE.txt": "0af8f1b807512aae39c2ac1aa4d0cae65cabecb6fd554b8439a5162a0d6eca55",
    "NOTICE.txt": "106423785c5b7eba0a8e61d1837f2132e9c828e20ad530f565d981c1df60dd90"
  },
  review: "At 8dafa30 the three x64 loader files in webview2-com-sys 0.39.1 matched the NuGet SDK. Both notice files were separately retrieved and verified against these hashes. MSVC requests WebView2LoaderStatic. Include both original texts and confirm linkage for the submission executable. This generator does not verify the SDK or embed those texts."
};
if (packages.get("webview2-com-sys@0.39.1")?.sourceRevision !== sdk.upstreamBindingsRevision) {
  throw new Error("WebView2 SDK source record changed; review required");
}
append("\n=== WEBVIEW2 SDK REVIEW ===\n" + JSON.stringify(sdk, null, 2) + "\n");
append("\n=== UNRESOLVED REVIEW ITEMS ===\n" + JSON.stringify(index.reviewItems, null, 2) + "\n");
append("\nCheck selectors/MPL source obligations, WebView2 SDK loader redistribution terms, native components, Rust standard library, build-time generated code, and all actual distribution contents.\n");
writeFileSync(join(directory, "THIRD-PARTY-NOTICES-DRAFT.txt"), parts.join(""), { flag: "wx" });
console.log("Local notice draft generated; do not distribute before review.");
