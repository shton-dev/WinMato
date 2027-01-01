# 第三者ライセンス追加調査（2027-01-01）

対象: 93a8719e50bd46f4a19976051a9ff183607fdd6c。 [CI](https://github.com/shton-dev/WinMato/actions/runs/53133097215) の集計工程で252 Rust / 78 npm、候補ファイルなし8件を確認。ビルド検査・依存関係監査は成功、MSIXとGUIの全体結果は確認時点で実行中。

| 名前 | バージョン | 宣言 | 調査先・残課題 |
|---|---|---|---|
| alloc-stdlib | 0.3.0 | BSD-3-Clause | [公開crateのCargo.toml](https://docs.rs/crate/alloc-stdlib/0.3.0/source/Cargo.toml)、[上流](https://github.com/dropbox/rust-alloc-no-stdlib)。対応リビジョンの著作権表示・条件を確認 |
| selectors | 0.41.0 | MPL-2.0 | [公開crateのCargo.toml.orig](https://docs.rs/crate/selectors/0.41.0/source/Cargo.toml.orig)、[上流](https://github.com/servo/stylo)。配布物に含まれる場合のソース提供条件を確認 |
| tauri-plugin | 2.8.1 | Apache-2.0 OR MIT | [crate](https://crates.io/crates/tauri-plugin/2.8.1)、[上流](https://github.com/tauri-apps/tauri)。ビルド時と実行時の利用を区別 |
| webview2-com | 0.39.1 | 上流workspaceはMIT | [crate](https://docs.rs/crate/webview2-com/0.39.1)、[上流](https://github.com/wravery/webview2-rs)。版に対応する本文を確認 |
| webview2-com-macros | 0.8.1 | MIT | [公開crateのCargo.toml](https://docs.rs/crate/webview2-com-macros/0.8.1/source/Cargo.toml)。手続きマクロの使用と出力への影響を確認 |
| webview2-com-sys | 0.39.1 | MIT | [公開crateのCargo.toml](https://docs.rs/crate/webview2-com-sys/0.39.1/source/Cargo.toml)。バインディングとローダーの条件を分けて確認 |
| @esbuild/win32-x64 | 0.25.12 | MIT | WinMatoのpackage-lock.jsonでdev/optionalを確認。上流 esbuild の該当版と生成物の構成を確認 |
| @tauri-apps/cli-win32-x64-msvc | 2.13.1 | Apache-2.0 OR MIT | WinMatoのpackage-lock.jsonでdev/optionalを確認。上流 Tauri の該当版と生成物の構成を確認 |

## 優先事項

- selectors: 上流の[ライセンスファイルに関するIssue](https://github.com/servo/stylo/issues/317)も確認したが、対象版への適用と配布有無は未確定。[Mozilla MPL FAQ](https://www.mozilla.org/en-US/MPL/2.0/FAQ/)に従い、MPL対象コードを実行形式で配布する場合は対象ソースの提供と取得方法の通知を確認する。WinMato全体をMPLとする必要があると即断しない。
- WebView2: [上流README](https://github.com/wravery/webview2-rs/blob/main/README.md)ではMSVCで静的ローダーを既定利用すると説明している。WinMatoの実際のリンク方式、SDK由来の再配布条件・第三者通知は未確認。
- npmの2件: 開発用フラグと現在のMSIXステージ処理から、ビルドツールを直接同梱する設定はない。ただし生成されたJS・EXEへの含有有無を別途確認する。

## 追加の自動記録

次回のライセンス集計では、crate内の .cargo_vcs_info.json にあるGit SHA（存在する場合）、公開GitHub上流URL、normal依存辺で到達するか、proc-macroターゲットを持つかを記録する。要確認項目をログから追跡できる。これらは上流の該当版を探すための証拠であり、完全なバイナリ構成や改変の有無、ライセンス適合性を証明しない。[Cargo公式の依存グラフ説明](https://doc.rust-lang.org/cargo/commands/cargo-tree.html)も参照。

配布条件・版対応の原文・著作権表示を確認するまで8件を解決済みにしない。正式な THIRD-PARTY-NOTICES.txt はまだ未確定。Store提出は保留。
