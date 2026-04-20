# 案例 B SPEC：台北涼適移動規劃

## 核心需求

- 地圖預設顯示台北市範圍
- 起點優先使用瀏覽器定位，若失敗則使用可拖曳起點 marker
- 使用者點地圖建立終點，終點 marker 也可拖曳
- 讀取本地 `data/processed/taipei_cool_spots.geojson`
- 推薦結果固定顯示前 3 名候選點
- 地圖同時顯示：
  - 起點
  - 終點
  - 推薦中繼點
  - 前 3 名候選點
  - 起點 → 推薦點 → 終點示意線

## 資料契約

`taipei_cool_spots.geojson` 每筆 feature 固定欄位：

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

欄位值約定：

- `place_type`：`室內` 或 `戶外`
- `has_ac`：`yes`、`partial`、`no`
- `has_seat`：`yes`、`partial`、`no`
- `has_water`：`yes`、`no`

## 固定排序規則

### 走廊候選條件

- 候選點在線段投影範圍內
- 離起終點直連走廊 <= 500 公尺

### 分數公式

- `corridor_fit(<=150m=3, <=300m=2, <=500m=1)`
- `indoor(2)`
- `ac(yes=3, partial=1)`
- `water(2)`
- `seat(1)`
- `detour_penalty(>1.5x = -2, >1.2x = -1)`

### Fallback

- 若走廊內沒有候選，退回終點 700 公尺內的高分點
- fallback 模式仍需清楚顯示為「終點周邊模式」

## UI 與互動

- 桌面版：左側說明與推薦卡片，右側地圖
- 手機版：地圖在上，卡片區在下
- 點地圖可建立或移動終點
- 拖曳起點或終點時，結果即時重算
- 推薦卡片需顯示：
  - 分數
  - 設施標籤
  - 原始開放時間
  - 起點距離 / 終點距離
  - 外部步行導航連結

## 明確不做

- 不使用付費 API
- 不在站內做道路級 turn-by-turn
- 不把開放時間強制清洗成統一格式
- 不讓 AI 自行發明不存在的欄位

## 驗收標準

- 定位允許與拒絕兩種情境都能操作
- 點地圖後一定能產生推薦結果或空狀態說明
- 前 3 名排序符合固定公式
- `python3 -m http.server` 與 GitHub Pages 都能正常開啟
- 外部導航連結可帶入起點、推薦點與終點
