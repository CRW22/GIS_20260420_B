# 案例 B：台北涼適移動規劃

這個案例是一個可直接部署到 GitHub Pages 的靜態地圖工具。使用者可先用瀏覽器定位取得起點，再透過點地圖設定「下一個點」作為終點；系統會從台北市涼適點資料中挑出最適合中途停留的 3 個候選點，並畫出起點 → 推薦涼適點 → 終點的示意路徑。

## Demo 內容

- 起點：優先使用瀏覽器定位，失敗時退回可拖曳起點
- 終點：使用者直接點地圖建立，之後也可拖曳
- 候選點：來自 `data/processed/taipei_cool_spots.geojson`
- 推薦規則：
  - 先找位於起終點直線走廊內的候選點
  - 依室內、冷氣、飲水、座位與繞行成本排序
  - 無走廊候選時，退回終點 700 公尺內的高分點
- 導航方式：站內只畫示意路徑，實際步行導航交由外部地圖連結

## 專案結構

```text
案例B_高溫友善旅遊路線/
├─ index.html
├─ styles.css
├─ app.js
├─ SKILL.md
├─ README.md
├─ SPEC.md
├─ AGENTS.md
├─ data/
│  ├─ raw/
│  │  ├─ README.md
│  │  └─ 臺北市涼適點資訊表.csv
│  ├─ processed/
│  │  └─ taipei_cool_spots.geojson
│  └─ notes/
│     └─ data_prep_notes.md
├─ outputs/
└─ scripts/
   └─ prepare_cool_spots_geojson.py
```

## 在 Codex App 使用 Skill

這個案例附了一份 `SKILL.md`，適合學生在 Codex App 先載入案例脈絡，再開始修改。

建議順序：

1. 先讀 `SKILL.md`
2. 再讀 `README.md`、`SPEC.md`
3. 若要讓 Codex 直接協作，再讀 `AGENTS.md`

建議起手提示：

```text
請依照這個案例的 SKILL.md 協助我，先理解 README.md、SPEC.md、AGENTS.md，再幫我處理台北涼適移動規劃案例。
```

## 資料更新方式

若原始 CSV 更新，先在本資料夾執行：

```bash
python3 scripts/prepare_cool_spots_geojson.py
```

這會更新：

- `data/processed/taipei_cool_spots.geojson`
- `data/notes/data_prep_notes.md`

## 本地預覽

在這個資料夾內執行：

```bash
python3 -m http.server 8000
```

瀏覽器打開：

- `http://127.0.0.1:8000/`

## GitHub Pages 部署

1. 建立新的 GitHub repo
2. 將本資料夾內容放到 repo root
3. 啟用 GitHub Pages，從 root 發佈
4. 確認 `data/processed/taipei_cool_spots.geojson` 與 `app.js` 使用的都是相對路徑

## 排序規則摘要

本案例固定使用下列規則：

- 走廊條件：候選點在線段投影範圍內，且離起終點直連走廊不超過 500 公尺
- 分數：
  - `corridor_fit(<=150m=3, <=300m=2, <=500m=1)`
  - `indoor(2)`
  - `ac(yes=3, partial=1)`
  - `water(2)`
  - `seat(1)`
  - `detour_penalty(>1.5x = -2, >1.2x = -1)`

## 已知限制

- 路線只畫示意折線，不做道路級 turn-by-turn
- 估計步行時間依直線距離推估，僅供教學展示
- 原始開放時間欄位保留原文，不做統一標準化
