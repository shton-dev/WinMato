fn main() {
    tauri_build::try_build(
        tauri_build::Attributes::new().app_manifest(
            tauri_build::AppManifest::new().commands(&[
                "item_labels",
                "collect_category",
                "set_network_permission",
                "export_csv",
            ]),
        ),
    )
    .expect("Tauri permission manifest build failed");
}
