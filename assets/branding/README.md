# Fluent W

原本: icon.svg。1024×1024、透過余白、ダークネイビー背景、ターコイズからブルーのW。

Windowsでビルドする前にリポジトリルートで実行する。

```powershell
npm ci --no-audit --no-fund
npm run tauri -- icon assets/branding/icon.svg
npm run tauri -- build --no-bundle -- --locked
./scripts/build-msix.ps1
```

CIも同じ原本から生成する。Windows用の7ファイル（icon.ico、32x32.png、128x128.png、128x128@2x.png、Square44x44Logo.png、Square150x150Logo.png、StoreLogo.png）を src-tauri/icons/ に登録し、CIで再生成結果との一致を検証する。原本または生成ツールを変更した場合は、同じ手順で再生成した7ファイルも更新する。MSIXの44、50、150ピクセル画像は生成済みのSquare44x44Logo.png、StoreLogo.png、Square150x150Logo.pngを使用する。画像の存在と寸法を検証し、仮アイコンへのフォールバックは行わない。

生成結果の視認性、実機での表示、Store掲載用素材・商標の確認は別途必要。
