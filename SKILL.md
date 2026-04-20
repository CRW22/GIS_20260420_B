---
name: taipei-cool-route-demo
description: 當你要修改、除錯、延伸或驗證台北涼適移動規劃案例時使用這個 skill。它涵蓋瀏覽器定位、終點設定、本地涼適點 GeoJSON、固定排序公式、CSV 轉 GeoJSON 流程，以及 GitHub Pages 零建置部署限制。
---

# 台北涼適移動規劃案例

當任務是處理這個資料夾內的 Case B 網站時，使用這個 skill。

適合觸發這個 skill 的任務例如：

- 修復台北涼適移動規劃的定位、終點或推薦排序
- 更新涼適點原始 CSV 並重新生成展示資料
- 調整推薦卡片、示意線或外部導航連結
- 檢查這個案例是否仍可部署到 GitHub Pages

## 先讀哪些檔案

先依序讀：

1. `README.md`
2. `SPEC.md`
3. `data/notes/data_prep_notes.md`
4. 若任務跟原始資料或欄位值有關，再讀 `scripts/prepare_cool_spots_geojson.py`

主要實作檔：

- `index.html`
- `styles.css`
- `app.js`
- `scripts/prepare_cool_spots_geojson.py`
- `data/processed/taipei_cool_spots.geojson`

## 不可破壞的前提

- 維持零建置靜態站與 GitHub Pages 相容性。
- 所有資源路徑都要保持相對路徑。
- 不要引入付費導航 API、API key 或祕密設定。
- 排序邏輯必須可解釋，且和頁面文字一致。
- 所有使用者可見文字維持繁體中文。

## 互動規則

- 起點優先使用瀏覽器定位，但定位被拒絕時頁面也必須能操作。
- 使用者透過點地圖建立或移動終點，終點 marker 也可拖曳。
- 站內只畫示意線，不做 turn-by-turn。
- 外部導航連結必須帶入起點、推薦中繼點與終點。

## 固定排序邏輯

不要隨意改公式。若真的要改，必須同步更新程式、畫面說明、`README.md` 和 `SPEC.md`。

走廊模式：

- 候選點投影必須落在線段上
- 與起終點直連走廊距離必須 `<= 500m`

分數：

- `corridor_fit(<=150m=3, <=300m=2, <=500m=1)`
- `indoor(2)`
- `ac(yes=3, partial=1)`
- `water(2)`
- `seat(1)`
- `detour_penalty(>1.5x=-2, >1.2x=-1)`

Fallback：

- 如果走廊模式沒有候選點，就改看終點 `700m` 內的高分點
- UI 必須清楚顯示目前是 fallback 模式

## 資料契約

`data/processed/taipei_cool_spots.geojson` 的每筆 feature 都必須保留：

- `id`
- `name`
- `district`
- `address`
- `lat`
- `lng`
- `place_type`
- `has_ac`
- `has_seat`
- `has_water`
- `open_hours_raw`
- `note`
- `source_row`

允許值範圍：

- `place_type`: `室內` 或 `戶外`
- `has_ac`: `yes`, `partial`, `no`
- `has_seat`: `yes`, `partial`, `no`
- `has_water`: `yes`, `no`

## 更新資料的流程

原始 CSV 更新時：

1. 置換 `data/raw/臺北市涼適點資訊表.csv`
2. 執行 `python3 -B scripts/prepare_cool_spots_geojson.py`
3. 檢查重新生成的 GeoJSON 與 `data/notes/data_prep_notes.md`
4. 確認座標修正與值域標準化仍然合理

轉檔腳本應持續保證：

- 以 `cp950` 讀取 CSV
- 必要時把 DMS 座標轉成十進位
- 欄位內若有多組座標，只保留第一組合法十進位
- `open_hours_raw` 保留原始字串

## 建議工作流程

1. 先判斷任務屬於定位、排序、資料處理，還是畫面呈現。
2. 如果是互動行為問題，先看 `app.js`。
3. 如果是資料問題，先看轉檔腳本與筆記，再決定要不要手改 GeoJSON。
4. 修正保持小而可解釋，方便課堂示範。
5. 至少重新檢查一次「定位允許」與「定位拒絕」兩條操作路徑。

## 驗收檢查

完成前至少確認：

- 頁面可由 `python3 -m http.server` 開啟。
- 地圖可正常顯示 OSM 底圖。
- 定位被拒絕時頁面仍可操作。
- 點地圖會建立終點並重算結果。
- 拖曳起點或終點都會重算前 3 名候選點。
- 外部導航連結仍有帶入起點、中繼點與終點。
- 若走廊內沒有候選點，UI 會明確切到 fallback 模式。

## 不要做

- 用不可解釋的黑箱規則取代既有公式
- 明明已有 GeoJSON，卻改成在瀏覽器端即時解析 CSV
- 把開放時間硬整理成虛構的結構化欄位
- 因為方便就自行新增原本不存在的欄位
