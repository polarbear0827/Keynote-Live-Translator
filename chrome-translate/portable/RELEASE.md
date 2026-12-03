## 下載免安裝版

- **Windows 64 位元（Intel／AMD）**：`ChromeLiveCaptions-v0.2.2-windows-x64.zip`
- **macOS Apple Silicon（M 系列）**：`ChromeLiveCaptions-v0.2.2-macos-arm64.zip`
- **macOS Intel**：`ChromeLiveCaptions-v0.2.2-macos-x64.zip`

選下方 Assets 裡的對應 ZIP，不要選 GitHub 自動產生的 `Source code`。ZIP 內已附官方 Node.js 執行檔，不必另裝 Node.js。執行檔需要 Windows 10 以上（x64）或 macOS 13.5 以上。

1. 完整解壓縮。Windows 雙擊 `Start-Captions.cmd`；Mac 雙擊 `Start-Captions.command`。看影片時保持啟動視窗開著。
2. 第一次使用時，在 `chrome://extensions` 或 `brave://extensions` 開啟「開發人員模式」，點「載入未封裝項目」，選解壓資料夾裡的 **`extension`**。
3. 影片分頁點「分頁即時翻譯」，在「本機連線」套用 [Gemini API 金鑰](https://aistudio.google.com/apikey)，再點「開啟字幕」。

Mac 啟動腳本未經 Apple 公證，首次開啟可能顯示系統安全提示。不要關閉系統防護。`SHA256SUMS.txt` 提供三個 ZIP 的 SHA-256。

[完整安裝、使用與疑難排解](https://github.com/polarbear0827/Keynote-Live-Translator/blob/main/chrome-translate/README.md)
