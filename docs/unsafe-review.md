# Alpha版 unsafeコードレビュー

対象: codex/Codex、2026-12-29時点。自作のWindows Providerの既知のunsafe使用箇所について、静的なレビューを実施した。依存クレートやOS・ドライバーの内部実装は対象外。

## 確認内容

| ファイル | 確認内容 |
|---|---|
| winmato-platform-windows/src/lib.rs | 固定長バッファ、構造体サイズ、API戻り値、レジストリ文字列の長さ・終端 |
| winmato-platform-windows/src/wmi.rs | DISPLAY_DEVICEW.cb、DEVMODEW.dmSize、dmDriverExtra、デバイス名の終端 |
| winmato-platform-windows/src/network.rs | アダプターの境界・アラインメント・循環検出、MIBテーブルの件数上限、解放処理、アドレスファミリーの扱い |
| winmato-platform-windows/src/network/statistics.rs | テーブルの件数・アラインメント、FreeMibTable、加算のオーバーフロー対策 |
| winmato-platform-windows/src/network/proxy.rs | null確認、成功時の文字列変換、GlobalFreeによる解放 |
| winmato-platform-windows/src/network/vpn.rs | RASバッファ上限、件数、終端、API戻り値 |

Windows APIが返すテーブルの実際の割り当て長や、WinHTTP文字列の有効な終端はAPI契約に依存する。件数・null・アラインメント検証だけで、任意の不正ポインタに対する安全性を証明することはできない。

## 再発防止

core、collectors、export-csvの各crateに `#![forbid(unsafe_code)]` を設定した。これらのcrateに直接unsafeコードを導入するとコンパイルエラーになる。依存ライブラリ内部やWindows Provider、Tauriの生成コードまで禁止するものではない。

ディスプレイ名、レジストリ文字列、RASの不整合な戻り値に対する異常系テストを追加した。

## 検証・公開条件

- 最新コミットのrustfmt、Clippy、Rustテスト、EXE・MSIX・GUI検証を確認する。
- 実機の複数ディスプレイ、VPN、ネットワークアダプター構成で取得結果を確認する。
- Windows APIや依存ライブラリの内部実装の監査、動的メモリ検査、全環境での安全性証明は未実施。
- 既知のソースの静的確認を記録したもので、リポジトリの全ファイルを機械的に列挙して網羅性を保証した監査ではない。

## 参照資料

- https://doc.rust-lang.org/std/slice/fn.from_raw_parts.html
- https://doc.rust-lang.org/std/primitive.pointer.html
- https://learn.microsoft.com/windows/win32/api/winuser/nf-winuser-enumdisplaydevicesw
- https://learn.microsoft.com/windows/win32/api/winuser/nf-winuser-enumdisplaysettingsw
- https://learn.microsoft.com/windows/win32/api/iptypes/ns-iptypes-ip_adapter_addresses_lh

## 2027-01-01 追加レビュー記録

対象実装: `856852636957393b72d2276e53b30f94ac311acb`。

- RAS列挙・ネットワークテーブルのバッファ境界と確保失敗への対策を追加。
- 通信統計の加算異常、レジストリ文字列の境界、WMI日時・単一レコード・バッテリー値の検証を強化。
- 取得許可の分離、同期失敗時の操作停止と全グループの解除再試行、CSV識別子の重複拒否、先頭制御文字・BOMの保護を追加。
- GUI診断の入力値出力を抑制し、一時ファイルの削除を再試行する。強制終了やファイルロック時の完全削除は保証しない。
- [Windows CI #327](https://github.com/shton-dev/WinMato/actions/runs/53115282436) と [Dependency Security #101](https://github.com/shton-dev/WinMato/actions/runs/53115282482) の全5ジョブ成功を確認。

既知の箇所の追加静的レビューであり、全unsafe箇所の網羅的監査、動的メモリ検査、実機検証、依存ライブラリ内部の監査は未完了。Store公開判定とは分離する。
