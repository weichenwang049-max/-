# 重機工地 Online

手機與電腦都能玩的網頁遊戲：挖土機、拖車、吊車三台真實物理重機（Rapier 物理引擎、120 Hz）。

- **單人遊戲**：自己用 Tab 輪流開三台，可看教學示範（T）。
- **連線合作**：建立房間得到 4 碼房號，把邀請連結傳給朋友。每房最多 4 人：挖土機、拖車、吊車三位司機，加上一位現場指揮（觀看、加鋼板、修拖車）。
- **合作任務**：挖 2 m³ 土倒上板車、吊車把混凝土塊吊上板車，拖車載到終點綠圈停穩。
- 舊版拆房子在 `/classic`。

## 運作方式

第一個進房的人是房主，物理在房主的裝置上跑；其他人送操作給房主，房主每秒廣播 15 次車輛狀態。房主離開時，下一位玩家自動接手。

## 執行

```
npm install
npm start          # http://localhost:3000
```

部署：Render 免費 Web Service（render.yaml），健康檢查 `/health`。

## 改遊戲

原始碼在 `game-src/`（從模擬器專案來，build.mjs 把 three.js、Rapier 與 src/*.js 打包成單一 `public/index.html`）。要重新打包需在模擬器專案中安裝 three@0.160 與 @dimforge/rapier3d-compat@0.21 後執行 `node build.mjs`。
