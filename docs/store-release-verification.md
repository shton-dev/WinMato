# WinMato Store公開候補の検証・取得手順

## 確認済みの基準

2027-01-01: main の実装コミット 8ac32ce790d3999e57455dfd9dc56487ac82df51 で [通常CI](https://github.com/shton-dev/WinMato/actions/runs/53126719388)・[依存関係監査](https://github.com/shton-dev/WinMato/actions/runs/53126719452) に成功し、[Store生成検証](https://github.com/shton-dev/WinMato/actions/runs/53128290389) も成功した。正式パッケージは公開リポジトリでアップロードせず削除した。以降の変更は再検証が必要。

## PR #17 適用後のペイロード確認

提出候補は EXE、ロゴ3点、ルートの LICENSE.txt（リポジトリの LICENSE と同一）、承認済み THIRD-PARTY-NOTICES.txt を必要とする。下記の既存検証コマンドは各ファイルのサイズとSHA-256を比較する。別途 [MakeAppx unpack](https://learn.microsoft.com/en-us/windows/msix/package/create-app-package-with-makeappx-tool) 等で内容一覧を確認し、想定外のファイル、マニフェストの識別情報・権限も確認する。既存検証は任意の追加ファイルをすべて拒否するものではない。Store package validation は main 限定で、通知付き提出候補を生成しない。

## 正式MSIXの取得

公開リポジトリのStore検証ワークフローは、識別情報を含むパッケージの保存を行わない。取得には承認済みのWindows x64開発環境で、全CIが成功したコミットから生成する方式を採用する。Windows SDK（MakeAppx）、Rust、Node.jsおよびWebView2が必要。既存CIのEXEを使う場合は同一コミットのアイコンとSHA-256を照合する。以下はソースからの生成手順。実際の識別情報をコマンド履歴・リポジトリ・公開ログに残さない。

```powershell
npm ci --no-audit --no-fund
npm run tauri -- icon assets/branding/icon.svg
npm run tauri -- build --no-bundle -- --locked
```

各コマンドの成功を確認し、第三者ライセンスの正式通知文書を権限のある担当者が確定した後、PowerShellで以下を実行する。Partner Centerの値を手元で照合する。既存提出版がある場合はその版と照合する。未承認の通知草案を使用しない。

```powershell
$name = Read-Host 'Package Identity Name'
$publisher = Read-Host 'Publisher (CN=...)'
$display = Read-Host 'Publisher Display Name'
$version = Read-Host 'Store package version (four parts)'
$noticePath = Read-Host 'Reviewed THIRD-PARTY-NOTICES.txt path'
try {
    ./scripts/build-msix.ps1 -Store -SubmissionCandidate -ThirdPartyNotices $noticePath -PackageName $name -Publisher $publisher -PublisherDisplayName $display -DisplayName 'WinMato' -StoreVersion $version
} finally {
    Remove-Variable name,publisher,display,version -ErrorAction SilentlyContinue
}
```

出力は target/msix/WinMato-submission-candidate.msix。`-Store` のみで生成する WinMato-store.msix は識別情報による生成検証用であり、正式提出に使用しない。認証情報ではない識別子も完成したパッケージに含まれる。非公開の保管場所で管理し、提出はアカウントの契約・年齢要件と権限を確認してから実施する。自動提出はしない。

### パッケージの内容検証

build-msix.ps1 は生成直後に verify-msix-payload.ps1 を呼び出し、ZIP内の実行ファイル・3種類のロゴ・指定した通知文書のサイズとSHA-256を元ファイルと照合する。重複したエントリ、必要なMSIXメタデータの欠落も拒否する。不一致の場合は生成物を削除して失敗とする。Storeの署名・認定や全エントリの安全性を保証するものではない。正式提出候補は確認済みの通知文書を指定し、必要な配布条件の確認後に生成する。

再確認時は次のコマンドを使用する（確認済みの通知文書と同じビルドのEXE・ロゴが必要）。

```powershell
./scripts/verify-msix-payload.ps1 -Package target/msix/WinMato-submission-candidate.msix -ThirdPartyNotices $noticePath
```

2027-01-01: 9f4b05f の [Windows CI](https://github.com/shton-dev/WinMato/actions/runs/53137262963) では草案生成・上流5ファイル照合・2異常系・MSIX同梱テストが成功した。確認時点でGUI検証は実行中。新規のペイロード検証は次回CIで確認する。

## 第三者ライセンス

```powershell
node scripts/collect-license-inventory.mjs
```

CargoのWindows向け解決グラフ（normal/build候補）とnpmのロックファイル（開発・optional含む）を集計し、target/release-review/dependency-licenses.json に記録する。宣言されたライセンス式、候補ファイル名を確認するための資料であり、配布物の正確な構成表や著作権表示の代わりではない。実際のLICENSE/NOTICE本文、ネイティブライブラリ、Rust標準ライブラリなどを確認し、必要な表示・同梱を確定する。Cargo.tomlのworkspace licenseはMITだが、ルートLICENSEは確認できていない。権利者の承認を得て確定する。

### 本文の収集と同梱（レビュー必須）

```powershell
node scripts/collect-license-inventory.mjs --collect-texts
```

新規の target/release-review/license-texts-* に、確認用の原文コピー（番号付きファイル）と index.json を生成する。実際のファイルとパッケージ名・バージョン・SHA-256の対応はindex.jsonで確認する。通常の公開成果物には本文を含めない。mainのCIでは一時的に本文収集・草案生成を実行し、検査後に専用ディレクトリを削除する。その後に通常のJSON集計を再生成する。未インストール・欠落・範囲外のファイルやライセンス式、ネイティブ部品、標準ライブラリ等は別途確認する。

権利者が実際の配布物について必要なライセンス本文・著作権表示を確認し、提出用の THIRD-PARTY-NOTICES.txt を作成した場合は、上記の正式MSIX生成コマンドを使用する（`-SubmissionCandidate -ThirdPartyNotices $noticePath` は必須）。パッケージのルートに文書を同梱し、既定の出力先を target/msix/WinMato-submission-candidate.msix とする。提出候補モードは通知文書の欠落・空ファイル等を拒否するが、内容の法的適合性や承認の有無を自動判定するものではない。通常のStore生成検証の出力は提出に使わない。CIでは架空の識別情報・通知文書を使い、提出候補モードを検証する。

公開CIのJSONの reviewItems と、ログの License review item から個別の要確認項目を確認できる。未インストールだけの項目はJSONに残し、ログには列挙しない。パッケージの実際の配布有無・ライセンス条件は別途判断する。

2027-01-01: コミット dfbc8adba5df00193e6b7c93cf1ad95952407f3c の [Windows CI](https://github.com/shton-dev/WinMato/actions/runs/53130692627) と [Dependency Security](https://github.com/shton-dev/WinMato/actions/runs/53130692719) が成功。ライセンス検査候補は Rust 252件・npm 78件。全本文の法的レビューは未完了。

[要確認8件の追加調査](third-party-license-review.md) を参照。上流の該当版、配布物への含有、必要な通知・ソース提供条件を確認する。

### 通知文書の草案作成

本文収集で表示されたディレクトリを指定する。

```powershell
node scripts/prepare-notices-draft.mjs "target/release-review/license-texts-XXXXXX"
```

上流の固定リビジョンから確認済みライセンスを取得するため、このローカル開発用処理のみネットワーク接続を必要とする。WinMato本体は変更しない。草案の内容を確認し、必要な本文と著作権表示を過不足なくまとめた正式文書を別途作成する。先頭に草案マーカーを持つファイルは提出候補モードで拒否する。マーカーの検査だけで法的適合性を保証することはできない。

### CIによる草案検証

main のWindows CIに草案生成の統合テストを追加した。固定した上流5ファイルのGit blob照合、草案マーカーと未解決項目の存在、ロックハッシュ不一致・本文改変時の拒否を検査する。本文と草案は成果物に含めず、生成ディレクトリは終了時に削除する。ネットワーク取得に失敗した場合も検査失敗となる。これは法的レビューや提出承認ではない。

2027-01-01: 24e8e70 の [Windows CI](https://github.com/shton-dev/WinMato/actions/runs/53136138275) と [Dependency Security](https://github.com/shton-dev/WinMato/actions/runs/53136138133) は全5ジョブ成功。新しい統合テストは次のCIで検証する。

## WebView2

現状の手動MSIX生成はWebView2を同梱しない。Windows 11ではEvergreen RuntimeがOSの一部として提供される。対象とするWindows 10・Server・管理環境では利用可能なランタイム、サポート範囲、起動時の挙動を別々に確認する。欠落環境の扱いは未決定。App Installer向け依存宣言をそのままStore対応とみなさない。自動ダウンロードや設定変更をアプリへ追加していない。

## 認定・掲載

Microsoftの現行MSIXパッケージ化資料ではWindows App Certification Kit（WACK）は非推奨・保守終了とされ、任意のローカル提出前検査として利用可能。一方でStoreの認定手順では事前検査を推奨している。利用可能なWACKで補助検査を行い、実際の提出時のPartner Center要件を確認する。WACKの成功をStore認定通過と同一視しない。対象パッケージの署名・インストール条件は公式手順を確認し、結果を実際に記録する。開発用証明書は一般利用者へ配布しない。公開候補のスクリーンショットは専用テスト環境で取得し、PC名、識別情報、ユーザー名、保存先、通知などの映り込みを点検する。プライバシーポリシーは [PRIVACY.md](../PRIVACY.md) を基に、問い合わせ先・適用日・公開URLを権利者が確定する。個人の連絡先を無断公開しない。

## 公式資料

- https://doc.rust-lang.org/cargo/commands/cargo-metadata.html
- https://learn.microsoft.com/ja-jp/microsoft-edge/webview2/concepts/distribution
- https://learn.microsoft.com/ja-jp/windows/uwp/debug-test-perf/windows-app-certification-kit
- https://learn.microsoft.com/en-us/windows/msix/package/packaging-uwp-apps
- https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/app-certification-process
- https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/support-info

この文書は準備手順であり、認定通過、実機での成功、ライセンス適合、公開承認を示すものではない。
