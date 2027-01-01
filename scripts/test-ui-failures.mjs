import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import { createRequire } from "node:module";

const ts = createRequire(import.meta.url)("typescript");
assert.ok(ts.ScriptTarget?.ES2022 !== undefined && ts.ModuleKind?.CommonJS !== undefined && typeof ts.transpileModule === "function", "TypeScript compiler API unavailable");

const source = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
});

function node(value = "") {
  return {
    value, disabled: false, checked: false, textContent: "", dataset: {},
    classList: { toggle() {} },
    setAttribute() {}, addEventListener() {}, replaceChildren() {},
    insertRow() { return { insertCell: () => node() }; },
    querySelector() { return node(); },
  };
}

function setup(invoke) {
  const elements = new Map([
    ["#collection-level", node("standard")],
    ["#csv-mode", node("japanese")],
    ["#csv-scope", node("all")],
  ]);
  const inputs = ["addresses", "dns", "gateways", "dhcp", "routes", "proxy", "adapter_guid", "adapter_mac"].map(node);
  const tabs = ["pc", "cpu", "network"].map(category => ({ ...node(), dataset: { category } }));
  const document = {
    querySelector(selector) {
      if (!elements.has(selector)) elements.set(selector, node());
      return elements.get(selector);
    },
    querySelectorAll(selector) {
      if (selector === ".permissions input") return inputs;
      if (selector === "[data-category]") return tabs;
      throw new Error("Unexpected selector: " + selector);
    },
  };
  const context = vm.createContext({
    document, exports: {},
    require(id) {
      if (id === "./style.css") return {};
      if (id === "@tauri-apps/api/core") return { invoke };
      throw new Error("Unexpected import: " + id);
    },
  });
  vm.runInContext(outputText, context, { filename: "main.ts" });
  return {
    element: selector => elements.get(selector),
    inputs,
    run: code => vm.runInContext(code, context),
  };
}

const flush = () => new Promise(resolve => setImmediate(resolve));
function assertBlocked(ui) {
  for (const selector of ["#collect-button", "#collect-all", "#collection-level", "#export-button"]) {
    assert.equal(ui.element(selector).disabled, true, selector);
  }
  assert.ok(ui.inputs.every(input => input.disabled));
}

test("startup blocks operations until permission sync and labels finish", async () => {
  let release;
  const calls = [];
  const ui = setup(async (command, args) => {
    calls.push(command);
    if (command === "set_network_permission") {
      assert.equal(args.enabled, false);
      return false;
    }
    if (command === "item_labels") return new Promise(resolve => { release = resolve; });
    throw new Error("Unexpected command");
  });
  assertBlocked(ui);
  await flush();
  assert.equal(calls.filter(command => command === "set_network_permission").length, 8);
  assert.equal(calls.at(-1), "item_labels");
  assertBlocked(ui);
  release({});
  await flush();
  assert.equal(ui.element("#collect-button").disabled, false);
  assert.equal(ui.element("#export-button").disabled, true);
  assert.equal(ui.element("#runtime-status").dataset.state, "success");
});

test("label loading failure keeps operations blocked", async () => {
  const ui = setup(async command => {
    if (command === "set_network_permission") return false;
    if (command === "item_labels") throw new Error("test initialization failure");
    throw new Error("Unexpected command");
  });
  await flush();
  assertBlocked(ui);
  assert.equal(ui.element("#runtime-status").dataset.state, "error");
  assert.match(ui.element("#runtime-status").textContent, /初期化に失敗/);
});

test("startup permission failure prevents label loading", async () => {
  let labelsCalled = false;
  const ui = setup(async command => {
    if (command === "set_network_permission") throw new Error("test sync failure");
    if (command === "item_labels") labelsCalled = true;
    throw new Error("Unexpected command");
  });
  await flush();
  assertBlocked(ui);
  assert.equal(labelsCalled, false);
  assert.match(ui.element("#runtime-status").textContent, /取得許可を同期できません/);
});

test("permission sync failure clears all local grants and sensitive results", async () => {
  let fail = false;
  const ui = setup(async (command, args) => {
    if (command === "set_network_permission") {
      if (fail) throw new Error("test sync failure");
      return args.enabled;
    }
    if (command === "item_labels") return {};
    if (command === "collect_category") {
      return ["ipv4_address", "dns_server_address", "network_adapter_name"].map(item_id => ({
        category_id: "network", item_id, instance_id: null, value: { type: "string", value: "test" },
        status: "success", source: "test", collected_at: "", duration_ms: null, error: null,
      }));
    }
    throw new Error("Unexpected command");
  });
  await flush();
  ui.run('setCategory("network")');
  ui.inputs[0].checked = true;
  ui.run('queuePermissionUpdate("addresses", true)');
  await flush();
  ui.inputs[1].checked = true;
  ui.run('queuePermissionUpdate("dns", true)');
  await flush();
  await ui.run('collect(["network"])');
  assert.equal(ui.run('resultsByCategory.get("network").length'), 3);
  ui.element("#search").value = "test";
  fail = true;
  ui.run("revokePermission(permissionInputs[0])");
  await flush();
  assertBlocked(ui);
  assert.ok(ui.inputs.every(input => !input.checked));
  assert.equal(ui.element("#search").value, "");
  assert.equal(ui.run('resultsByCategory.get("network").map(item => item.item_id).join(",")'), "network_adapter_name");
  assert.match(ui.element("#runtime-status").textContent, /取得許可を同期できません/);
});

test("in-flight collection cannot restore revoked data or hide restart warning", async () => {
  let fail = false;
  let release;
  const ui = setup(async (command, args) => {
    if (command === "set_network_permission") {
      if (fail) throw new Error("test sync failure");
      return args.enabled;
    }
    if (command === "item_labels") return {};
    if (command === "collect_category") return new Promise(resolve => { release = resolve; });
    throw new Error("Unexpected command");
  });
  await flush();
  ui.run('setCategory("network")');
  ui.inputs[0].checked = true;
  ui.run('queuePermissionUpdate("addresses", true)');
  await flush();
  const pending = ui.run('collect(["network"])');
  await flush();
  assert.equal(typeof release, "function");
  fail = true;
  ui.run("revokePermission(permissionInputs[0])");
  await flush();
  release([{
    category_id: "network", item_id: "ipv4_address", instance_id: null,
    value: { type: "string", value: "test" }, status: "success",
    source: "test", collected_at: "", duration_ms: null, error: null,
  }]);
  await pending;
  assertBlocked(ui);
  assert.equal(ui.run('resultsByCategory.get("network").length'), 0);
  assert.equal(ui.element("#runtime-status").dataset.state, "error");
  assert.match(ui.element("#runtime-status").textContent, /取得許可を同期できません/);
});

test("CSV export does not proceed or replace restart warning after permission sync failure", async () => {
  let fail = false;
  let exported = false;
  const ui = setup(async (command, args) => {
    if (command === "set_network_permission") {
      if (fail) throw new Error("test sync failure");
      return args.enabled;
    }
    if (command === "item_labels") return {};
    if (command === "collect_category") return [{
      category_id: "pc", item_id: "computer_name", instance_id: null,
      value: { type: "string", value: "test" }, status: "success",
      source: "test", collected_at: "", duration_ms: null, error: null,
    }];
    if (command === "export_csv") exported = true;
    throw new Error("Unexpected command");
  });
  await flush();
  await ui.run('collect(["pc"])');
  fail = true;
  ui.run('queuePermissionUpdate("addresses", false)');
  await ui.run("exportResults()");
  assert.equal(exported, false);
  assertBlocked(ui);
  assert.equal(ui.element("#runtime-status").dataset.state, "error");
  assert.equal(ui.element("#runtime-status").textContent,
    "取得許可を同期できません。アプリを再起動してください。");
});

for (const response of [true, null, "false"]) {
  test("startup rejects invalid revocation response: " + String(response), async () => {
    let labelsCalled = false;
    const ui = setup(async command => {
      if (command === "set_network_permission") return response;
      if (command === "item_labels") labelsCalled = true;
      throw new Error("Unexpected command");
    });
    await flush();
    assertBlocked(ui);
    assert.equal(labelsCalled, false);
    assert.ok(ui.inputs.every(input => !input.checked));
    assert.match(ui.element("#runtime-status").textContent, /取得許可を同期できません/);
  });
}

test("collection rejects a response belonging to another category", async () => {
  const ui = setup(async (command, args) => {
    if (command === "set_network_permission") return args.enabled;
    if (command === "item_labels") return {};
    if (command === "collect_category") return [{
      category_id: "cpu", item_id: "computer_name", instance_id: null,
      value: { type: "string", value: "test" }, status: "success",
      source: "test", collected_at: "", duration_ms: null, error: null,
    }];
    throw new Error("Unexpected command");
  });
  await flush();
  await ui.run('collect(["pc"])');
  assert.equal(ui.run('resultsByCategory.has("pc")'), false);
  assert.equal(ui.element("#export-button").disabled, true);
  assert.equal(ui.element("#runtime-status").dataset.state, "error");
  assert.match(ui.element("#runtime-status").textContent, /調査結果のカテゴリが不正/);
});

test("sync failure attempts to revoke every backend permission without reopening operations", async () => {
  let failNext = false;
  const revocations = [];
  const ui = setup(async (command, args) => {
    if (command === "item_labels") return {};
    if (command === "set_network_permission") {
      if (failNext) {
        failNext = false;
        throw new Error("test sync failure");
      }
      if (!args.enabled) revocations.push(args.group);
      return args.enabled;
    }
    throw new Error("Unexpected command");
  });
  await flush();
  revocations.length = 0;
  failNext = true;
  ui.run('queuePermissionUpdate("addresses", false)');
  await flush();
  assert.deepEqual(revocations.sort(), ui.inputs.map(input => input.value).sort());
  assertBlocked(ui);
  assert.match(ui.element("#runtime-status").textContent, /取得許可を同期できません/);
});
