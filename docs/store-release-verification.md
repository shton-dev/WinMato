# WinMato Store公開候補の検証・取得手順

## 確認済みの基準

2027-01-01: main の実装コミット 8ac32ce790d3999e57455dfd9dc56487ac82df51 で [通常CI](https://github.com/shton-dev/WinMato/actions/runs/53126719388)・[依存関係監査](https://github.com/shton-dev/WinMato/actions/runs/53126719452) に成功し、[Store生成検証](https://github.com/shton-dev/WinMato/actions/runs/53128290389) も成功した。正式パッケージは公開リポジトリでアップロードせず削除した。以降の変更は再検証が必要。

## 正式MSIXの取得

公開リポジトリのStore検証ワークフローは、識別情報を含むパッケージの保存を行わない。取得には承認済みのWindows x64開発環境で、全CIが成功したコミットから生成する方式を採用する。Windows SDK（MakeAppx）、Rust、Node.jsおよびWebView2が必要。既存CIのEXEを使う場合は同一コミットのアイコンとSHA-256を照合する。以下はソースからの生成手順。実際の識別情報をコマンド履歴・リポジトリ・公開ログに残さない。

```powershell
npm ci --no-audit --no-fund
npm run tauri -- icon assets/branding/icon.svg
npm run tauri -- build --no-bundle -- --locked
```

各コマンドの成功を確認した後、PowerShellで以下を実行する。Partner Centerの値を手元で照合する。初回バージョンは例であり、既存提出版がある場合はその版と照合する。

```powershell
$name = Read-Host 'Package Identity Name'
$publisher = Read-Host 'Publisher (CN=...)'
$display = Read-Host 'Publisher Display Name'
$version = Read-Host 'Store package version (four parts)'
try {
    ./scripts/build-msix.ps1 -Store -PackageName $name -Publisher $publisher -PublisherDisplayName $display -DisplayName 'WinMato' -StoreVersion $version
} finally {
    Remove-Variable name,publisher,display,version -ErrorAction SilentlyContinue
}
```

出力は target/msix/WinMato-store.msix。認証情報ではない識別子も完成したパッケージに含まれる。非公開の保管場所で管理し、提出はアカウントの契約・年齢要件と権限を確認してから実施する。自動提出はしない。

## 第三者ライセンス

```powershell
node scripts/collect-license-inventory.mjs
```

CargoのWindows向け解決グラフ（normal/build候補）とnpmのロックファイル（開発・optional含む）を集計し、target/release-review/dependency-licenses.json に記録する。宣言されたライセンス式、候補ファイル名を確認するための資料であり、配布物の正確な構成表や著作権表示の代わりではない。実際のLICENSE/NOTICE本文、ネイティブライブラリ、Rust標準ライブラリなどを確認し、必要な表示・同梱を確定する。Cargo.tomlのworkspace licenseはMITだが、ルートLICENSEは確認できていない。権利者の承認を得て確定する。

## WebView2

現状の手動MSIX生成はWebView2を同梱しない。Windows 11ではEvergreen RuntimeがOSの一部として提供される。対象とするWindows 10・Server・管理環境では利用可能なランタイム、サポート範囲、起動時の挙動を別々に確認する。欠落環境の扱いは未決定。App Installer向け依存宣言をそのままStore対応とみなさない。自動ダウンロードや設定変更をアプリへ追加していない。

## 認定・掲載

最新版Windows SDKのWindows App Certification Kitを承認済みテスト環境で使用する。対象パッケージの署名・インストール条件は公式手順を確認し、結果を実際に記録する。開発用証明書は一般利用者へ配布しない。公開候補のスクリーンショットは専用テスト環境で取得し、PC名、識別情報、ユーザー名、保存先、通知などの映り込みを点検する。プライバシーポリシーは [PRIVACY.md](../PRIVACY.md) を基に、問い合わせ先・適用日・公開URLを権利者が確定する。個人の連絡先を無断公開しない。

## 公式資料

- https://doc.rust-lang.org/cargo/commands/cargo-metadata.html
- https://learn.microsoft.com/ja-jp/microsoft-edge/webview2/concepts/distribution
- https://learn.microsoft.com/ja-jp/windows/uwp/debug-test-perf/windows-app-certification-kit

この文書は準備手順であり、認定通過、実機での成功、ライセンス適合、公開承認を示すものではない。
