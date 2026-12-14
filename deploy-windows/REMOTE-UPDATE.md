# 從自己的電腦遠端更新公司主機

公司主機固定為 `192.168.0.2`，程式目錄為 `D:\SYS\AR-SYSTEM`。遠端更新只允許公司內網連線，不開放網際網路，也不會把 Windows 密碼存進程式。

## 第一次：公司主機只需設定一次

1. 在公司主機執行一次原本的「更新 AR 系統」，取得這些新檔案。
2. 在 `D:\SYS\AR-SYSTEM\deploy-windows` 按兩下 `setup-remote-update.bat`。
3. Windows 詢問是否允許系統管理員權限時，按「是」。
4. 看到 `Remote update is ready.` 即完成。畫面也會顯示以後遠端連線要使用的 Windows 帳號。
5. 公司主機必須保持開機並登入這個 Windows 帳號；Docker Desktop 與資料庫仍照原本方式運作。

這一步只需要做一次，之後不必再到公司主機按更新。

## 以後：在自己的電腦按一次

1. 自己的電腦先取得新版程式，按兩下 `deploy-windows\remote-update.bat`。
2. 第一次會在桌面建立「遠端更新公司 AR 主機」捷徑，以後直接按這個捷徑。
3. 輸入公司主機的 Windows 帳號與密碼。密碼由 Windows 遠端連線使用，本程式不會保存。
4. 等畫面顯示 `Success`，再開啟 `http://192.168.0.2:3001` 並按 **Ctrl + F5**。

遠端更新會在主機執行原本的完整更新流程：保留主機連線設定、抓取新版程式、安裝套件、更新本機資料庫欄位、重新啟動 3001 網頁，最後檢查網頁是否恢復回應。主機更新時，網頁會短暫無法使用。

## 成功判定（避免「顯示完成卻仍是舊版」）

`remote-update.bat` 會把 `remote-update-run.ps1` 經由連線直接送到主機執行，所以主機上的舊檔案不影響檢查。流程：顯示主機目前版本與最新版本 → 啟動主機的 ARSystemUpdate（沒有時用 AR-SYSTEM Remote Update）→ 等到真正跑完（最多 20 分鐘，不是固定 60 秒）→ 確認主機版本等於最新版本。若排程沒有下載新版，會直接安全快轉後再重建一次；若主機有本機修改擋住更新、排程卡住或失敗，會列出原因並顯示失敗，不會再顯示完成。帳號預設 Administrator。

## 公司現有 Docker Compose 排程（ARSystemUpdate）

若公司主機的排程是執行 `D:\SYS\AR-SYSTEM\update.bat`，這是另一個既有更新入口，不會自動使用 `update-system.bat`。

取得新版 `deploy-windows` 檔案後，在公司主機的 PowerShell（也可透過既有遠端連線）**執行一次**：

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File D:\SYS\AR-SYSTEM\deploy-windows\install-compose-update.ps1
```

這會備份原本的 `update.bat`，在第一個 Docker Compose `up`／`build` 指令前加入補欄位步驟，保留其他更新指令、排程及 `.env`。重複執行不會重複插入。若找不到獨立的 Compose 指令，安裝會停止且不改原檔。

此後每次 ARSystemUpdate 更新都先在指定的本機資料庫容器補齊支票、署名及本期退稅欄位，並送出 `NOTIFY pgrst, 'reload schema'`，成功後才重建網頁。所有補欄位在同一交易執行，可重複執行；資料庫未運作、檔案缺失或 SQL 失敗都會回傳失敗並阻止重建，不會跳過資料庫卻顯示成功。

日後新增需要主機同步的欄位，須提供可重複執行的本機升級 SQL，加入 `update-local-database.ps1` 的清單；不會盲目重跑整份歷史變更。這次未連線至公司主機，須完成上述一次性安裝，再實際執行 ARSystemUpdate 確認更新紀錄。

## 重開機後不再等待按 Y

取得本次新版後，原本 `AR-SYSTEM` 開機捷徑仍指向同一個 `start-system.bat`，不需重新安裝捷徑。開機與手動更新的網頁啟動都改用不載入個人設定、不接受互動確認的 PowerShell，並直接呼叫 `npm.cmd`；資料庫啟動的套件確認改為自動同意，若資料庫啟動失敗則停止，不會假裝正常。

這仍是「登入 Windows 後」的自動啟動，不會設定自動登入，也不修改全機執行原則、防火牆或 `.env`。只略過這次 PowerShell 程序的腳本原則；因此程式資料夾仍須只讓可信任人員修改。`npx --yes` 可能下載並執行套件，不代表完全沒有供應鏈風險；此修改未固定或升級主機原用的 CLI 版本。若仍出現 Y，請提供提示完整畫面，不能只憑 Y 判定原因。

本環境無法連入公司內網，更新後需在公司主機實際重新開機、登入 Windows，確認不用按 Y 即可從個人電腦開啟 `http://192.168.0.2:3001`。

## 無法連線時

- 自己的電腦必須連接公司內網；人在外面時，需先連公司 VPN，不能直接透過網際網路連進主機。
- 確認公司主機已開機、已登入 Windows，而且已完成上面的第一次設定。
- 若 Windows 找不到 `ssh`，請在「選用功能」安裝 **OpenSSH 用戶端**。
- 主機更新紀錄位於 `D:\SYS\AR-SYSTEM\deploy-windows\remote-update.log`，截圖時請附上更新視窗最後的訊息。
