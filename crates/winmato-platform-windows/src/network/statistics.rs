//! IP Helperが返すインターフェース単位の累積カウンター。
use super::NetworkWmiProvider;
use std::ptr;
use windows::Win32::{
    Foundation::{ERROR_NOT_FOUND, ERROR_SUCCESS},
    NetworkManagement::IpHelper::{FreeMibTable, GetIfTable2, MIB_IF_ROW2, MIB_IF_TABLE2},
};
use winmato_core::{
    CollectedItem, ErrorDomain, InstanceId, ProviderId, ProviderRequest, TypedValue,
};

struct Table(*mut MIB_IF_TABLE2);
impl Drop for Table {
    fn drop(&mut self) {
        if !self.0.is_null() {
            unsafe { FreeMibTable(self.0.cast()) };
        }
    }
}

fn is_counter(id: &str) -> bool {
    matches!(
        id,
        "network_bytes_received"
            | "network_bytes_sent"
            | "network_unicast_received"
            | "network_unicast_sent"
            | "network_packets_received"
            | "network_packets_sent"
            | "network_in_errors"
            | "network_out_errors"
            | "network_in_discards"
            | "network_out_discards"
    )
}

fn counter(id: &str, row: &MIB_IF_ROW2) -> Option<u64> {
    match id {
        "network_bytes_received" => Some(row.InOctets),
        "network_bytes_sent" => Some(row.OutOctets),
        "network_unicast_received" => Some(row.InUcastPkts),
        "network_unicast_sent" => Some(row.OutUcastPkts),
        "network_packets_received" => row.InUcastPkts.checked_add(row.InNUcastPkts),
        "network_packets_sent" => row.OutUcastPkts.checked_add(row.OutNUcastPkts),
        "network_in_errors" => Some(row.InErrors),
        "network_out_errors" => Some(row.OutErrors),
        "network_in_discards" => Some(row.InDiscards),
        "network_out_discards" => Some(row.OutDiscards),
        _ => None,
    }
}

pub(super) fn collect(
    items: &mut Vec<CollectedItem>,
    request: &ProviderRequest,
    provider: &ProviderId,
    at: &str,
) {
    let ids: Vec<_> = request
        .item_ids
        .iter()
        .map(|id| id.as_str())
        .filter(|id| is_counter(id))
        .collect();
    if ids.is_empty() {
        return;
    }
    let mut raw = ptr::null_mut();
    let status = unsafe { GetIfTable2(&mut raw) };
    let table = Table(raw);
    let mut invalid_table = false;
    let rows = if status == ERROR_SUCCESS && !raw.is_null() {
        // Tableの可変長部分はFreeMibTableまで有効。
        let count = unsafe { (*table.0).NumEntries as usize };
        let first = unsafe { ptr::addr_of!((*table.0).Table).cast::<MIB_IF_ROW2>() };
        if count > 100_000 || !first.is_aligned() {
            invalid_table = true;
            &[]
        } else {
            // SAFETY: API所有の有効なテーブルを解放前に参照する。
            unsafe { std::slice::from_raw_parts(first, count) }
        }
    } else {
        invalid_table = status == ERROR_SUCCESS;
        &[]
    };
    for id in ids {
        if rows.is_empty() {
            let detail = if invalid_table {
                Some("Invalid interface statistics table".into())
            } else {
                (status != ERROR_SUCCESS && status != ERROR_NOT_FOUND)
                    .then(|| format!("GetIfTable2 failed: {status:?}"))
            };
            let mut item =
                NetworkWmiProvider::make_item(id, None, None, detail.as_deref(), provider, at);
            if let Some(error) = item.error.as_mut() {
                error.code = "NETWORK_STATISTICS_QUERY_FAILED".into();
                error.domain = ErrorDomain::Win32;
                error.message_key = "collection.statistics_query_failed".into();
            }
            items.push(item);
        }
        for row in rows {
            let instance = InstanceId::new(format!("interface_{}", row.InterfaceIndex)).unwrap();
            let value = counter(id, row).map(TypedValue::UInt64);
            let detail = value
                .is_none()
                .then_some("Interface statistics counter overflow");
            let mut item =
                NetworkWmiProvider::make_item(id, Some(instance), value, detail, provider, at);
            if let Some(error) = item.error.as_mut() {
                error.code = "NETWORK_STATISTICS_COUNTER_OVERFLOW".into();
                error.domain = ErrorDomain::Internal;
                error.message_key = "collection.statistics_counter_overflow".into();
                error.retryable = false;
            }
            items.push(item);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn statistics_only_accepts_supported_counters() {
        assert!(is_counter("network_packets_received"));
        assert!(!is_counter("network_adapter_name"));
        assert!(!is_counter("network_unknown"));
    }

    #[test]
    fn packet_counter_detects_overflow() {
        let row = MIB_IF_ROW2 {
            InUcastPkts: u64::MAX,
            InNUcastPkts: 1,
            OutUcastPkts: 2,
            OutNUcastPkts: 3,
            ..Default::default()
        };
        assert_eq!(counter("network_packets_received", &row), None);
        assert_eq!(counter("network_packets_sent", &row), Some(5));
    }
}
