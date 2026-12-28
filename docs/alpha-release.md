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

## 公開ゲート

- [ ] 最新コミットのWindows CI、GUI、MSIX、Dependency Securityを確認
- [ ] 全依存関係の監査結果とWindows向け依存ツリーを確認（警告を隠さない）
- [ ] 未監査のunsafeコード・異常入力・情報残留をレビュー
- [ ] Windows実機で調査・許可取消・CSV・インストール・更新・アンインストールを確認
- [ ] 実機で取得値をWindows標準ツールと照合
- [ ] Partner Centerの正式なName / Publisher / PublisherDisplayNameを確認
- [ ] 正式アイコン・掲載画像・問い合わせ先を確認
- [ ] PRIVACY.mdを確定し、一般公開のプライバシーポリシーURLを準備
- [ ] Store向けMSIXのバージョン・署名・認定テストを確認
- [ ] 公開範囲とリリース内容を承認して申請

開発用MSIX（WinViewTool.Development、テスト証明書）はStore向け正式パッケージではありません。テスト用の証明書を一般利用者にインストールさせないでください。Store固有の識別子は推測で設定しません。

公式資料: https://learn.microsoft.com/windows/apps/publish/store-readiness-checklist
