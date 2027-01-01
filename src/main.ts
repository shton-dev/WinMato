import "./style.css";
import { invoke } from "@tauri-apps/api/core";

type TypedValue = { type: string; value: unknown };
type CollectionError = { code: string; message_key: string; detail?: string | null };
type CollectedItem = {
  category_id: string;
  item_id: string;
  instance_id: string | null;
  value: TypedValue | null;
  status: string;
  source: string;
  collected_at: string;
  duration_ms: number | null;
  error: CollectionError | null;
};

const permissionGroups = [
  { key: "addresses", label: "このPCのIPv4・IPv6", items: ["ipv4_address", "ipv6_address"] },
  { key: "dns", label: "DNSサーバー", items: ["dns_server_address"] },
  { key: "gateways", label: "ゲートウェイ", items: ["ipv4_gateway", "ipv6_gateway", "gateway_address"] },
  { key: "dhcp", label: "DHCPサーバー（IPv4）", items: ["dhcp_server_ipv4"] },
  { key: "routes", label: "ルート宛先・次ホップ", items: ["route_destination", "route_next_hop"] },
  { key: "proxy", label: "プロキシ接続先・除外先・PAC URL", items: ["proxy_winhttp_server", "proxy_winhttp_bypass", "proxy_user_server", "proxy_user_bypass", "proxy_pac_url"] },
  { key: "adapter_guid", label: "NICのGUID", items: ["network_adapter_guid"] },
  { key: "adapter_mac", label: "MACアドレス", items: ["network_adapter_mac"] },
];
const groupForItem = new Map(permissionGroups.flatMap(group =>
  group.items.map(id => [id, group.key] as const)
));

const app = document.querySelector<HTMLDivElement>("#app");
if (!app) throw new Error("アプリケーションのルート要素が見つかりません。");

app.innerHTML = `
  <main class="shell">
    <header class="header">
      <div>
        <p class="eyebrow">WINDOWS SYSTEM INFORMATION & DIAGNOSTICS</p>
        <h1>WinMato</h1>
        <p class="subtitle">Windows総合調査ツール</p>
      </div>
      <span class="version" title="Alpha版：現在はPC情報・CPU・Networkに対応">0.1.0-alpha.1</span>
    </header>

    <section class="toolbar" aria-label="調査カテゴリ">
      <div class="tabs" role="tablist" aria-label="調査カテゴリ">
        <button class="tab active" type="button" data-category="pc" role="tab" aria-selected="true">PC情報</button>
        <button class="tab" type="button" data-category="cpu" role="tab" aria-selected="false">CPU</button>
        <button class="tab" type="button" data-category="network" role="tab" aria-selected="false">Network</button>
      </div>
      <div class="toolbar-actions">
        <label for="collection-level">調査レベル</label>
        <select id="collection-level">
          <option value="basic">Basic</option>
          <option value="standard" selected>Standard</option>
          <option value="full">Full</option>
        </select>
        <button id="collect-button" class="primary-button" type="button">調査開始</button>
        <button id="collect-all" class="secondary-button" type="button">一括調査</button>
      </div>
    </section>

    <section id="network-sensitive-panel" class="network-sensitive-panel" hidden>
      <fieldset>
        <legend>取得してCSVに含める機微情報</legend>
        <div class="permissions">
          ${permissionGroups.map(group => `<label><input type="checkbox" autocomplete="off" value="${group.key}">${group.label}</label>`).join("")}
        </div>
      </fieldset>
      <p>調査レベルにかかわらず、選んだ種類だけを次の調査で取得します。チェックを外すと該当する結果を破棄します。別のタブに移るとすべての許可を解除します。保存済みのCSVには影響しません。</p>
    </section>

    <section class="status-panel" aria-live="polite">
      <div>
        <h2 id="category-title">PC情報</h2>
        <p id="category-description">Windows、ハードウェア、メモリ、ストレージ、ディスプレイ、電源情報を調査します。</p>
      </div>
      <output id="runtime-status">Rustとの接続を確認中...</output>
    </section>

    <section class="results-panel">
      <div class="results-heading">
        <h2>調査結果</h2>
        <span id="result-count" aria-live="polite">未調査</span>
        <div class="filters">
          <select id="network-filter" aria-label="ネットワーク項目の分類" hidden>
            <option value="">全分類</option>
            <option value="adapter">アダプター</option>
            <option value="ip">IP・DNS・DHCP</option>
            <option value="route">ルート</option>
            <option value="interface">インターフェース</option>
            <option value="statistics">通信統計</option>
            <option value="proxy">プロキシ</option>
            <option value="vpn">VPN</option>
          </select>
          <input id="search" type="search" aria-label="結果を検索" placeholder="項目・値・インスタンスを検索" autocomplete="off" spellcheck="false">
          <select id="status-filter" aria-label="取得状態">
            <option value="">すべての状態</option>
            <option value="success">成功</option>
            <option value="partial">一部取得</option>
            <option value="missing">対象なし・該当なし</option>
            <option value="failed">エラー・利用不可</option>
          </select>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>項目</th><th>インスタンス</th><th>値</th><th>状態</th><th>取得元</th></tr></thead>
          <tbody id="results-body">
            <tr><td class="empty" colspan="5">「調査開始」を押すと結果が表示されます。</td></tr>
          </tbody>
        </table>
      </div>
    </section>
    <footer>
      <span>このPCの情報を読み取り専用で調査します。</span>
      <div class="export-options"><label for="csv-mode">保存形式</label>
        <select id="csv-mode">
          <option value="japanese">日本語CSV</option>
          <option value="inventory">PC管理台帳CSV</option>
          <option value="detail">詳細CSV（従来形式）</option>
        </select>
        <label for="csv-scope">CSV保存対象</label>
        <select id="csv-scope">
          <option value="all">全タブの全件</option>
          <option value="visible">表示中の行のみ</option>
        </select>
        <span id="export-scope" aria-live="polite">0 件</span>
        <button id="export-button" class="secondary-button" type="button" disabled>CSV保存</button>
      </div>
    </footer>
    <dialog id="inventory-dialog">
      <form method="dialog">
        <h2>PC管理台帳の管理情報</h2>
        <p>すべて任意入力。未入力の項目は空欄で保存します。</p>
        <p><label>管理番号 <input name="managementNumber" type="text"></label></p>
        <p><label>会社名 <input name="company" type="text"></label></p>
        <p><label>拠点 <input name="site" type="text"></label></p>
        <p><label>所属部署 <input name="department" type="text"></label></p>
        <p><label>使用者 <input name="user" type="text"></label></p>
        <p><label>設置場所 <input name="location" type="text"></label></p>
        <button type="submit" value="save">保存先を選択</button>
        <button type="submit" value="cancel">キャンセル</button>
      </form>
    </dialog>
  </main>
`;

const status = document.querySelector<HTMLOutputElement>("#runtime-status");
const button = document.querySelector<HTMLButtonElement>("#collect-button");
const body = document.querySelector<HTMLTableSectionElement>("#results-body");
const count = document.querySelector<HTMLSpanElement>("#result-count");
const title = document.querySelector<HTMLHeadingElement>("#category-title");
const description = document.querySelector<HTMLParagraphElement>("#category-description");
const tabs = [...document.querySelectorAll<HTMLButtonElement>("[data-category]")];
const levelSelect = document.querySelector<HTMLSelectElement>("#collection-level");
const exportButton = document.querySelector<HTMLButtonElement>("#export-button");
const networkSensitivePanel = document.querySelector<HTMLElement>("#network-sensitive-panel");
const permissionInputs = [...document.querySelectorAll<HTMLInputElement>(".permissions input")];
const collectAllButton = document.querySelector<HTMLButtonElement>("#collect-all")!;
const search = document.querySelector<HTMLInputElement>("#search")!;
const statusFilter = document.querySelector<HTMLSelectElement>("#status-filter")!;
const networkFilter = document.querySelector<HTMLSelectElement>("#network-filter")!;
const csvScope = document.querySelector<HTMLSelectElement>("#csv-scope")!;
const csvMode = document.querySelector<HTMLSelectElement>("#csv-mode")!;
const inventoryDialog = document.querySelector<HTMLDialogElement>("#inventory-dialog")!;
const inventoryForm = inventoryDialog.querySelector<HTMLFormElement>("form")!;

function requestInventoryFields(): Promise<string[] | null> {
  inventoryForm.reset();
  inventoryDialog.returnValue = "";
  return new Promise(resolve => {
    inventoryDialog.addEventListener("close", () => {
      const data = new FormData(inventoryForm);
      const fields = inventoryDialog.returnValue === "save"
        ? ["managementNumber", "site", "company", "user", "department", "location"]
          .map(name => String(data.get(name) ?? ""))
        : null;
      inventoryForm.reset();
      resolve(fields);
    }, { once: true });
    inventoryDialog.showModal();
  });
}
const exportScope = document.querySelector<HTMLElement>("#export-scope")!;

let currentCategory = "pc";
let isCollecting = false;
let isExporting = false;
const revisions = new Map<string, number>();
let permissionUpdates = Promise.resolve();
let permissionSyncFailed = false;
let isInitializing = true;
let initializationFailed = false;
let pendingPermissionGrants = 0;

function queuePermissionUpdate(group: string, enabled: boolean): void {
  const revision = revisions.get(group) ?? 0;
  if (enabled) {
    pendingPermissionGrants += 1;
    updateExportButton();
  }
  permissionUpdates = permissionUpdates.then(async () => {
    try {
      // A request invalidated before the native prompt must not grant permission.
      if (enabled && (permissionSyncFailed || (revisions.get(group) ?? 0) !== revision)) return;
      const approved = await invoke<boolean>("set_network_permission", { group, enabled });
      if (typeof approved !== "boolean" || (!enabled && approved)) {
        throw new Error("取得許可の応答が不正です");
      }
      if (enabled && !approved && (revisions.get(group) ?? 0) === revision) {
        const input = permissionInputs.find(input => input.value === group);
        if (input) {
          revokePermission(input);
          renderResults();
        }
      }
    } catch {
      const firstFailure = !permissionSyncFailed;
      permissionSyncFailed = true;
      // A failed synchronization makes every local grant untrustworthy.
      for (const input of permissionInputs) {
        input.checked = false;
        revisions.set(input.value, (revisions.get(input.value) ?? 0) + 1);
      }
      const stored = resultsByCategory.get("network");
      if (stored) resultsByCategory.set("network", stored.filter(item => !groupForItem.has(item.item_id)));
      search.value = "";
      renderResults();
      if (status) {
        status.textContent = "取得許可を同期できません。アプリを再起動してください。";
        status.dataset.state = "error";
      }
      // Best effort only: never restore operation after a synchronization failure.
      if (firstFailure) {
        await Promise.allSettled(permissionInputs.map(input =>
          invoke<boolean>("set_network_permission", { group: input.value, enabled: false })
        ));
      }
    } finally {
      if (enabled) pendingPermissionGrants -= 1;
      updateExportButton();
    }
  });
}

async function waitForPermissionUpdates(): Promise<void> {
  let pending: Promise<void>;
  do {
    pending = permissionUpdates;
    await pending;
  } while (pending !== permissionUpdates);
  if (permissionSyncFailed) throw new Error("取得許可を同期できません。アプリを再起動してください。");
}
const resultsByCategory = new Map<string, CollectedItem[]>();

const categoryInfo: Record<string, { title: string; description: string }> = {
  pc: { title: "PC情報", description: "Windows、ハードウェア、メモリ、ストレージ、ディスプレイ、電源情報を調査します。" },
  cpu: { title: "CPU", description: "CPUパッケージ、メーカー、コア数、クロック、キャッシュ、仮想化支援情報を調査します。" },
  network: { title: "Network", description: "IP設定、DNS、DHCP、ルート、通信統計、プロキシ設定の状態を調査します。" },
};

let labels: Record<string, string> = {};

const statusLabels: Record<string, string> = {
  success: "成功", partial: "一部取得", unavailable: "利用不可", access_denied: "アクセス拒否",
  unsupported: "非対応", not_present: "対象なし", not_applicable: "該当なし",
  timed_out: "タイムアウト", cancelled: "キャンセル", error: "エラー",
};

const numberFormat = new Intl.NumberFormat("ja-JP", { maximumFractionDigits: 2 });

function valueText(item: CollectedItem): string {
  if (!item.value) return "—";
  const value = item.value.value;
  if (item.value.type === "version" && typeof value === "object" && value !== null && "display" in value) {
    return typeof value.display === "string" ? value.display : "—";
  }
  if (item.value.type === "boolean") return value === true ? "はい" : value === false ? "いいえ" : "—";
  if ((item.value.type === "bytes" || item.item_id.startsWith("network_bytes_")) && typeof value === "number") return `${numberFormat.format(value)} byte`;
  if (item.value.type === "duration_ms" && typeof value === "number") {
    if ((item.item_id === "route_valid_lifetime" || item.item_id === "route_preferred_lifetime") && value === 4_294_967_295_000) return "無期限";
    return `${numberFormat.format(value)} ms`;
  }
  if (typeof value === "number") {
    const unit = item.item_id === "network_adapter_speed" ? " bps" : "";
    return numberFormat.format(value) + unit;
  }
  return String(value);
}

function matchesStatus(status: string): boolean {
  const missing = status === "not_present" || status === "not_applicable";
  switch (statusFilter.value) {
    case "missing": return missing;
    case "failed": return !missing && status !== "success" && status !== "partial";
    case "": return true;
    default: return status === statusFilter.value;
  }
}

function networkGroup(id: string): string {
  if (id.startsWith("network_adapter_") || id.startsWith("virtual_adapter_")) return "adapter";
  if (id.startsWith("vpn_")) return "vpn";
  if (id.startsWith("network_")) return "statistics";
  if (id.startsWith("route_")) return "route";
  if (id.startsWith("interface_")) return "interface";
  if (id.startsWith("proxy_")) return "proxy";
  return "ip";
}

function visibleItems(): CollectedItem[] {
  const all = resultsByCategory.get(currentCategory) ?? [];
  const query = search.value.trim().toLowerCase();
  return all.filter(item =>
    matchesStatus(item.status) &&
    (!networkFilter.value || networkGroup(item.item_id) === networkFilter.value) &&
    (!query || [item.item_id, labels[item.item_id], item.instance_id, valueText(item), item.source]
      .some(field => field?.toLowerCase().includes(query))));
}

function renderResults(): void {
  if (!body || !count) return;
  const stored = resultsByCategory.get(currentCategory);
  const all = stored ?? [];
  const items = visibleItems();
  updateExportButton();
  body.replaceChildren();
  const ok = items.filter(item => item.status === "success").length;
  const partial = items.filter(item => item.status === "partial").length;
  count.textContent = stored ? `${items.length} / ${all.length} 件表示　成功 ${ok}　一部取得 ${partial}` : "未調査";
  if (items.length === 0) {
    const row = body.insertRow();
    const cell = row.insertCell();
    cell.colSpan = 5;
    cell.className = "empty";
    cell.textContent = !stored ? "「調査開始」でこのカテゴリを、「一括調査」で全カテゴリを調査します。"
      : all.length ? "条件に一致する結果がありません。" : "取得結果がありません。";
    return;
  }

  for (const item of items) {
    const row = body.insertRow();
    const cells = Array.from({ length: 5 }, () => row.insertCell());
    cells[0].textContent = labels[item.item_id] ?? item.item_id;
    cells[1].textContent = item.instance_id ?? "—";
    cells[2].textContent = valueText(item);
    cells[3].textContent = statusLabels[item.status] ?? item.status;
    cells[3].className = `status status-${item.status}`;
    cells[4].textContent = item.source;
    if (item.error?.detail) cells[3].title = item.error.detail;
  }
}

function grantedPermissions(): Map<string, number> {
  return new Map(permissionInputs.filter(input => input.checked)
    .map(input => [input.value, revisions.get(input.value) ?? 0]));
}

function revokePermission(input: HTMLInputElement): void {
  input.checked = false;
  const key = input.value;
  revisions.set(key, (revisions.get(key) ?? 0) + 1);
  queuePermissionUpdate(key, false);
  const stored = resultsByCategory.get("network");
  if (stored) resultsByCategory.set("network", stored.filter(item => groupForItem.get(item.item_id) !== key));
  search.value = "";
}

function setCategory(category: string): void {
  if (isExporting || pendingPermissionGrants > 0 || !Object.hasOwn(categoryInfo, category)) return;
  if (category === currentCategory) return;
  if (currentCategory === "network") permissionInputs.forEach(revokePermission);
  search.value = "";
  statusFilter.value = "";
  networkFilter.value = "";
  networkFilter.hidden = category !== "network";
  currentCategory = category;
  const info = categoryInfo[category];
  if (title) title.textContent = info.title;
  if (description) description.textContent = info.description;
  for (const tab of tabs) {
    const selected = tab.dataset.category === category;
    tab.classList.toggle("active", selected);
    tab.setAttribute("aria-selected", String(selected));
  }
  if (networkSensitivePanel) networkSensitivePanel.hidden = category !== "network";
  renderResults();
}

async function collect(categories: string[]): Promise<void> {
  if (!button || !status || isCollecting || isExporting || pendingPermissionGrants > 0 || permissionSyncFailed || isInitializing || initializationFailed) return;
  isCollecting = true;
  const level = levelSelect?.value ?? "standard";
  const initial = grantedPermissions();
  const failures: string[] = [];
  let total = 0;
  let incomplete = 0;
  updateExportButton();
  status.dataset.state = "working";
  try {
    for (const [index, category] of categories.entries()) {
      const title = categoryInfo[category].title;
      status.textContent = `${index + 1} / ${categories.length}　${title} を調査中…`;
      // 待機中や実行中に解除して再許可した情報は、次回の調査まで使わない。
      const permissions = category === "network"
        ? [...grantedPermissions()].filter(([key, revision]) => initial.get(key) === revision)
        : [];
      try {
        await waitForPermissionUpdates();
        const items = await invoke<CollectedItem[]>("collect_category", {
          categoryId: category,
          collectionLevel: level,
          networkPermissions: permissions.map(([key]) => key),
        });
        if (!Array.isArray(items) || items.some(item => !item || item.category_id !== category)) {
          throw new Error("調査結果のカテゴリが不正です");
        }
        const current = grantedPermissions();
        const retained = items.filter(item => {
          const key = groupForItem.get(item.item_id);
          return !key || permissions.some(([group, revision]) => group === key && current.get(key) === revision);
        });
        resultsByCategory.set(category, retained);
        total += retained.length;
        incomplete += retained.filter(item => item.status !== "success" &&
          item.status !== "not_present" && item.status !== "not_applicable").length;
      } catch (error) {
        resultsByCategory.delete(category);
        failures.push(`${title}（${String(error)}）`);
      }
      if (currentCategory === category) renderResults();
      // Preserve the restart warning and do not start another collection after a sync failure.
      if (permissionSyncFailed) return;
    }
    const scope = categories.length > 1 ? "一括調査" : categoryInfo[categories[0]].title;
    status.textContent = `${scope} ${failures.length === categories.length ? "失敗" : failures.length ? "一部失敗" : "完了"}　${total} 件（エラー・一部取得など ${incomplete} 件）` +
      (failures.length ? `　失敗　${failures.join("、")}` : "");
    status.dataset.state = failures.length ? "error" : incomplete ? "working" : "success";
  } finally {
    isCollecting = false;
    updateExportButton();
  }
}

function updateExportButton(): void {
  const confirming = pendingPermissionGrants > 0;
  const busy = isCollecting || isExporting || confirming || permissionSyncFailed || isInitializing || initializationFailed;
  if (button) button.disabled = busy;
  collectAllButton.disabled = busy;
  if (levelSelect) levelSelect.disabled = busy;
  for (const input of permissionInputs) input.disabled = isExporting || confirming || permissionSyncFailed || isInitializing || initializationFailed || (isCollecting && !input.checked);
  for (const tab of tabs) tab.disabled = isExporting || confirming;
  for (const control of [search, statusFilter, networkFilter, csvScope, csvMode]) control.disabled = isExporting;
  csvScope.disabled = isExporting || csvMode.value === "inventory";
  const total = csvMode.value !== "inventory" && csvScope.value === "visible" ? visibleItems().length
    : [...resultsByCategory.values()].reduce((sum, items) => sum + items.length, 0);
  if (exportButton) exportButton.disabled = !total || busy;
  exportScope.textContent = csvMode.value === "inventory" && total > 0 ? "1台分（全取得済み項目から抽出）" : `${total} 件`;
}

async function exportResults(): Promise<void> {
  if (!exportButton || isExporting || isCollecting || pendingPermissionGrants > 0 || permissionSyncFailed || isInitializing || initializationFailed) return;
  const keys = (csvMode.value !== "inventory" && csvScope.value === "visible" ? visibleItems() : [...resultsByCategory.values()].flat())
    .map(item => [item.category_id, item.item_id, item.instance_id]);
  if (keys.length === 0) return;

  isExporting = true;
  updateExportButton();
  exportButton.textContent = "保存中...";
  if (status) {
    status.textContent = "CSVを準備しています...";
    status.dataset.state = "working";
  }
  try {
    const inventoryFields = csvMode.value === "inventory" ? await requestInventoryFields() : null;
    if (csvMode.value === "inventory" && inventoryFields === null) {
      if (status) {
        status.textContent = "CSV保存をキャンセルしました。";
        status.dataset.state = "working";
      }
      return;
    }
    await waitForPermissionUpdates();
    const savedPath = await invoke<string | null>("export_csv", {
      keys,
      mode: csvMode.value,
      inventoryFields,
      networkPermissions: [...grantedPermissions().keys()],
    });
    if (status) {
      status.textContent = savedPath ? `CSVを保存しました: ${savedPath}` : "CSV保存をキャンセルしました。";
      status.dataset.state = savedPath ? "success" : "working";
    }
  } catch (error) {
    if (status && !permissionSyncFailed) {
      status.textContent = `CSV保存に失敗しました: ${String(error)}`;
      status.dataset.state = "error";
    }
  } finally {
    isExporting = false;
    exportButton.textContent = "CSV保存";
    updateExportButton();
  }
}

for (const tab of tabs) {
  tab.addEventListener("click", () => setCategory(tab.dataset.category ?? "pc"));
}
for (const input of permissionInputs) {
  input.checked = false;
  queuePermissionUpdate(input.value, false);
  input.addEventListener("change", () => {
    if (!input.checked) {
      revokePermission(input);
      renderResults();
    } else {
      queuePermissionUpdate(input.value, true);
    }
  });
}
search.addEventListener("input", renderResults);
statusFilter.addEventListener("change", renderResults);
networkFilter.addEventListener("change", renderResults);
csvScope.addEventListener("change", updateExportButton);
csvMode.addEventListener("change", updateExportButton);
button?.addEventListener("click", () => void collect([currentCategory]));
collectAllButton.addEventListener("click", () => void collect(Object.keys(categoryInfo)));
exportButton?.addEventListener("click", () => void exportResults());

updateExportButton();
if (status) {
  void waitForPermissionUpdates()
    .then(() => invoke<Record<string, string>>("item_labels"))
    .then(names => {
      labels = names;
      renderResults();
      if (!status.dataset.state) {
        status.textContent = "調査を開始できます";
        status.dataset.state = "success";
      }
    })
    .catch(() => {
      initializationFailed = true;
      if (!permissionSyncFailed) {
        status.textContent = "初期化に失敗しました。Tauriアプリを再起動してください。";
        status.dataset.state = "error";
      }
    })
    .finally(() => {
      isInitializing = false;
      updateExportButton();
    });
}
