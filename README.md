# 重機工地 Online：多人拆房子

最多 4 人用手機或電腦各開一台挖土機，一起拆同一棟房子，打下最多牆塊的人贏。

## 本機執行

```
npm install
npm start
```

開啟 http://localhost:3000 ，輸入名字和房號。朋友輸入同一個房號就會進到同一個工地。

## 部署到 Render（免費）

1. 登入 https://render.com （可用 GitHub 帳號）。
2. New → Blueprint，選這個 repo，Render 會讀 `render.yaml` 自動建立服務。
3. 部署完成後會拿到 `https://excavator-online-xxxx.onrender.com`，把網址傳給朋友即可。

免費方案閒置 15 分鐘會休眠，第一個人打開時要等大約一分鐘喚醒。

## 架構

- `server.js`：Node + ws。房間、玩家座位（最多 4 人）、被打掉的牆塊、分數。
- `public/index.html`：Three.js + cannon-es 單檔遊戲。牆塊破壞由伺服器裁定後廣播；挖土機姿態每秒同步 15 次；碎塊物理在各自裝置上計算。
