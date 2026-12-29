# Fluent W

原本: icon.svg。1024×1024、透過余白、ダークネイビー背景、ターコイズからブルーのW。

Windowsでビルドする前にリポジトリルートで実行する。

```powershell
npm ci --no-audit --no-fund
npm run tauri -- icon assets/branding/icon.svg
npm run tauri -- build --no-bundle -- --locked
./scripts/build-msix.ps1
```

CIも同じ原本から生成する。MSIXの44、50、150ピクセル画像は生成済みのSquare44x44Logo.png、StoreLogo.png、Square150x150Logo.pngを使用する。画像の存在と寸法を検証し、仮アイコンへのフォールバックは行わない。

生成結果の視認性、実機での表示、Store掲載用素材・商標の確認は別途必要。
