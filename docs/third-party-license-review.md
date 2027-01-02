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

## 2027-01-01 ソース版の追跡結果

コミット 30fef6533ba7b2980396c639c7134e685d314e2d の [Windows CI](https://github.com/shton-dev/WinMato/actions/runs/53133718152) と [Dependency Security](https://github.com/shton-dev/WinMato/actions/runs/53133718080) は全5ジョブ成功。CIログの .cargo_vcs_info.json 由来の記録を以下に示す。リンク先の当該リビジョンの原文は今回の外部アクセスで取得できなかったため、本文確認は未完了。

| crate | CI記録の上流コミットへのリンク | normal辺到達 | proc-macro |
|---|---|---|---|
| alloc-stdlib | [0a81fd6](https://github.com/dropbox/rust-alloc-no-stdlib/tree/0a81fd6928ea3b33c8cd484aa4575d50ffb98012) | true | false |
| selectors | [34d25f7](https://github.com/servo/stylo/tree/34d25f741765a0bdb894f8271852e633299352d8) | true | false |
| tauri-plugin | [e8a7986](https://github.com/tauri-apps/tauri/tree/e8a798648533627cda58889c09ec970a47e56dc8) | false | false |
| webview2-com | [edc2caf](https://github.com/wravery/webview2-rs/tree/edc2caf886175ccaebe86078c9cfe1ae2a187328) | true | false |
| webview2-com-macros | [dffa41a](https://github.com/wravery/webview2-rs/tree/dffa41a8a46d3f5565eefbff2de57d38d399f158) | true | true |
| webview2-com-sys | [edc2caf](https://github.com/wravery/webview2-rs/tree/edc2caf886175ccaebe86078c9cfe1ae2a187328) | true | false |

ワークスペース全体のmetadataとは別に、winmato-app を起点としたWindows x64向け cargo tree の normal,build と normal,no-proc-macro を集計する。ロックファイルのSHA-256と名前・バージョンのみを保存し、ローカルパスを保存しない。Cargo公式資料はこのグラフがビルドの概略であり、完全な一致を保証しないと説明している。生成済みコード、ビルド時の同梱資産、静的ライブラリ、実際のリンク結果は別途確認する。名前・バージョンが同一でソースが異なる場合は区別できない。次回CIで新規処理を検証する。

## 2027-01-01 上流ファイルとアプリ依存グラフの再確認

28e606d の [Windows CI](https://github.com/shton-dev/WinMato/actions/runs/53134819693) と [Dependency Security](https://github.com/shton-dev/WinMato/actions/runs/53134819706) は全5ジョブ成功。通常依存（proc-macro除外）候補は alloc-stdlib, webview2-com, webview2-com-sys の3件。selectors, tauri-plugin, webview2-com-macros は同グラフに含まれないが、生成コード・静的リンク等の配布条件は別途確認する。

今回、各上流コミットのディレクトリ一覧を取得し、alloc-stdlib、tauri-plugin、WebView2関連のルートライセンスを特定した。alloc-stdlib のBSD本文とtauri-plugin・webview2-rsのMIT本文を取得し著作権表示の存在を確認した。selectorsの対象コミットではルートとselectorsディレクトリにライセンスファイルが見つからなかった。WebView2 bindingsのbuild.rsにはローダー関連ファイルの処理がある。SDK由来の再配布条件は未確定。

ローカル専用の prepare-notices-draft.mjs に確認済みの上流ファイル位置・コミット・Git blob識別子5件を固定し、原文コピーと照合可能な草案を生成する。ロックファイル・原文SHA-256・上流Git blobを検証する。通常CIではネットワーク取得も本文出力も実施せず構文検査だけを行う。公開前に実際の配布範囲、ライセンス選択、標準ライブラリ、MPL、SDK条件を確認し、正式文書を確定する。

## 草案生成の統合テスト

24e8e70 の通常CI・依存関係監査の全5ジョブ成功を確認。mainのWindows CIで固定上流ファイルの取得・照合とローカル草案生成を実行し、ハッシュ不一致を拒否するテストを追加した。検査終了後は一時ディレクトリを削除し、本文を公開成果物に含めない。新規テストの成功および正式通知文書の確定は未確認。

## 2027-01-01 CI成果物の独立確認

[2aa4c8c のWindows CI](https://github.com/shton-dev/WinMato/actions/runs/53138125367) の dependency-license-inventory 成果物（ID 18401690710）を取得・解析した。Rust 252件のうち appNormalWithoutProcMacros=true は152件（ワークスペース自体を除く）。npm 78件のうち非devは @tauri-apps/api 2.13.0 の1件。配布物への実際の含有を保証しない。

通常依存候補に **option-ext 0.2.0（MPL-2.0）** が存在することを確認した。selectors 0.41.0 は通常依存候補外だが、生成物への含有を別途確認する。MPL-2.0の3.2条に従い、対象コードを実行形式で配布する場合は利用者が対応ソースを取得できるようにする。WinMato全体のライセンス変更を意味しない。

- option-ext: [固定ソース](https://github.com/soc/option-ext/tree/272f22fc9ea1ac6b08f01704af52c4ac338df4e2)、[LICENSE.txt](https://github.com/soc/option-ext/blob/272f22fc9ea1ac6b08f01704af52c4ac338df4e2/LICENSE.txt) の存在と本文を確認。crateのチェックサム（Cargo.lock）: `04744f49eae99ab78e0d5c0b603ab218f515ea8cfe5a456d7629ad883a3b6e7d`。
- selectors: [固定ソース](https://github.com/servo/stylo/tree/34d25f741765a0bdb894f8271852e633299352d8/selectors)。crateのチェックサム（Cargo.lock）: `8322aebea94a6cc288ff884e8a49bdbceef60206c400c6c46d22e62fc4fd91a6`。
- [MPL-2.0本文](https://www.mozilla.org/en-US/MPL/2.0/)・[Mozilla FAQ](https://www.mozilla.org/en-US/MPL/2.0/FAQ/) を確認。アーカイブの実際の取得・ハッシュ検証、改変の有無、必要なソース提供方法は正式通知文書の確定前に確認する。草案生成に上記ソース情報を追加した。

WebView2の上流リポジトリにx64向けローダーを含むディレクトリがあることを確認したが、SDK由来のライセンス・第三者通知の版対応と実際のリンク方式は未確定。正式な第三者通知文書は未承認。

## 2027-01-01 MPL全候補とWebView2 SDKの版別確認

20ba253 の [Windows CI](https://github.com/shton-dev/WinMato/actions/runs/53142492212)・[Dependency Security](https://github.com/shton-dev/WinMato/actions/runs/53142492104) は全5ジョブ成功。先行する2aa4c8cの保存済みライセンス一覧（artifact 18401690710）を再解析し、RustのMPL-2.0宣言は計5件と確認。現行Cargo.lockの該当バージョンとチェックサムも確認した。

| crate | バージョン | アプリのnormal/no-proc-macro候補 | ソース追跡情報 |
|---|---|---|---|
| option-ext | 0.2.0 | 含む | [272f22f](https://github.com/soc/option-ext/tree/272f22fc9ea1ac6b08f01704af52c4ac338df4e2) |
| cssparser | 0.38.0 | 含まない | [d128a90](https://github.com/servo/rust-cssparser/tree/d128a90e1203fc4afb959420d6dc5e24f77a3191) |
| cssparser-macros | 0.7.1 | 含まない | [d128a90](https://github.com/servo/rust-cssparser/tree/d128a90e1203fc4afb959420d6dc5e24f77a3191) |
| dtoa-short | 0.3.5 | 含まない | [2d905cd](https://github.com/upsuper/dtoa-short/tree/2d905cdb8b2e08163dc0d015f529877fe657b4ef) |
| selectors | 0.41.0 | 含まない | [34d25f7](https://github.com/servo/stylo/tree/34d25f741765a0bdb894f8271852e633299352d8/selectors) |

追加3件の原文ファイルは保存済み一覧では読み込み成功。上流リンクのリビジョンは一覧に記録された値であり、ソースアーカイブの取得・バイト照合は未実施。草案には全5件の版・ソース・Cargo.lockのチェックサムを記録し、未登録のMPL-2.0依存を検出した場合は生成を停止する。配布範囲を依存グラフだけで断定しない。

WebView2: webview2-com-sys 0.39.1 の上流コミット edc2caf の [SDK更新コード](https://github.com/wravery/webview2-rs/blob/edc2caf886175ccaebe86078c9cfe1ae2a187328/crates/update-bindings/src/main.rs) は Microsoft.Web.WebView2 **1.0.3800.47** を指定し、ローダー関連3ファイルをコピーする処理を持つ。[上流README](https://github.com/wravery/webview2-rs/blob/edc2caf886175ccaebe86078c9cfe1ae2a187328/README.md) はMSVCで静的ローダーを既定使用すると説明する。

[該当NuGetパッケージ](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.3800.47) と [版別ライセンス](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.3800.47/License) を確認した。BSD-3-Clause型の条件で、バイナリ再配布には著作権表示・条件・免責条項の保持が必要。Microsoftの名称を無断の推奨表示に利用しない。SDK版の根拠とライセンスへのリンクを草案に追加した。NuGetアーカイブは現環境から取得できず、実際のローダーバイナリとの一致・最終リンク内容・追加通知の有無は未確認。最終文書の承認前にこれらを確認し、該当する原文を通知文書へ収録する。Evergreen Runtime本体の条件とSDKの条件は別である。

参照: [Microsoftの静的リンク資料](https://learn.microsoft.com/en-us/microsoft-edge/webview2/how-to/static)、[MPL 2.0本文](https://www.mozilla.org/en-US/MPL/2.0/)、[Cargo tree公式資料](https://doc.rust-lang.org/cargo/commands/cargo-tree.html)。今回の追加検証結果は次回CIで確認する。

## 2027-01-01 SDKバイナリ照合の追加

267e4da の [Windows CI](https://github.com/shton-dev/WinMato/actions/runs/53144947383) と [Dependency Security](https://github.com/shton-dev/WinMato/actions/runs/53144947382) は全5ジョブ成功。MPL全5件とSDK版情報の草案検証も成功した。

NuGet公式の [Microsoft.Web.WebView2 1.0.3800.47](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.3800.47) の掲載は再確認したが、今回も作業環境で api.nuget.org の名前解決ができず、アーカイブを取得できなかった。版別ライセンスページも今回の閲覧では取得できなかった。以前のライセンス調査記録は残し、原文の最終確認は未完了とする。

mainのWindows CIに verify-webview2-sdk.ps1 を追加した。固定したcrate版・ソースリビジョンを確認し、公式NuGetアーカイブのx64ローダー3ファイルとCargo展開済みの同名ファイルのサイズ・SHA-256を照合する。通知候補のアーカイブ内ファイル名・サイズ・ハッシュだけをJSONに記録する。SDKアーカイブは一時ディレクトリに保持して削除し、SDK本体や通知本文は公開成果物に含めない。成功は次のCIで確認する。この検査は署名、最終EXEへのリンク内容、ライセンス適合を証明しない。

## SDK実体照合の結果（2027-01-01）

[Windows CI](https://github.com/shton-dev/WinMato/actions/runs/53151638006) のSDK照合工程が成功した。成果物 WinMato-webview2-sdk-evidence（ID 18405923150）を取得してJSONを確認。SDK 1.0.3800.47 のアーカイブ SHA-256 は `56c9f26bdd07916a2d1949fb58a5c7e434dfa1173577dca879206050c4e718db`。Cargo側のx64ローダー3ファイルとNuGet側の同名ファイルのサイズ・SHA-256はすべて一致した。

| SDK内ファイル | サイズ（bytes） | SHA-256 |
|---|---:|---|
| LICENSE.txt | 1487 | `0af8f1b807512aae39c2ac1aa4d0cae65cabecb6fd554b8439a5162a0d6eca55` |
| NOTICE.txt | 3894 | `106423785c5b7eba0a8e61d1837f2132e9c828e20ad530f565d981c1df60dd90` |

## e3e042a の配布範囲と原文照合

公式NuGetから上記SDKを取得し、アーカイブと原文2件のSHA-256が上表と一致した。x64のDLL、インポートライブラリ、静的ライブラリはCargo展開物とバイト単位で一致。webview2-com-sysのMSVC用リンク指定は WebView2LoaderStatic。両原文は翻訳・省略せずローカルレビュー用草案に収録。実際の提出用EXEのリンク結果は未確認。

Windows x64向け収集結果はRust 252件、npm 78件。Cargo.lockのMPL候補5件について、Cargoが取得した各 .crate のSHA-256はロック値と一致した。通常依存（proc macro除外）には option-ext のみが残る。dirs-sys 0.5.0 には extern crate 宣言があるが、OptionExt の使用箇所はUnix用の xdg_user_dirs モジュール。残る4件はビルド側の候補であり、生成物へのコード取り込みは別途判断する。[MPL 2.0 §§3.1–3.2](https://www.mozilla.org/en-US/MPL/2.0/) に従い、対象コードを実行形式で配布する場合は該当する変更を含むソースをMPLで提供し、受領者に入手方法とライセンスの取得先を知らせる。上流アーカイブの照合だけでは変更分の提供を保証できない。

フロントエンドは @tauri-apps/api 2.13.0 の core から invoke を使用し、Vite出力をTauriが取り込む。開発用npm依存全体と配布コードを区別する。Tauriの generate_context!、generate_handler! 等の生成コード、最終EXEと同じRust版の標準ライブラリ通知、ネイティブリンク内容は正式候補で確定する。WinMato自身のMITはその後PR #16で確定した。正式通知は未発行。

## 2027-01-02　main 313e525 と PR #17 の再検証

- Cargo.lock（SHA-256 `b22041015a468489a7c99f43af90a49eb93a9bdc3b8680f95c575f0996e0e9ef`）全403件中、内部5件を除く398件で宣言を確認し、取得アーカイブのSHA-256が一致。Windows向け既存収集対象は252件。package-lock.json（`36268a511f0cea75c7e727c5bdde1690efd356b7ea055433dda6592303bc31d1`）は78件に宣言あり。Windows x64向けに18件を展開し、60件は未インストール。PR #17 の [Windows集計](https://github.com/shton-dev/WinMato/actions/runs/53232714031) と原文ハッシュ・通常依存候補は一致。Linuxホストとのビルド依存の差は vswhom、vswhom-sys、winreg。監査ではWindows側を優先する。
- MPL対象は cssparser 0.38.0、cssparser-macros 0.7.1、dtoa-short 0.3.5、option-ext 0.2.0、selectors 0.41.0。上記版別記録および草案の参照先に対応する各アーカイブと展開ファイルを全件比較し差異なし。追加はCargoの .cargo-ok のみ。各ソースをレビュー用に保存した。公開時に改変・生成コードの取り込みを再確認し、対象ソースの取得経路を維持する。レビュー用保存だけでは受領者への提供は完了しない。
- 公式[NuGet](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.3800.47) を再取得。既存PowerShellでx64の3ファイルを照合し、上表の原文2件をSHA-256確認後に草案に追補した。バイナリ再配布時の著作権表示・条件・免責条項の再掲、名称による無断推奨禁止に注意。SDK署名は未検証。
- main 開発用EXEのPE通常インポートに WebView2Loader.dll はなく、静的指定と整合する。リンクマップによる採用オブジェクトの確定は未実施。EXE中の std・alloc のソースパスにある rustc リビジョンは 4fe83d837d4fb63f0c49e9bf5c74ea07cb8ced25。対応する公式 Rust 1.101.0 の COPYRIGHT-library.html と licenses をレビュー資料に保存。標準ライブラリの個別条件を含め正式ビルド時に再照合する。
- npm run build の JS（SHA-256 `0bf7f255bc9e6d2b3e9fa00ae41e4f8a32ae6a583ec444cccef007054ad90f5a`）とCSS（`50583525a719d8d2be8109186ad49e9acd8f9a17d3d33a5c1f30c5de18f278d9`）はEXE内のBrotli展開結果と一致。Viteの出力モジュールには modulepreload polyfill、@tauri-apps/api の core と内包 tslib がある。最小化後の tslib 残存範囲は未確定のため原文ヘッダーを草案に追補。CLI・esbuildのWindows用バイナリは独立ファイルとしてMSIXに存在しない。
- 既存収集で465ファイル、固定上流5ファイルを照合。草案生成と改変拒否試験に成功。原文候補なしのRust 6件とnpm 2件は上流本文・配布範囲に基づく判断が必要。brotli、dpi、unicode-ident の AND 条件にも注意。[Cargo公式](https://doc.rust-lang.org/cargo/commands/cargo-tree.html)の説明どおり依存グラフだけでは最終構成を確定できない。生成コード、ネイティブ部品、標準ライブラリを含め正式通知は未承認。

## main 8dafa30 — 原文候補なし8件の調査結果

[Windows CI](https://github.com/shton-dev/WinMato/actions/runs/53234631999) の依存一覧とSDK照合JSONは前回の保存内容と一致。原文の探索は下記8件すべてで完了。自動収集の「候補なし」はパッケージ内での探索結果として残す。対応する上流リビジョンは上表と scripts/prepare-notices-draft.mjs に記載。

| 対象 | 原文・根拠 | レビュー候補での扱い |
|---|---|---|
| alloc-stdlib 0.3.0 | Dropbox 0a81fd6 の LICENSE（BSD-3-Clause） | brotli 9.1.6 が HeapAlloc を再公開。通常依存として全文収録 |
| selectors 0.41.0 | crate の lib.rs 冒頭と Cargo.toml で MPL-2.0 | ビルド側。MPL全文・元ソース・取得先を収録 |
| tauri-plugin 2.8.1 | Tauri e8a7986 の LICENSE-MIT と LICENSE-APACHE-2.0 | ビルド側。生成物を考慮し両原文収録 |
| webview2-com 0.39.1 | webview2-rs edc2caf の MIT | 通常依存。sys と共通の原文を収録 |
| webview2-com-sys 0.39.1 | 同上。src/lib.rs から bindings.rs を取り込み | MITに加えてSDKの LICENSE.txt と NOTICE.txt を別途収録 |
| webview2-com-macros 0.8.1 | webview2-rs dffa41a の MIT | コンパイル時にコールバック実装を生成。上流原文を収録 |
| @esbuild/win32-x64 0.25.12 | npm親子とも gitHead 208f539。上流 v0.25.12 LICENSE.md と親のMIT原文のSHA-256一致 | esbuild と共通。ビルド用EXEの単体同梱なし |
| @tauri-apps/cli-win32-x64-msvc 2.13.1 | 同版CLIがoptional依存として版を固定。親の gitHead は e8a7986、MIT・Apache両本文のGit blobは上記Tauri原文と一致 | CLIと共通。子のnpm情報にはgitHeadなし。ネイティブモジュールの単体同梱なし |

npm親子4件の公式レジストリ integrity は package-lock.json と一致。開発用MSIX内のEXEから展開したJS・CSSは前節と同一。JSにViteのmodulepreload処理とTauri呼び出しがあり、台帳などの処理を含むアプリ側コードと一緒に埋め込まれる。tslibはビルド入力として原文ヘッダーも保存。Tauriの generate_context! と generate_handler! による資産・コマンド登録を確認し、EXEにも collect_category、set_network_permission、export_csv の文字列を確認。

[Microsoftの静的リンク資料](https://learn.microsoft.com/en-us/microsoft-edge/webview2/how-to/static) と照合。MSVCの静的指定、通常インポートにローダーDLLなし、EXEとSDK静的ライブラリに共通する EmbeddedBrowserWebView.dll の探索パスやチャネル指定文字列から、静的ローダーを配布対象として扱う。WebView2 Runtime本体はMSIXに含まない。[Rustのリンク仕様](https://doc.rust-lang.org/reference/linkage.html) を参照。EXE内の core、alloc、std のソースパスは前節のrustcと一致。Rust 1.101.0 の COPYRIGHT-library.html の本文と付属ライセンスを候補に反映。全157通常依存候補の各関数や最適化後のマクロ展開の残存を証明するリンクマップはない。正式ビルドでツールチェーン・入力・リンク指定に差があれば再評価する。

非公開の THIRD-PARTY-NOTICES-REVIEW.txt は既存収集465件を同一バイト列ごとに171本文へ整理し、固定上流5原文、SDK両原文、MPL全文・ソース案内、Rust資料を追加した。開発用依存も含むレビュー用。生成スクリプト単体の出力とは異なる。第三者原文中の著作権表示も含め公開範囲の承認前に配布しない。
