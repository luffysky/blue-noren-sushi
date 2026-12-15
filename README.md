# 壽司疊疊疊（Sushi Stack Stack Stack）

深夜食堂風格的迴轉壽司放置合成遊戲：客人點餐、策略站點（Gate）、收集養成，
外加原創合成的和風背景音樂與音效（WebAudio 即時合成，無外部音檔）。

## 玩法概要

- 輸送帶上的壽司會經過你放置的站點：收銀站賺金幣、急行站加速、
  冷藏站保鮮、合成站把同級壽司合成更高級。
- 客人坐在櫃檯點餐，送上對的壽司賺錢與連擊；貓客人有專屬叫聲。
- 收集圖鑑、成就里程碑、開分店與轉生（聲望傳承）一路玩下去。
- 支援繁體中文、简体中文、English、日本語、한국어。

## 存檔

網站版存檔放在瀏覽器本機（localStorage），換裝置時可用遊戲內的
「備份碼」匯出／匯入搬移進度。

## 開發

```bash
npm install
npm run dev     # 本機開發
npm run build   # 型別檢查 + 打包到 dist/
```

技術：React 19 + TypeScript + Vite + Tailwind CSS v4。
部署：Vercel（連接此 repo 後，push 到 main 自動部署）。
