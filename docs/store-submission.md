# Microsoft Store 提出準備（未提出）

対象: WinMato 0.1.0-alpha.1 / Windows x64。公開候補の案であり、提出・公開の承認ではない。

## Partner Center 転記用（日本語・レビュー用）

| 欄 | 入力内容 |
|---|---|
| 製品名 | WinMato |
| 表示言語 | 日本語 |
| 概要 | Windows PCの構成情報を調べ、CSVに保存できるローカル調査ツール。 |
| リリースノート | 初回Alpha版。PC情報・CPU・Networkの個別／一括調査、結果の検索・絞り込み、日本語CSV・詳細CSV・PC管理台帳CSVの出力、ネットワーク情報の種類別取得許可に対応。 |
| アプリ内の広告・課金 | 現行アプリには実装なし |
| サインイン | アプリ専用アカウント不要 |
| パッケージ | Windows x64。正式な提出候補の生成後に指定 |
| 価格・配布地域・カテゴリ | 権限のある発行元が確定（無料・日本・ユーティリティは案） |
| プライバシーポリシー | 確定した公開HTTPS URLを入力。現行PRIVACY.mdは案 |
| サポート | 承認済みの公開用窓口を入力 |
| 年齢区分 | 実際の内容に基づいて質問票に回答 |

公開説明・機能欄・検索語・審査用説明は以下の文章を利用できる。実機未検証のOSや未実装のカテゴリを対応済みとして掲載しない。個人情報や実際のパッケージ識別情報をここに転記しない。

## 日本語掲載文案

WinMatoは、Windows PCの構成情報を確認し、CSVに保存するローカル調査ツールです。PC情報、CPU、ネットワーク構成を個別または一括で調査できます。取得結果の検索や絞り込み、日本語CSV・詳細CSV・PC管理台帳CSVに対応します。一部のネットワーク情報は種類ごとの明示的な許可が必要です。Alpha版のため未対応項目や環境による取得制限があります。重要な判断ではWindows標準ツールと照合してください。

機能欄候補: PC構成の確認、CPU情報、ネットワーク構成、検索・絞り込み、3種類のCSV、種類別取得許可。

検索語候補: PC情報、システム情報、ハードウェア、CPU、ネットワーク、CSV、資産管理。

## 審査担当者向け説明案

The application is a packaged desktop utility built with Tauri and Rust. It uses local Windows APIs and WMI to read system configuration and native dialogs to obtain consent for selected network information and save CSV files. The runFullTrust capability is used to launch the packaged desktop executable and access these local desktop APIs. The app does not implement remote scanning, system configuration changes, telemetry or transmission of collected results to external services. No app-specific sign-in is required.

確認手順: PC、CPU、Networkの調査、検索、CSV保存、Networkでの許可拒否・承認・解除、タブ移動後の許可リセット。実データを審査用画像や公開資料に転記しない。

## 掲載画像の準備

実際の公開候補を専用テスト環境で起動してPNGを撮影する。候補4枚: PC情報、CPU、Network（明示許可なし）、CSV保存設定。PC名等の識別情報も確認し、公開可能なテスト環境の画像だけを使用する。生成画像を実際の画面として提出しない。MicrosoftのMSIX提出資料（2027-01-01確認）ではスクリーンショットは最低1枚、4枚以上を推奨している。画像の形式・寸法は提出画面の要件に従う。実際の掲載画像は未取得。

## 提出前ゲート

- [ ] アカウントの確認完了とWinMatoの予約名を確認（年齢・契約要件を満たすことも確認）
- [ ] Product identityのName、Publisher、PublisherDisplayNameと予約表示名を確認
- [ ] 価格、配布地域、カテゴリ、公開時期を決定
- [ ] 年齢区分質問票に事実に基づいて回答
- [ ] 公開候補コミットで全CI成功
- [ ] Windows CI #330 のGUIテスト20 CSV検証失敗の原因特定・対応
- [ ] 実機受入試験とクリーン環境のWebView2依存確認
- [ ] キーボード・スクリーンリーダー操作確認
- [ ] 正式な識別情報とバージョンでStore用MSIXを生成
- [ ] 第三者ライセンスの配布条件・通知文書・WinMato自身のライセンスを確定
- [ ] 提出候補モードで通知文書を同梱し、正式MSIXの内容を検証
- [ ] 現行認定要件を確認し、利用可能なWACKで補助検査（非推奨・保守終了）
- [ ] 掲載画像・ロゴの確認
- [ ] プライバシーポリシーの問い合わせ先・適用日・公開URL確定
- [ ] 制限付き権限の説明と審査用手順の確認
- [ ] 提出・公開の明示承認

開発用テスト署名パッケージを提出しない。正式な識別情報、価格、地域、年齢区分は推測で確定しない。アカウントの認証情報や本人確認書類をリポジトリに保存しない。

## 公式資料（2027-01-01確認）

- https://learn.microsoft.com/windows/apps/publish/store-readiness-checklist
- https://learn.microsoft.com/windows/apps/publish/publish-your-app/create-app-submission?pivots=store-installer-msix
- https://learn.microsoft.com/windows/apps/publish/publish-your-app/msix/screenshots-and-images

## 追加検証記録

2027-01-01: 実装コミット 8ac32ce で [Windows CI](https://github.com/shton-dev/WinMato/actions/runs/53126719388)、[Dependency Security](https://github.com/shton-dev/WinMato/actions/runs/53126719452)、[Store生成検証](https://github.com/shton-dev/WinMato/actions/runs/53128290389) が成功。生成済みMSIXは公開せず削除。個別GUI失敗の根本原因がすべて解消されたことや実機の動作は未確認。

[公開候補の取得・ライセンス・認定手順](store-release-verification.md) を参照。新規変更後のCIおよびStore生成再検証が必要。

## 2027-01-01 追加確認

コミット 8766b2c2e42b8a870d3c769d040fa6dada18126d の [Windows CI](https://github.com/shton-dev/WinMato/actions/runs/53131776505) と [Dependency Security](https://github.com/shton-dev/WinMato/actions/runs/53131776535) は全5ジョブ成功。架空の通知文書のMSIX同梱検査も成功。ライセンスのファイル要確認はRust 6件・インストール済みnpm 2件、npm未インストール60件（配布有無は未確定）。この結果はライセンス適合の承認ではない。

## サポート・プライバシー公開前確認

公開用問い合わせ窓口、適用日、アクセス可能なHTTPSのポリシーURLを権利者が確認・承認する。公開Issue等を利用する場合は機密情報の送信禁止を明示し、個人情報の問い合わせには適切な非公開連絡手段を確保する。個人の住所・電話番号・メール等を無断掲載しない。現在のPRIVACY.mdは公開前の案であり、正式な適用日や窓口は未確定。

## 最新の公開判定

[公開判定・引き継ぎ](store-release-handoff.md) を参照。コミット 267e4da の全5ジョブ成功を確認済み。96b1a9e ではビルド・監査・SDKローダー照合に成功、確認時点でMSIX・GUIジョブは実行中。正式な通知文書・パッケージ・掲載素材の確定は未完了。以前のテスト成功を新しい公開候補の成功として流用しない。
