# AGENTS.md

你是這個專案的 AI coding 助手。此案例是 GitHub Pages 相容的靜態展示站，後續修改必須優先維持：

- 相對路徑正確
- 無祕密金鑰
- 無 bundler 依賴
- 排序公式固定且可解釋

## 開始前必做

1. 如果是在 Codex App 或其他 AI 協作情境，先讀 `SKILL.md`
2. 再讀 `README.md` 與 `SPEC.md`
3. 再讀 `data/notes/data_prep_notes.md`
4. 若原始 CSV 有更新，先跑 `python3 scripts/prepare_cool_spots_geojson.py`
5. 確認 `data/processed/taipei_cool_spots.geojson` 的欄位與值域沒有被破壞

## Skill 使用指示

- 在 Codex App 中，預設先依 `SKILL.md` 取得案例脈絡、排序公式與建議流程，再依本檔執行
- 若使用者尚未明講，可主動建議：「請依照這個專案的 SKILL.md 協助我」
- `SKILL.md` 負責案例導向與建議流程，`AGENTS.md` 負責硬限制、資料值域與驗收提醒
- 若 `SKILL.md` 與目前資料或程式狀態不一致，應先指出差異，再進行修改

## 工作原則

- 不要改成依賴付費或需要 API key 的導航服務
- 不要自行新增不存在的資料欄位
- 不要把 `open_hours_raw` 強制標準化
- 不要更改已約定的排序公式，除非同步更新 `README.md`、`SPEC.md` 與畫面說明
- 所有使用者可見文字維持繁體中文

## 允許的修改範圍

- `index.html`
- `styles.css`
- `app.js`
- `SKILL.md`
- `scripts/prepare_cool_spots_geojson.py`
- `data/processed/taipei_cool_spots.geojson`
- `data/notes/data_prep_notes.md`
- `README.md`
- `SPEC.md`

## 資料限制

- `has_ac` 允許值：`yes`、`partial`、`no`
- `has_seat` 允許值：`yes`、`partial`、`no`
- `has_water` 允許值：`yes`、`no`
- `place_type` 允許值：`室內`、`戶外`

## 驗收提醒

- 定位被拒絕時仍可拖曳起點
- 點地圖後要能建立終點並即時重算
- 前 3 名候選點要在地圖與側欄同步更新
- 外部導航連結要帶入起點、推薦點與終點
