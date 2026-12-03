# 分頁即時翻譯：Chrome／Brave 浮動字幕

看 YouTube 或其他網頁影片時，用 [Gemini 4 Live Translate](https://aistudio.google.com/docs/live-api/live-translate) 把目前分頁的語音即時翻成繁體中文字幕。字幕直接浮在影片上，可以拖曳，最多兩行。保留影片原聲，不播放中文譯音、不開側邊欄。

## 安裝前準備

- Windows 或 macOS。Windows 請使用 Chrome 或 Brave，不需安裝本專案的 macOS App。
- Chrome 116 以上，或使用 Chromium 116 以上版本的 Brave。
- [Node.js](https://nodejs.org/en/download) 22 以上。Windows 可用官方 `.msi` 安裝，安裝後重新開啟 PowerShell 並輸入 `node --version`。本插件不需 `npm install`。
- 自己的 [Google AI Studio API 金鑰](https://aistudio.google.com/apikey)，且該 API 專案可使用 `gemini-4-live-translate`。音訊會送到 Google 處理，需要網路，使用量依 [Gemini API 計價與配額](https://aistudio.google.com/docs/pricing#gemini-4-live-translate) 計算。

## 第一次安裝

1. [下載 GitHub 原始碼 ZIP](https://github.com/polarbear0827/Keynote-Live-Translator/archive/refs/heads/main.zip) 並解壓縮。Windows 可在檔案總管對 ZIP 按右鍵，選「全部解壓縮」。若使用 Git，也可執行：

   ```sh
   git clone https://github.com/polarbear0827/Keynote-Live-Translator.git
   cd Keynote-Live-Translator
   ```

2. 在終端機進入專案根目錄（看得到 `package.json` 和 `chrome-translate` 的那一層）。Windows 可在該資料夾的檔案總管網址列輸入 `powershell` 後按 Enter。Windows PowerShell 和 macOS 終端機都執行以下兩行：

   ```sh
   node chrome-translate/build.mjs
   node chrome-translate/server.mjs
   ```

   第一行會印出插件目錄。第二行會啟動本機服務，使用字幕時請保持這個終端機開啟。可開啟 [本機健康檢查](http://127.0.0.1:8790/health) 確認服務是否正常。

3. 在 Chrome 開啟 `chrome://extensions`，或在 Brave 開啟 `brave://extensions`。打開「開發人員模式」，點「載入未封裝項目」，選建置指令印出的資料夾：**`build/chrome-translate`**（Windows 顯示 `build\chrome-translate`），不是原始碼的 `chrome-translate` 資料夾。這是本機安裝，不經 Chrome 線上應用程式商店。可參考 [Chrome 官方載入教學](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked)。

4. 在瀏覽器的拼圖選單找到「分頁即時翻譯」，把它固定在工具列。先打開一支有清楚人聲的影片，再點工具列圖示，在「本機連線」貼上 Gemini API 金鑰並點「套用金鑰」。如果用環境變數 `GEMINI_API_KEY` 啟動服務，這一步不用再貼。請勿把金鑰放入程式碼或貼到 GitHub。

## 使用字幕

1. 在要翻譯的影片分頁點工具列圖示，選「開啟字幕」，並播放影片。顯示 `ON` 代表插件正在擷取該分頁；有語音時，畫面下方會逐步出現字幕。
2. 用字幕框頂端的小把手拖曳，可避開影片自帶字幕；雙擊把手回到預設位置。沒有新字幕時，浮窗會自動隱藏。
3. 再點工具列圖示，選「停止字幕」。若要翻譯另一個分頁，先停止當前來源，再到新分頁開啟字幕。只切換分頁不會更換來源。

## 日常啟動、更新與移除

- **下次使用：** 插件不必重新安裝。若本機服務已停止，在專案根目錄再執行 `node chrome-translate/server.mjs`，並重新套用金鑰。使用完後，在服務的終端機按 `Ctrl+C` 即可停止。
- **更新：** 在 Git 版執行 `git pull --ff-only`，或用新版 ZIP 更新原始碼。重新執行 `node chrome-translate/build.mjs`，到擴充功能管理頁按「重新載入」。若你將專案移到新位置，移除舊項目，再載入新目錄內的 `build/chrome-translate`。若服務程式有變更，請也重新啟動服務。
- **移除：** 在擴充功能管理頁移除「分頁即時翻譯」，再停止終端機中的本機服務。

## 常見問題

| 狀況 | 處理方式 |
|---|---|
| 顯示「無法連上本機服務」 | 確認 `node chrome-translate/server.mjs` 還在執行，並打開 [本機健康檢查](http://127.0.0.1:8790/health)。若終端機顯示 `EADDRINUSE`，確認是否已經啟動了一份服務，或有其他程式占用 `8790`。 |
| 找不到 `manifest.json` | 先執行建置指令，再選包含 `manifest.json` 的 `build/chrome-translate`。 |
| 瀏覽器說無法擷取 | 切回有聲音的一般網頁，在該分頁點工具列圖示重新開始。瀏覽器內部頁面不支援。重新載入來源分頁後，也要再開一次字幕。 |
| Gemini 無法核發權杖或出現配額錯誤 | 檢查 AI Studio 的金鑰、模型使用權限和配額。長時間播放後如果連線過期，可手動重新開啟字幕。 |
| 全螢幕時字幕不見 | 有些播放器會讓影片元件本身進入原生全螢幕，網頁浮窗無法蓋在其上。退出全螢幕，或改用播放器的劇院模式。 |

## 資料與隱私

- 只擷取使用者主動開啟字幕的單一分頁，不擷取麥克風，也不把音訊或字幕寫入磁碟。
- 分頁音訊從瀏覽器直接傳送至 Google Gemini。本機服務不接收音訊，只監聽 `127.0.0.1:8790`，用金鑰向 Google 換取短效權杖。
- 從工具列選單輸入的長效金鑰只存在本機服務記憶體。重新載入插件不用重填；清除金鑰或停止服務後，須重新套用。
