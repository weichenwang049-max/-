# 重機工地 Online — 給 Claude 的工作規則

- 回報一律用繁體中文。
- 正式網站 https://excavator-online.onrender.com 由 Render 手動部署 main。**自動檢查與自動修復一律開分支＋PR，不要直接推 main，也不要按部署**；由使用者試玩確認後才合併、部署。
- 遊戲原始碼在 `game-src/src/`（sim.js 物理、models.js 外觀、app.js 介面、net.js 連線、touch.js 手機操作、mission.js 合作任務、tutor.js 教學、demolish.js 拆除物理（五種工具與可破壞建築）、demoview.js 拆除場畫面）。打包也會產生 `public/demolish.html`（單人拆除場，網址 /demolish）與 `public/crane200.html`。`cd game-src && npm i && node build.mjs` 會打包成 `public/index.html`（務必一起提交）。
- 一鍵檢查：`cd game-src && node test/check.mjs`（約 12 分鐘；需要 playwright，雲端容器已預裝）。報告寫在 `game-src/test/REPORT.md`。只跑部分：`ONLY=9,15 node test/run.mjs`、`SEEDS=2 SEC=30 node test/soak.mjs`、`SKIP_MP=1`。
- 物理穩定性鐵則：120 Hz 顯式力模型要守 ωdt<1、c·dt/m<1（彈簧、阻尼、控制器增益都算）。每步正負跳動（巡檢的「抖動」）幾乎都是這個原因：調軟、限制每步變化量，不要靠加大阻尼。容易漏算的模式：寬支撐腳對窄底盤的「側傾」（k=4·padK·z²，I=底盤橫向慣量）、輕吊鉤夾在鋼索與吊帶之間（(k索+4k帶)/m鉤）。
- 修 BUG 時不可以為了讓測試過而放寬測試門檻，除非能說明原門檻本身不合理（寫在 PR 說明裡）。
