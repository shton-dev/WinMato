# Alpha版 unsafeコードレビュー

対象: codex/Codex、2026-12-29時点。自作のWindows Providerの既知のunsafe使用箇所について、静的なレビューを実施した。依存クレートやOS・ドライバーの内部実装は対象外。

## 確認内容

| ファイル | 確認内容 |
|---|---|
| winview-platform-windows/src/lib.rs | 固定長バッファ、構造体サイズ、API戻り値、レジストリ文字列の長さ・終端 |
| winview-platform-windows/src/wmi.rs | DISPLAY_DEVICEW.cb、DEVMODEW.dmSize、dmDriverExtra、デバイス名の終端 |
| winview-platform-windows/src/network.rs | アダプターの境界・アラインメント・循環検出、MIBテーブルの件数上限、解放処理、アドレスファミリーの扱い |
| winview-platform-windows/src/network/statistics.rs | テーブルの件数・アラインメント、FreeMibTable、加算のオーバーフロー対策 |
| winview-platform-windows/src/network/proxy.rs | null確認、成功時の文字列変換、GlobalFreeによる解放 |
| winview-platform-windows/src/network/vpn.rs | RASバッファ上限、件数、終端、API戻り値 |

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
