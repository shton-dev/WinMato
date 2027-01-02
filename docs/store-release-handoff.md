# WinMato Alpha 1 公開判定・引き継ぎ

**公開保留（2027-01-02）**　正式通知、提出用MSIX、実機受入、公開用窓口・適用日・URL、掲載画像、発行元の資格・承認が未確定。

## 最新の検証範囲（main 8dafa30）

PR #14・#17 統合済み。[Windows CI](https://github.com/shton-dev/WinMato/actions/runs/53234631999) の check・msix・gui-tests、[Dependency Security](https://github.com/shton-dev/WinMato/actions/runs/53234631978) の cargo-audit・npm-audit が成功。

開発用MSIX（SHA-256 `091a7473d6f3a95f11db9a16fdf3c4ac255adbc44b51c723e946ebd1b9b18d07`）を取得。既存検証で LICENSE.txt、ロゴ3点、同一CIのEXEと照合成功。ほかはメタデータ3点。第三者通知なしの開発用で提出不可。

[原文候補なし8件の調査](third-party-license-review.md) は完了。非公開の最終レビュー候補 SHA-256 `deb08e7a7bb9791176116e0e9d71bcd1fe8f7c982ee4550f5c8d768ed29986fe`。権利者が配布対象・通知原文・対応ソースの提供方法を承認し、正式通知を別途確定する。識別表示だけの削除は禁止。

[提出候補の生成手順](store-release-verification.md) に従い、Windows x64・Windows SDK・承認済み識別情報・版（先頭1以上、末尾0）・正式通知を使用する。Store検証ワークフローは識別情報の確認のみ。正式候補の生成・認定・実機試験・掲載素材・窓口と適用日・公開URL・発行元の資格確認は未完了。

## 過去の検証範囲（統合前）

- main 313e525 の [Windows CI](https://github.com/shton-dev/WinMato/actions/runs/53232501604) と [Dependency Security](https://github.com/shton-dev/WinMato/actions/runs/53232501561) は成功。開発用MSIX（SHA-256 `50219fdfa1e5b37a6da149aee91574eddc0f5588a16f610213a422a4fe93da3c`）はEXE、ロゴ3点、メタデータ3点。EXEは単体成果物と一致。LICENSE.txt と第三者通知は未同梱で提出不可。
- PR #17 2b411f3 の [Windows CI](https://github.com/shton-dev/WinMato/actions/runs/53233645519) は check 成功、msix と gui-tests はPR条件でスキップ。[Dependency Security](https://github.com/shton-dev/WinMato/actions/runs/53233645514) 成功。LICENSE の改行をLFに固定。原本SHA-256は `36034ff95a96042fa36c9d9468969c582baf48724cc7073fb45564665a4f74de`。
- LinuxのPowerShellで引数14ケース成功。mainの開発用MSIXを使った検証では原本欠落を拒否。内容を検証用ZIPに複製し、原本追加時・模擬通知併用時は成功、同じ長さの改変は拒否。ブロックマップを再生成していない試験用ZIPであり、インストール用ではない。
- LinuxにWindows SDKのMakeAppxがなく、Actions手動実行はHTTP 403。Store検証はmain限定。#17 統合後に同一コミットの全ジョブ、正式識別情報、承認済み通知付きパッケージを[既存手順](store-release-verification.md)で再確認する。署名・実機・認定は別工程。
- [第三者調査](third-party-license-review.md) のローカルレビュー草案（SHA-256 `371b410a57f3da21736ac6dbb843ab2811e7ac2e28cc6d90f8ea01882f4c4126`）は配布禁止。PR #14 の掲載文・ポリシーをCSVの既定範囲、台帳ファイル名、許可解除、外部送信の説明と照合。公開情報は未承認のまま。

## 過去の証拠（e3e042a）

- [Windows CI](https://github.com/shton-dev/WinMato/actions/runs/53152471808): check、msix、gui-tests の3ジョブ成功。
- [Dependency Security](https://github.com/shton-dev/WinMato/actions/runs/53152471837): cargo-audit、npm-audit 成功。
- 通知文書の草案生成、上流5ファイルとの照合、ハッシュ異常系、開発用・更新用・架空の提出候補MSIXのペイロード照合成功。
- [以前の正式識別情報による生成検証](https://github.com/shton-dev/WinMato/actions/runs/53128290389) は 8ac32ce の時点で成功。現行コミットの正式識別情報との一致検証は未実施。成果物は保存せず削除した。

これらはCI環境での証拠であり、実機受入、ライセンス適合、Microsoftの認定、公開承認を示さない。

## 公開判定（未承認）

| 残る工程 | 完了条件 |
|---|---|
| 第三者ライセンス | 実際の配布内容と必要な本文・著作権表示・ソース提供条件を確認し、正式通知文書を確定する |
| 自身のライセンス（完了） | MIT採用と著作権者表記 shton-dev の承認を受け、[LICENSE](../LICENSE) とREADMEをPR #16で追加。第三者の条件は別途確認する |
| プライバシー・サポート | 権利者が公開用窓口と適用日を承認し、匿名アクセス可能なHTTPSの正式文書を確認する |
| アカウント・公開権限 | 契約資格・年齢要件をMicrosoftと必要に応じ保護者に確認し、権限のある発行元が担当する |
| 正式MSIX | 上記ライセンス確定後、同一コードの全CI成功を確認し、正式識別情報・通知文書で生成、元ファイルと照合、非公開保管する |
| 実機 | [受入試験](alpha-manual-test.md) を記録。検証済みOSだけを対応保証の対象にする |
| 掲載素材 | 実際の公開候補の画像を専用テスト環境で撮影し、識別情報等の映り込みを確認する |
| Partner Center | 価格・地域・年齢区分・掲載情報・審査要件・公開方法を権限のある担当者が確認する |

公開前の実作業はこの表を使用する。新たな集計スクリプトの追加だけで項目を完了に変更しない。

## 掲載素材の撮影

実際の公開候補を開き、個人・所属組織を識別する名前や情報が含まれない専用テスト環境で以下を撮影する。公開前に画像を1枚ずつ確認する。

1. PC情報の調査結果（PC名・識別子等を確認）
2. CPU情報の調査結果
3. Networkの結果（全種類の明示取得許可を解除し、その他の識別情報も確認）
4. CSV保存設定（実際の保存先・台帳の個人情報を写さない）

公開用ファイルには撮影時点のコミットを記録し、架空のUIや合成画像を実際のアプリの画面として使用しない。審査用画像の最新のサイズ・形式・枚数条件は提出前に公式資料で確認する。公開CIから実データのスクリーンショットを収集・配布しない。

## 公開用文書

- [Store掲載文と審査担当者向け説明](store-submission.md)
- [プライバシーポリシー案](../PRIVACY.md)
- [ライセンス調査](third-party-license-review.md)
- [配布候補の検証と取得手順](store-release-verification.md)

個人の住所・電話番号・メールアドレスや本人確認資料を公開用ファイルへ記載しない。問い合わせ窓口を公開する前に、運用・権限・個人情報の扱いを確認する。

## 公開候補の記録欄

- 対象ソースコミット: 未確定
- 2つのCIのURL: 未確定
- 確認済み通知文書のSHA-256: 未確定
- 正式MSIXのSHA-256: 未確定
- パッケージバージョン: 未確定
- 実機検証結果: 未実施
- 正式なプライバシーポリシーURL: 未確定
- 掲載素材の確認: 未実施
- 提出担当者による最終確認: 未実施

識別情報の実値・認証情報・取得したシステム情報をここに記録しない。

## 独立した成果物照合（2027-01-01）

2aa4c8c のCI成果物からEXE（ID 18401197600）、開発用未署名MSIX（ID 18401187122）、生成済みロゴ（ID 18400054025）を取得した。ZIPの整合性検査に成功し、MSIX内のEXEと3種類のPNGが対応する成果物とバイト単位で一致した。

| ファイル | SHA-256 |
|---|---|
| winmato-app.exe | `3603998c76ea46b24b72b587191a951d3c34eff8dd3fd1ac18bc849eebf10e58` |
| WinMato.msix（開発用） | `6548a5e12a05a4642bbbf7057a7d489797471541d28250080e19ac2c382135c4` |

開発用MSIXの識別名は WinMato.Development、版は0.1.0.0、x64。第三者通知文書は含まれない。正式提出には使用しない。この検査は実機起動、署名検証、Store認定の代わりではない。

6f7ea73 の [Windows CI](https://github.com/shton-dev/WinMato/actions/runs/53139524839) と [Dependency Security](https://github.com/shton-dev/WinMato/actions/runs/53139524951) は全5ジョブ成功。新たな通知文書草案変更のCIは別途確認する。

ライセンス候補の再調査でMPL-2.0の option-ext 0.2.0 を通常依存候補に確認した。[ライセンス調査](third-party-license-review.md) に対応するソースと残課題を記録した。公開判定は引き続き未承認。

## 追加CI・ライセンス確認（2027-01-01）

20ba253 の [Windows CI](https://github.com/shton-dev/WinMato/actions/runs/53142492212)・[Dependency Security](https://github.com/shton-dev/WinMato/actions/runs/53142492104) は全5ジョブ成功。前回の管理台帳CSVのUIA選択失敗後の修正を確認した。根本原因の完全な解消・実機受入は未確認。

[第三者ライセンス調査](third-party-license-review.md) にMPL-2.0の全5候補とWebView2 SDK 1.0.3800.47の版別ライセンス根拠を追記した。草案更新のCI、正式通知文書の確認、公開用サポート窓口・適用日、正式MSIX・実機検証は引き続き未完了。公開判定は未承認。

267e4da の [Windows CI](https://github.com/shton-dev/WinMato/actions/runs/53144947383) と [Dependency Security](https://github.com/shton-dev/WinMato/actions/runs/53144947382) は全5ジョブ成功。SDK実体照合を追加した後のCIは未確認。正式通知文書、正式パッケージ、実機受入、掲載資料、公開資格・権限の確認は残る。

## 最終準備の現状（2027-01-01）

96b1a9e の [Windows CI](https://github.com/shton-dev/WinMato/actions/runs/53151638006) は check 成功、確認時点でmsix・gui-tests 実行中。[Dependency Security](https://github.com/shton-dev/WinMato/actions/runs/53151637923) は2ジョブ成功。WebView2 SDK 1.0.3800.47のx64ローダー3件の一致を確認し、LICENSE.txtとNOTICE.txtのハッシュを[ライセンス調査](third-party-license-review.md)に記録した。正式通知文書の原文・配布範囲の確認は未完了。

[Store掲載情報](store-submission.md) に転記用の概要・リリースノート・機能説明・審査用情報を整理した。Microsoftの[公開準備チェックリスト](https://learn.microsoft.com/windows/apps/publish/store-readiness-checklist) と[提出手順](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/create-app-submission)を照合した。正式ポリシーURL、実際のスクリーンショット、正式MSIX、実機受入、発行元の契約資格・権限は未確定。既存の手順を使用し、同種の検証スクリプトや工程は増やさない。

## MIT確定・提出手順更新（2027-01-02）

7b3ff16623a02e892278b8645d225aadaf0e75fb の [Windows CI](https://github.com/shton-dev/WinMato/actions/runs/53222418967) と [Dependency Security](https://github.com/shton-dev/WinMato/actions/runs/53222418911) は成功。PR #15で正式提出候補の生成手順を修正し、PR #16でMIT LICENSEとREADMEを整備した。第三者通知文書、正式MSIX、実機受入、公開用窓口、掲載素材、公開権限は未確定。公開判定は未承認のままとする。
