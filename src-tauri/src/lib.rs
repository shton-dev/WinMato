use std::{
    fs::OpenOptions,
    io::Write,
    path::PathBuf,
    sync::{
        Arc, Mutex,
        atomic::{AtomicU8, Ordering},
    },
};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
use winmato_collectors::{cpu::CpuCollector, network::NetworkCollector, pc::PcCollector};
use winmato_core::{
    CategoryId, CollectedItem, CollectionLevel, CollectionSession, Collector, InstanceId, ItemId,
    MetadataRegistry, ProviderContext, ProviderRegistry, Sensitivity, builtin_registry,
};
use winmato_export_csv::{InventoryFields, export_with_inventory_fields as build_csv};
use winmato_platform_windows::{
    WindowsSystemProvider, cpu::CpuWmiProvider, network::NetworkWmiProvider,
    wmi::WmiHardwareProvider,
};

// IPC経由の調査・保存を直列化し、重複した要求は待機させず拒否する。
const OPERATION_IDLE: u8 = 0;
const OPERATION_BUSY: u8 = 1;
const OPERATION_FAILED: u8 = 2;
static OPERATION: AtomicU8 = AtomicU8::new(OPERATION_IDLE);

struct OperationGuard;

impl Drop for OperationGuard {
    fn drop(&mut self) {
        // パニック後は内部状態を信用せず、再起動まで操作を拒否する。
        let state = if std::thread::panicking() {
            OPERATION_FAILED
        } else {
            OPERATION_IDLE
        };
        OPERATION.store(state, Ordering::Release);
    }
}
const GROUPS: [&str; 8] = [
    "addresses",
    "dns",
    "gateways",
    "dhcp",
    "routes",
    "proxy",
    "adapter_guid",
    "adapter_mac",
];

struct SessionState {
    items: Vec<CollectedItem>,
    enabled: [bool; 8],
    revisions: [u64; 8],
}

static SESSION: Mutex<SessionState> = Mutex::new(SessionState {
    items: Vec::new(),
    enabled: [false; 8],
    revisions: [0; 8],
});

fn group_index(group: &str) -> Option<usize> {
    GROUPS.iter().position(|name| *name == group)
}

fn session_guard() -> Result<std::sync::MutexGuard<'static, SessionState>, String> {
    SESSION.lock().map_err(|_| "内部状態が異常です".into())
}

fn validate_permissions(permissions: &[String]) -> Result<(), String> {
    if permissions.len() > GROUPS.len()
        || permissions.iter().enumerate().any(|(index, permission)| {
            !GROUPS.contains(&permission.as_str()) || permissions[..index].contains(permission)
        })
    {
        return Err("不正な取得許可です".into());
    }
    Ok(())
}

fn operation_guard() -> Result<OperationGuard, String> {
    match OPERATION.compare_exchange(
        OPERATION_IDLE,
        OPERATION_BUSY,
        Ordering::Acquire,
        Ordering::Relaxed,
    ) {
        Ok(_) => Ok(OperationGuard),
        Err(OPERATION_BUSY) => Err("別の調査または保存が実行中です".into()),
        Err(_) => Err("内部状態が異常です。アプリを再起動してください".into()),
    }
}

#[tauri::command]
fn item_labels() -> Result<std::collections::BTreeMap<String, String>, String> {
    let metadata = builtin_registry().map_err(|error| error.to_string())?;
    Ok(metadata
        .items()
        .filter_map(|definition| {
            let id = definition.id.as_str();
            let label = winmato_export_csv::item_name(id);
            (label != id).then(|| (id.to_string(), label.to_string()))
        })
        .collect())
}

// 調査とCSV保存で同じ許可リストを使用する。Fullでも自動許可しない。
fn allowed_network_item(id: &str, permissions: &[String]) -> bool {
    let Some(group) = network_item_group(id) else {
        return false;
    };
    permissions.iter().any(|permission| permission == group)
}

fn network_item_group(id: &str) -> Option<&'static str> {
    Some(match id {
        "ipv4_address" | "ipv6_address" => "addresses",
        "dns_server_address" => "dns",
        "ipv4_gateway" | "ipv6_gateway" | "gateway_address" => "gateways",
        "dhcp_server_ipv4" => "dhcp",
        "route_destination" | "route_next_hop" => "routes",
        "network_adapter_guid" => "adapter_guid",
        "network_adapter_mac" => "adapter_mac",
        "proxy_winhttp_server"
        | "proxy_winhttp_bypass"
        | "proxy_user_server"
        | "proxy_user_bypass"
        | "proxy_pac_url" => "proxy",
        _ => return None,
    })
}

fn item_group_index(item: &CollectedItem) -> Option<usize> {
    network_item_group(item.item_id.as_str()).and_then(group_index)
}

impl SessionState {
    fn set_permission(&mut self, index: usize, enabled: bool) {
        if !enabled || self.enabled[index] != enabled {
            self.revisions[index] = self.revisions[index].wrapping_add(1);
            self.items
                .retain(|item| item_group_index(item) != Some(index));
        }
        self.enabled[index] = enabled;
    }

    fn still_allowed(&self, item: &CollectedItem, revisions: &[u64; 8]) -> bool {
        item_group_index(item)
            .is_none_or(|index| self.enabled[index] && self.revisions[index] == revisions[index])
    }
}

const GROUP_LABELS: [&str; 8] = [
    "このPCのIPv4・IPv6",
    "DNSサーバー",
    "ゲートウェイ",
    "DHCPサーバー（IPv4）",
    "ルート宛先・次ホップ",
    "プロキシ接続先・除外先・PAC URL",
    "NICのGUID",
    "MACアドレス",
];

#[tauri::command]
async fn set_network_permission(
    window: tauri::WebviewWindow,
    group: String,
    enabled: bool,
) -> Result<bool, String> {
    let index = group_index(&group).ok_or("不明な取得許可です")?;
    if !enabled {
        session_guard()?.set_permission(index, false);
        return Ok(false);
    }
    let guard = operation_guard()?;
    tauri::async_runtime::spawn_blocking(move || {
        let _guard = guard;
        let revision = {
            let session = session_guard()?;
            if session.enabled[index] {
                return Ok(true);
            }
            session.revisions[index]
        };
        // 許可の内容はWebViewから受け取らず、Rustが固定文言で確認する。
        let approved = window
            .dialog()
            .message(format!(
                "{}を取得し、選択したCSVに保存できるようにしますか？\n許可はNetworkタブを離れるまで有効です。",
                GROUP_LABELS[index]
            ))
            .title("WinMato - 取得許可")
            .parent(&window)
            .kind(MessageDialogKind::Warning)
            .buttons(MessageDialogButtons::OkCancelCustom(
                "許可する".into(),
                "許可しない".into(),
            ))
            .blocking_show();
        let mut session = session_guard()?;
        if approved && session.revisions[index] == revision {
            session.set_permission(index, true);
            Ok(true)
        } else {
            Ok(false)
        }
    })
    .await
    .map_err(|error| error.to_string())?
}

fn requested_items_for_category(
    metadata: &MetadataRegistry,
    category_id: &CategoryId,
    level: CollectionLevel,
    network_permissions: &[String],
) -> Result<Vec<ItemId>, String> {
    let mut requested: Vec<ItemId> = metadata
        .items_for_level(level)
        .filter(|definition| {
            definition.category_id == *category_id
                && definition.sensitivity != Sensitivity::Sensitive
        })
        .map(|definition| definition.id.clone())
        .collect();
    if category_id.as_str() == "network" {
        requested.extend(
            metadata
                .category_items(category_id)
                .filter(|item| {
                    item.sensitivity == Sensitivity::Sensitive
                        && allowed_network_item(item.id.as_str(), network_permissions)
                })
                .map(|item| item.id.clone()),
        );
    }
    Ok(requested)
}

fn collect_category_blocking(
    category: String,
    level: String,
    network_permissions: Vec<String>,
) -> Result<Vec<CollectedItem>, String> {
    let category_id = CategoryId::new(category.clone()).map_err(|error| error.to_string())?;
    let collection_level = match level.as_str() {
        "basic" => CollectionLevel::Basic,
        "standard" => CollectionLevel::Standard,
        "full" => CollectionLevel::Full,
        _ => return Err(format!("未対応の調査レベルです: {level}")),
    };
    let metadata = builtin_registry().map_err(|error| error.to_string())?;
    let requested = requested_items_for_category(
        &metadata,
        &category_id,
        collection_level,
        &network_permissions,
    )?;
    let mut providers = ProviderRegistry::default();
    providers
        .register(Arc::new(WindowsSystemProvider))
        .map_err(|error| error.to_string())?;
    providers
        .register(Arc::new(WmiHardwareProvider))
        .map_err(|error| error.to_string())?;
    providers
        .register(Arc::new(CpuWmiProvider))
        .map_err(|error| error.to_string())?;
    providers
        .register(Arc::new(NetworkWmiProvider))
        .map_err(|error| error.to_string())?;

    let context = ProviderContext::default();
    let items = match category.as_str() {
        "pc" => PcCollector::new()
            .with_requested_items(&requested)
            .collect(&context, &providers),
        "cpu" => CpuCollector::new()
            .with_requested_items(&requested)
            .collect(&context, &providers),
        "network" => NetworkCollector::new()
            .with_requested_items(&requested)
            .collect(&context, &providers),
        _ => return Err(format!("未対応の調査カテゴリです: {category}")),
    }
    .map_err(|error| error.to_string())?;

    let validated = items
        .into_iter()
        .map(|item| {
            if !requested.contains(&item.item_id) {
                return Err("許可されていない取得項目が返されました".into());
            }
            let definition = metadata
                .item(&item.item_id)
                .cloned()
                .ok_or_else(|| format!("取得項目のメタデータがありません: {}", item.item_id))?;
            Ok((item, definition))
        })
        .collect::<Result<Vec<_>, String>>()?;

    let mut session = CollectionSession::new();
    session
        .replace_category(&category_id, validated)
        .map_err(|error| error.to_string())?;
    Ok(session.all().cloned().collect())
}

#[tauri::command]
async fn collect_category(
    category_id: String,
    collection_level: String,
    network_permissions: Vec<String>,
) -> Result<Vec<CollectedItem>, String> {
    let guard = operation_guard()?;
    tauri::async_runtime::spawn_blocking(move || {
        let _guard = guard;
        validate_permissions(&network_permissions)?;
        let (permissions, revisions) = {
            let mut session = session_guard()?;
            session
                .items
                .retain(|item| item.category_id.as_str() != category_id);
            let permissions = network_permissions
                .into_iter()
                .filter(|group| group_index(group).is_some_and(|index| session.enabled[index]))
                .collect();
            (permissions, session.revisions)
        };
        let mut items = collect_category_blocking(category_id, collection_level, permissions)?;
        let mut session = session_guard()?;
        items.retain(|item| session.still_allowed(item, &revisions));
        session.items.extend(items.iter().cloned());
        Ok(items)
    })
    .await
    .map_err(|error| error.to_string())?
}

// 保存対象は識別子だけを受け取り、Rustが実際に取得した値に限定する。
type ExportKey = (CategoryId, ItemId, Option<InstanceId>);
const MAX_EXPORT_ITEMS: usize = 100_000;
const MAX_INVENTORY_FIELD_BYTES: usize = 4096;

fn export_key(item: &CollectedItem) -> ExportKey {
    (
        item.category_id.clone(),
        item.item_id.clone(),
        item.instance_id.clone(),
    )
}

fn resolve_export_items(
    keys: Vec<ExportKey>,
    cached: &[CollectedItem],
) -> Result<Vec<CollectedItem>, String> {
    if keys.is_empty() || keys.len() > MAX_EXPORT_ITEMS {
        return Err("CSV保存対象の件数が不正です".into());
    }
    let mut index = std::collections::BTreeMap::new();
    for item in cached {
        if index.insert(export_key(item), item).is_some() {
            return Err("取得済みのCSV項目が重複しています".into());
        }
    }
    let mut seen = std::collections::BTreeSet::new();
    let mut resolved = Vec::with_capacity(keys.len());
    for key in keys {
        let original = index.get(&key).ok_or("取得済みのCSV項目が見つかりません")?;
        if !seen.insert(key) {
            return Err("CSV保存対象が重複しています".into());
        }
        resolved.push((**original).clone());
    }
    Ok(resolved)
}

#[tauri::command]
async fn export_csv(
    app: tauri::AppHandle,
    keys: Vec<ExportKey>,
    network_permissions: Vec<String>,
    mode: String,
    inventory_fields: Option<[String; 6]>,
) -> Result<Option<String>, String> {
    let guard = operation_guard()?;
    tauri::async_runtime::spawn_blocking(move || {
        let _guard = guard;
        validate_permissions(&network_permissions)?;
        if inventory_fields.as_ref().is_some_and(|fields| {
            fields
                .iter()
                .any(|field| field.len() > MAX_INVENTORY_FIELD_BYTES)
        }) {
            return Err("管理台帳の入力項目が長すぎます".into());
        }
        let metadata = builtin_registry().map_err(|error| error.to_string())?;
        let (items, revisions) = {
            let session = session_guard()?;
            let items = resolve_export_items(keys, &session.items)?;
            if items
                .iter()
                .any(|item| !session.still_allowed(item, &session.revisions))
            {
                return Err("保存対象の取得許可が変更されました".into());
            }
            (items, session.revisions)
        };
        for item in &items {
            let definition = metadata.item(&item.item_id).ok_or("未登録のCSV項目です")?;
            let allowed = if definition.sensitivity == Sensitivity::Sensitive {
                definition.category_id.as_str() == "network"
                    && allowed_network_item(item.item_id.as_str(), &network_permissions)
            } else {
                definition.default_export
            };
            if !allowed {
                return Err(format!(
                    "CSV出力が許可されていない項目です: {}",
                    item.item_id
                ));
            }
        }
        let [management_number, site, company, user, department, location] =
            inventory_fields.unwrap_or_default();
        let fields = InventoryFields {
            management_number,
            site,
            company,
            user,
            department,
            location,
        };
        let bytes = build_csv(&items, &metadata, &mode, &fields)?;

        let filename = if mode == "inventory" {
            let pc_name = items
                .iter()
                .filter(|item| item.item_id.as_str() == "computer_name")
                .find_map(|item| match &item.value {
                    Some(winmato_core::TypedValue::String(name)) => Some(name.as_str()),
                    _ => None,
                })
                .unwrap_or_default();
            inventory_filename(&fields.company, &fields.user, pc_name)
        } else {
            "WinMato.csv".into()
        };
        let selected = app
            .dialog()
            .file()
            .add_filter("CSVファイル", &["csv"])
            .set_file_name(&filename)
            .blocking_save_file();
        let Some(selected) = selected else {
            return Ok(None);
        };
        let mut path: PathBuf = selected.into_path().map_err(|error| error.to_string())?;
        if path.extension().is_none() {
            path.set_extension("csv");
        }
        if !path
            .extension()
            .is_some_and(|extension| extension.to_string_lossy().eq_ignore_ascii_case("csv"))
        {
            return Err("保存先の拡張子は.csvを指定してください".into());
        }

        // ダイアログ表示中に許可が取り消された場合も保存しない。
        let session = session_guard()?;
        if items
            .iter()
            .any(|item| !session.still_allowed(item, &revisions))
        {
            return Err("保存対象の取得許可が変更されました".into());
        }
        let mut file = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&path)
            .map_err(|error| {
                format!("ファイルを作成できません。既存ファイルは上書きしません: {error}")
            })?;
        let written = file.write_all(&bytes).and_then(|()| file.sync_all());
        drop(file);
        finish_csv_write(written, || std::fs::remove_file(&path))?;
        Ok(Some(path.display().to_string()))
    })
    .await
    .map_err(|error| error.to_string())?
}

fn finish_csv_write(
    written: std::io::Result<()>,
    cleanup: impl FnOnce() -> std::io::Result<()>,
) -> Result<(), String> {
    if let Err(error) = written {
        if cleanup().is_err() {
            return Err(format!(
                "CSVの書き込みに失敗し、不完全なファイルを削除できませんでした: {error}"
            ));
        }
        return Err(format!("CSVの書き込みに失敗しました: {error}"));
    }
    Ok(())
}

fn inventory_filename(company: &str, user: &str, pc: &str) -> String {
    let parts: Vec<String> = [company, user, pc]
        .into_iter()
        .map(|part| {
            part.chars()
                .map(|ch| {
                    if ch.is_control()
                        || matches!(ch, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*')
                    {
                        '_'
                    } else {
                        ch
                    }
                })
                .scan(0, |units, ch| {
                    *units += ch.len_utf16();
                    (*units <= 40).then_some(ch)
                })
                .collect::<String>()
                .trim_matches(|ch: char| ch.is_whitespace() || ch == '.')
                .to_owned()
        })
        .filter(|part| !part.is_empty())
        .collect();
    let stem = parts.join("_");
    let stem = if stem.is_empty() {
        "PC管理台帳"
    } else {
        &stem
    };
    let first = stem
        .split('.')
        .next()
        .unwrap_or_default()
        .trim_end_matches(' ')
        .to_ascii_uppercase();
    let reserved = matches!(first.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || ["COM", "LPT"].iter().any(|prefix| {
            first.strip_prefix(prefix).is_some_and(|suffix| {
                matches!(
                    suffix,
                    "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "¹" | "²" | "³"
                )
            })
        });
    if reserved {
        format!("_{stem}.csv")
    } else {
        format!("{stem}.csv")
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            item_labels,
            collect_category,
            set_network_permission,
            export_csv
        ])
        .run(tauri::generate_context!())
        .expect("WinMatoの起動に失敗しました");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn csv_success_does_not_attempt_cleanup() {
        assert!(finish_csv_write(Ok(()), || panic!("unexpected cleanup")).is_ok());
    }

    #[test]
    fn csv_write_failure_attempts_cleanup() {
        let called = std::cell::Cell::new(false);
        let error = finish_csv_write(Err(std::io::Error::other("test write failure")), || {
            called.set(true);
            Ok(())
        })
        .unwrap_err();
        assert!(called.get());
        assert!(error.contains("CSVの書き込みに失敗しました"));
        assert!(error.contains("test write failure"));
    }

    #[test]
    fn csv_cleanup_failure_is_reported() {
        let error = finish_csv_write(Err(std::io::Error::other("test write failure")), || {
            Err(std::io::Error::from(std::io::ErrorKind::PermissionDenied))
        })
        .unwrap_err();
        assert!(error.contains("不完全なファイルを削除できませんでした"));
        assert!(error.contains("test write failure"));
    }

    #[test]
    fn export_resolves_original_values() {
        let original = CollectedItem {
            category_id: CategoryId::new("pc").unwrap(),
            item_id: ItemId::new("computer_name").unwrap(),
            instance_id: None,
            value: Some(winmato_core::TypedValue::String("original".into())),
            status: winmato_core::CollectionStatus::Success,
            source: winmato_core::ProviderId::new("test").unwrap(),
            collected_at: String::new(),
            duration_ms: None,
            error: None,
        };
        let key = export_key(&original);
        let cached = [original.clone()];
        assert_eq!(
            resolve_export_items(vec![key.clone()], &cached).unwrap(),
            vec![original.clone()]
        );
        assert!(resolve_export_items(vec![key.clone()], &[]).is_err());
        assert!(resolve_export_items(vec![key.clone(), key.clone()], &cached).is_err());
        assert!(resolve_export_items(vec![key], &[original.clone(), original]).is_err());
    }

    #[test]
    fn revocation_invalidates_in_flight_permission() {
        let mut session = SessionState {
            items: Vec::new(),
            enabled: [false; 8],
            revisions: [0; 8],
        };
        let index = group_index("addresses").unwrap();
        session.set_permission(index, true);
        let revisions = session.revisions;
        session.set_permission(index, false);
        session.set_permission(index, true);
        assert_ne!(session.revisions[index], revisions[index]);
        assert!(session.enabled[index]);
    }

    #[test]
    fn revocation_removes_cached_sensitive_values() {
        let mut session = SessionState {
            items: Vec::new(),
            enabled: [false; 8],
            revisions: [0; 8],
        };
        let index = group_index("addresses").unwrap();
        session.set_permission(index, true);
        let item = CollectedItem {
            category_id: CategoryId::new("network").unwrap(),
            item_id: ItemId::new("ipv4_address").unwrap(),
            instance_id: None,
            value: Some(winmato_core::TypedValue::String("192.0.2.1".into())),
            status: winmato_core::CollectionStatus::Success,
            source: winmato_core::ProviderId::new("test").unwrap(),
            collected_at: String::new(),
            duration_ms: None,
            error: None,
        };
        let revisions = session.revisions;
        assert!(session.still_allowed(&item, &revisions));
        session.items.push(item.clone());
        session.set_permission(index, false);
        assert!(session.items.is_empty());
        assert!(!session.still_allowed(&item, &revisions));
        session.set_permission(index, true);
        assert!(!session.still_allowed(&item, &revisions));
    }

    #[test]
    fn rejects_invalid_permission_lists() {
        assert!(validate_permissions(&[]).is_ok());
        assert!(validate_permissions(&["addresses".into(), "dns".into()]).is_ok());
        assert!(validate_permissions(&["unknown".into()]).is_err());
        assert!(validate_permissions(&["dns".into(), "dns".into()]).is_err());
    }

    #[test]
    fn concurrent_operations_are_rejected() {
        let guard = operation_guard().unwrap();
        assert!(operation_guard().is_err());
        drop(guard);
        assert!(operation_guard().is_ok());
    }

    #[test]
    fn inventory_filename_handles_missing_and_invalid_parts() {
        assert_eq!(
            inventory_filename("会社", "山田", "PC001"),
            "会社_山田_PC001.csv"
        );
        assert_eq!(inventory_filename("会社", "", "PC001"), "会社_PC001.csv");
        assert_eq!(inventory_filename("", "", ""), "PC管理台帳.csv");
        assert_eq!(inventory_filename("", "", "CON"), "_CON.csv");
        assert_eq!(inventory_filename("", "", "CON .txt"), "_CON .txt.csv");
        assert_eq!(inventory_filename("A/B", "", "PC:1"), "A_B_PC_1.csv");
        let long = "😀".repeat(40);
        let filename = inventory_filename(&long, &long, &long);
        assert_eq!(filename.encode_utf16().count(), 126);
    }

    #[test]
    fn every_permission_group_is_isolated_at_all_collection_levels() {
        let metadata = builtin_registry().unwrap();
        let category = CategoryId::new("network").unwrap();
        for level in [
            CollectionLevel::Basic,
            CollectionLevel::Standard,
            CollectionLevel::Full,
        ] {
            for group in GROUPS {
                let permissions = [group.to_owned()];
                let requested =
                    requested_items_for_category(&metadata, &category, level, &permissions)
                        .unwrap();
                for id in requested {
                    let definition = metadata.item(&id).unwrap();
                    if definition.sensitivity == Sensitivity::Sensitive {
                        assert_eq!(network_item_group(id.as_str()), Some(group));
                    }
                }
            }
        }
    }

    #[test]
    fn sensitive_route_addresses_require_explicit_consent() {
        let metadata = builtin_registry().unwrap();
        let category = CategoryId::new("network").unwrap();
        let denied =
            requested_items_for_category(&metadata, &category, CollectionLevel::Full, &[]).unwrap();
        assert!(
            !denied
                .iter()
                .any(|id| matches!(id.as_str(), "route_destination" | "route_next_hop"))
        );
        assert!(!denied.iter().any(|id| id.as_str() == "network_adapter_mac"));

        let allowed = requested_items_for_category(
            &metadata,
            &category,
            CollectionLevel::Full,
            &["routes".into()],
        )
        .unwrap();
        assert!(allowed.iter().any(|id| id.as_str() == "route_destination"));
        assert!(allowed.iter().any(|id| id.as_str() == "route_next_hop"));
        assert!(
            !allowed
                .iter()
                .any(|id| id.as_str() == "network_adapter_mac")
        );
    }

    #[test]
    fn collector_and_provider_capabilities_match_registered_metadata() {
        use winmato_core::Provider;
        let metadata = builtin_registry().unwrap();
        let pc = PcCollector::new();
        let cpu = CpuCollector::new();
        let network = NetworkCollector::new();
        let pc_items = pc
            .requested_items()
            .into_iter()
            .cloned()
            .collect::<Vec<_>>();
        let pc_supported = WindowsSystemProvider
            .capabilities()
            .supported_items
            .into_iter()
            .chain(WmiHardwareProvider.capabilities().supported_items)
            .collect::<Vec<_>>();
        for (category, requested, supported) in [
            ("pc", pc_items, pc_supported),
            (
                "cpu",
                cpu.requested_items().to_vec(),
                CpuWmiProvider.capabilities().supported_items,
            ),
            (
                "network",
                network.requested_items().to_vec(),
                NetworkWmiProvider.capabilities().supported_items,
            ),
        ] {
            let requested_set = requested.iter().collect::<std::collections::BTreeSet<_>>();
            let supported_set = supported.iter().collect::<std::collections::BTreeSet<_>>();
            assert_eq!(requested.len(), requested_set.len());
            assert_eq!(supported.len(), supported_set.len());
            assert_eq!(requested_set, supported_set);
            for id in requested {
                assert_eq!(metadata.item(&id).unwrap().category_id.as_str(), category);
            }
        }
    }

    #[test]
    fn dhcp_server_requires_explicit_consent_at_every_level() {
        let metadata = builtin_registry().unwrap();
        let category = CategoryId::new("network").unwrap();
        for level in [
            CollectionLevel::Basic,
            CollectionLevel::Standard,
            CollectionLevel::Full,
        ] {
            let denied = requested_items_for_category(&metadata, &category, level, &[]).unwrap();
            assert!(!denied.iter().any(|id| id.as_str() == "dhcp_server_ipv4"));
            let allowed =
                requested_items_for_category(&metadata, &category, level, &["dhcp".into()])
                    .unwrap();
            assert!(allowed.iter().any(|id| id.as_str() == "dhcp_server_ipv4"));
        }
        assert!(!allowed_network_item("dhcp_server_ipv4", &[]));
        assert!(allowed_network_item("dhcp_server_ipv4", &["dhcp".into()]));
        assert!(!allowed_network_item("ipv4_dhcp_server", &["dhcp".into()]));
    }

    #[test]
    fn sensitive_route_consent_does_not_affect_other_categories() {
        let metadata = builtin_registry().unwrap();
        let category = CategoryId::new("cpu").unwrap();
        let normal =
            requested_items_for_category(&metadata, &category, CollectionLevel::Full, &[]).unwrap();
        let with_route_consent = requested_items_for_category(
            &metadata,
            &category,
            CollectionLevel::Full,
            &["routes".into()],
        )
        .unwrap();
        assert_eq!(normal, with_route_consent);
    }
}
