# 分頁即時翻譯：Chrome／Brave 浮動字幕

看 YouTube 或其他網頁影片時，用 [Gemini 4 Live Translate](https://aistudio.google.com/docs/live-api/live-translate) 把目前分頁的語音即時翻成繁體中文字幕。字幕直接浮在影片上，可以拖曳，最多兩行。保留影片原聲，不播放中文譯音、不開側邊欄。

## 下載免安裝版

[前往 GitHub Releases](https://github.com/polarbear0827/Keynote-Live-Translator/releases/tag/chrome-v0.2.2)，在 **Assets** 選自己電腦對應的 ZIP：

| 電腦 | ZIP | 解壓後雙擊 |
|---|---|---|
| Windows 64 位元（Intel／AMD） | `ChromeLiveCaptions-v0.2.2-windows-x64.zip` | `Start-Captions.cmd` |
| Mac Apple Silicon（M 系列） | `ChromeLiveCaptions-v0.2.2-macos-arm64.zip` | `Start-Captions.command` |
| Mac Intel | `ChromeLiveCaptions-v0.2.2-macos-x64.zip` | `Start-Captions.command` |

ZIP 內已附 Node.js 和 `START-HERE.txt`，不需要另裝 Node.js，也不需要自己跑指令。不要選 GitHub 自動附的 `Source code`。內附的執行檔需要 Windows 10 以上（x64）或 macOS 13.5 以上；瀏覽器需要 Chrome 116 以上，或 Chromium 116 以上的 Brave。

## 第一次安裝

1. 完整解壓縮 ZIP，再雙擊上表的檔案。看到 `http://127.0.0.1:8790` 表示字幕服務已啟動，請保持視窗開著。Windows 請先選「全部解壓縮」，不要在 ZIP 裡直接雙擊。
2. 在 Chrome 開啟 `chrome://extensions`，或在 Brave 開啟 `brave://extensions`。開啟「開發人員模式」，點「載入未封裝項目」，選解壓資料夾裡的 **`extension`**。這一步只需做一次；瀏覽器不會允許啟動程式代為安裝。 [Chrome 官方載入教學](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked)
3. 從工具列拼圖選單固定「分頁即時翻譯」。開啟影片分頁，點插件圖示，在「本機連線」貼上自己的 [Gemini API 金鑰](https://aistudio.google.com/apikey)，點「套用金鑰」。API 專案需能使用 `gemini-4-live-translate`，使用量依 [Google API 計價與配額](https://aistudio.google.com/docs/pricing#gemini-4-live-translate) 計算。

Mac 啟動腳本未經 Apple 公證，首次開啟可能有系統安全提示。請只使用官方 Releases 的 ZIP，並用該頁的 `SHA256SUMS.txt` 核對檔案；不要關閉系統防護。若被阻擋，可參考 [Apple 的安全提示說明](https://support.apple.com/zh-tw/102445)，或採用下方的原始碼流程。

## 使用字幕

1. 在要翻譯的影片分頁點工具列圖示，選「開啟字幕」，並播放影片。顯示 `ON` 代表插件正在擷取該分頁；有語音時，畫面下方會逐步出現字幕。
2. 用字幕框頂端的小把手拖曳，可避開影片自帶字幕；雙擊把手回到預設位置。沒有新字幕時，浮窗會自動隱藏。
3. 再點工具列圖示，選「停止字幕」。若要翻譯另一個分頁，先停止當前來源，再到新分頁開啟字幕。只切換分頁不會更換來源。

## 日常啟動、更新與移除

- **下次使用：** 插件不必重裝。若已關閉服務，雙擊同一個啟動檔，並重新套用金鑰。
- **更新：** 關閉舊版服務，解壓縮新版 ZIP，在擴充功能管理頁移除舊版，再載入新版的 `extension`。啟動新版服務。
- **移除：** 在擴充功能管理頁移除「分頁即時翻譯」，關閉啟動視窗，再刪除解壓資料夾。

## 常見問題

| 狀況 | 處理方式 |
|---|---|
| 顯示「無法連上本機服務」 | 確認啟動視窗還開著，並打開 [本機健康檢查](http://127.0.0.1:8790/health)。若顯示 `EADDRINUSE`，先關掉舊版服務，或確認是否另有程式占用 `8790`。 |
| 找不到 `manifest.json` | 免安裝 ZIP 請選解壓縮後裡面的 `extension`，不是 ZIP 本身或外層目錄。 |
| 瀏覽器說無法擷取 | 切回有聲音的一般網頁，在該分頁點工具列圖示重新開始。瀏覽器內部頁面不支援。重新載入來源分頁後，也要再開一次字幕。 |
| Gemini 無法核發權杖或出現配額錯誤 | 檢查 AI Studio 的金鑰、模型使用權限和配額。長時間播放後如果連線過期，可手動重新開啟字幕。 |
| 全螢幕時字幕不見 | 有些播放器會讓影片元件本身進入原生全螢幕，網頁浮窗無法蓋在其上。退出全螢幕，或改用播放器的劇院模式。 |

## 資料與隱私

- 只擷取使用者主動開啟字幕的單一分頁，不擷取麥克風，也不把音訊或字幕寫入磁碟。
- 分頁音訊從瀏覽器直接傳送至 Google Gemini。本機服務不接收音訊，只監聽 `127.0.0.1:8790`，用金鑰向 Google 換取短效權杖。
- 從工具列選單輸入的長效金鑰只存在本機服務記憶體。重新載入插件不用重填；清除金鑰或停止服務後，須重新套用。

## 從原始碼建置

若不使用免安裝 ZIP，可[下載原始碼](https://github.com/polarbear0827/Keynote-Live-Translator/archive/refs/heads/main.zip)或用 Git 複製專案。安裝 [Node.js](https://nodejs.org/en/download) 22 以上，在專案根目錄用 PowerShell 或終端機執行：

```sh
node chrome-translate/build.mjs
node chrome-translate/server.mjs
```

從瀏覽器載入建置指令列出的 `build/chrome-translate`，其餘使用方式相同。不需 `npm install`。
