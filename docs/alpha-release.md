# Alpha 1 リリース準備

対象バージョン: 0.1.0-alpha.1（画面表示）。開発検証用の数値バージョンは 0.1.0 / MSIX 0.1.0.0 のまま。

## 提供範囲

- PC・CPU・Networkの個別調査と一括調査
- 検索・取得状態の絞り込み
- 日本語CSV・詳細CSV・PC管理台帳CSV
- Networkの種類別取得許可、許可解除、タブ移動時の許可リセット
- ローカルPCのみ。設定変更・遠隔調査・外部スキャンは対象外

Appli / Printer / Device / WMI / Update / Task / Security は提供対象外。Networkにも未実装項目があります。取得結果の網羅性や全Windows構成での動作は保証しません。

## リリースノート案

WinView Toolの初期Alpha版です。Windows PCの基本構成、CPU、ネットワーク設定を調査し、結果をCSVとして保存できます。取得許可を明示的に設定できるほか、既存CSVの上書き防止と数式解釈対策を備えています。重要な資産管理や障害判断ではWindows標準ツール等で結果を照合してください。

## Microsoft Store掲載説明案

Windows PCのシステム情報を確認し、CSVで保存するローカル調査ツールです。PC、CPU、Networkを個別または一括で調査できます。取得対象のネットワーク情報の一部は、利用者が種類ごとに許可してから取得します。Alpha版のため対応項目と動作環境には制限があります。

## 自動検証記録

確認日: 2026-12-29。対象コミット: `95c5b9063503076c47d59907d675f6359ef31cfc`（文書更新前の実装）。

| 検証項目 | 結果 |
|---|---|
| Windows CI（fmt、Clippy、Rustテスト、EXEビルド） | 成功・Rustテスト64件 |
| 開発用MSIX | 生成、テスト署名、インストール、起動、0.1.0.0 → 0.1.1.0 更新、更新後起動に成功 |
| MSIX引数の異常系テスト | 9件成功 |
| GUIテスト | EXE版・MSIX版とも成功 |
| npm audit | 脆弱性0件 |
| Cargo Audit | 成功、field-offsetの既知の警告1件 |
| Windows通常・ビルド依存関係 | field-offset / chrono を含まないことを確認 |

- [Windows CI](https://github.com/shton-dev/WinView-Tool/actions/runs/52419937637)
- [Dependency Security](https://github.com/shton-dev/WinView-Tool/actions/runs/52419937509)
- [unsafeレビュー記録](unsafe-review.md)

この記録は上記コミットのCI結果であり、将来の変更や全環境での動作を保証しません。初期化失敗、取得許可の同期失敗、書き込み後の削除失敗については専用の異常系テストが未確認です。

## 既知の制限

- 配布対象はWindows x64を予定。Windows 10/11・Windows Serverの対応範囲は実機検証で確定する。MSIXのマニフェスト上の最小OSバージョンは10.0.17763.0であり、動作保証とは異なる。
- WebView2等の実行環境やWMI・権限・ハードウェア構成によって取得できない項目がある。
- 未取得・対象なし・アクセス拒否・エラーを区別し、重要な判断では標準ツールと照合する。
- 機微情報の許可解除は保存済みCSVに影響しない。メモリの完全消去を保証しない。
- CSVの既存ファイルは上書きしない。書き込みエラー時は部分ファイルの削除を試みるが、削除に失敗することもある。
- 開発用MSIXはStore配布物ではない。正式なStore用MSIXの正常系・認定・Store経由更新は未検証。

## 登録前後の作業区分

Partner Centerの登録と正式なパッケージ識別情報の確定まで、Store提出・公開を保留する。実機検証、文書整備、不具合修正は登録前でも実施できる。

登録後は正式な識別情報を用いて `scripts/build-msix.ps1` の `-Store` モードで生成する。PackageName、Publisher、PublisherDisplayName、DisplayName、StoreVersionは実際の登録情報と配布計画に基づいて指定する。開発用IDや架空の値で提出しない。現行スクリプトはStoreVersionに末尾が .0 の4要素・メジャー1以上の数値を要求する。画面表示のAlphaバージョンとは別に管理する。

## 公開ゲート

- [x] 上記実装コミットのWindows CI、GUI、MSIX、Dependency Securityを確認
- [ ] 公開対象の最終コミットでCIを再確認
- [x] 上記実装コミットの自動依存関係監査とWindows向け依存ツリーを確認（警告を記録）
- [ ] 未監査のunsafeコード・異常入力・情報残留をレビュー
- [ ] Windows実機で調査・許可取消・CSV・インストール・更新・アンインストールを確認（[実機検証手順](alpha-manual-test.md)）
- [ ] 実機で取得値をWindows標準ツールと照合
- [ ] Partner Centerの正式なName / Publisher / PublisherDisplayNameを確認
- [ ] 正式アイコン・掲載画像・問い合わせ先を確認
- [x] PRIVACY.mdの実装に基づく案を更新
- [ ] 問い合わせ先・適用開始日を確定し、一般公開のプライバシーポリシーURLを準備
- [ ] Store向けMSIXのバージョン・署名・認定テストを確認
- [ ] 公開範囲とリリース内容を承認して申請

開発用MSIX（WinViewTool.Development、テスト証明書）はStore向け正式パッケージではありません。テスト用の証明書を一般利用者にインストールさせないでください。Store固有の識別子は推測で設定しません。

公式資料: https://learn.microsoft.com/windows/apps/publish/store-readiness-checklist
