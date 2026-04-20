from __future__ import annotations

import csv
import json
import re
from collections import Counter
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
RAW_PATH = ROOT / "data" / "raw" / "臺北市涼適點資訊表.csv"
OUT_PATH = ROOT / "data" / "processed" / "taipei_cool_spots.geojson"
NOTES_PATH = ROOT / "data" / "notes" / "data_prep_notes.md"

DECIMAL_RE = re.compile(r"-?\d+(?:\.\d+)?")
DMS_RE = re.compile(
    r"(?P<deg>\d+(?:\.\d+)?)\s*[°º]\s*(?P<minute>\d+(?:\.\d+)?)\s*['′]\s*(?P<second>\d+(?:\.\d+)?)\s*[\"”″]?\s*(?P<direction>[NSEW])?",
    re.IGNORECASE,
)


def compact(text: str) -> str:
    return " ".join(text.split())


def parse_flag(value: str) -> str:
    clean = compact(value)
    if clean.startswith("Y"):
      return "partial" if "部分" in clean else "yes"
    return "no"


def parse_water(value: str) -> str:
    return "yes" if compact(value).startswith("Y") else "no"


def parse_coordinate(raw_value: str, axis: str, row_number: int, name: str, fixes: list[str]) -> float | None:
    value = raw_value.strip()
    if not value:
        fixes.append(f"- 第 {row_number} 列 `{name}`：{axis} 欄位為空，該筆不輸出。")
        return None

    if any(symbol in value for symbol in ("°", "º", "'", "′")):
        match = DMS_RE.search(value)
        if not match:
            fixes.append(f"- 第 {row_number} 列 `{name}`：{axis} 無法解析 DMS，原值 `{value}`。")
            return None

        degree = float(match.group("deg"))
        minute = float(match.group("minute"))
        second = float(match.group("second"))
        direction = (match.group("direction") or "").upper()

        decimal = degree + minute / 60 + second / 3600
        if direction in {"S", "W"}:
            decimal *= -1

        fixes.append(
            f"- 第 {row_number} 列 `{name}`：{axis} 由 DMS 轉十進位 `{value}` → `{decimal:.6f}`。"
        )
        return decimal

    matches = DECIMAL_RE.findall(value)
    if not matches:
        fixes.append(f"- 第 {row_number} 列 `{name}`：{axis} 找不到合法十進位座標，原值 `{value}`。")
        return None

    if len(matches) > 1:
        fixes.append(
            f"- 第 {row_number} 列 `{name}`：{axis} 發現多個座標值 `{value}`，保留第一個 `{matches[0]}`。"
        )

    return float(matches[0])


def build_feature(row: dict[str, str], row_number: int, fixes: list[str]) -> dict[str, object] | None:
    name = compact(row["名稱"])
    lng = parse_coordinate(row["經度"], "經度", row_number, name, fixes)
    lat = parse_coordinate(row["緯度"], "緯度", row_number, name, fixes)

    if lat is None or lng is None:
        return None

    note_parts = [compact(row["其他特色及亮點"]), compact(row["備註"])]
    note = "｜".join(part for part in note_parts if part)

    props = {
        "id": f"cool-{row_number:04d}",
        "name": name,
        "district": compact(row["行政區"]),
        "address": compact(row["地址"]),
        "lat": round(lat, 6),
        "lng": round(lng, 6),
        "place_type": compact(row["設施地點（戶外或室內）"]) or "未標示",
        "has_ac": parse_flag(row["冷氣"]),
        "has_seat": parse_flag(row["座位"]),
        "has_water": parse_water(row["飲水設施（例如：飲水機；直飲台；奉茶點等）"]),
        "open_hours_raw": row["開放時間"].strip(),
        "note": note,
        "source_row": row_number,
    }

    return {
        "type": "Feature",
        "properties": props,
        "geometry": {
            "type": "Point",
            "coordinates": [props["lng"], props["lat"]],
        },
    }


def write_notes(feature_count: int, place_type_counts: Counter[str], district_counts: Counter[str], fixes: list[str]) -> None:
    notes = [
        "# 案例 B 資料整理筆記",
        "",
        "## 原始資料",
        "",
        f"- 檔名：`{RAW_PATH.name}`",
        "- 編碼：`cp950`",
        "- 來源：臺北市資料大平臺「臺北市涼適點」原始匯出檔",
        "",
        "## 輸出成果",
        "",
        f"- 輸出檔：`{OUT_PATH.name}`",
        f"- 輸出筆數：`{feature_count}`",
        "",
        "## 固定欄位",
        "",
        "- `id`",
        "- `name`",
        "- `district`",
        "- `address`",
        "- `lat`",
        "- `lng`",
        "- `place_type`",
        "- `has_ac`",
        "- `has_seat`",
        "- `has_water`",
        "- `open_hours_raw`",
        "- `note`",
        "- `source_row`",
        "",
        "## 清理規則",
        "",
        "- `place_type` 直接保留 `室內` / `戶外`",
        "- `has_ac`、`has_seat` 將 `Y` 轉成 `yes`，含「部分區域」轉成 `partial`，其餘轉成 `no`",
        "- `has_water` 將 `Y` 轉成 `yes`，其餘轉成 `no`",
        "- `open_hours_raw` 保留原字串，不做時間標準化",
        "- `note` 合併「其他特色及亮點」與「備註」",
        "",
        "## 本次座標修正",
        "",
    ]

    if fixes:
        notes.extend(fixes)
    else:
        notes.append("- 本次未發現需修正的座標。")

    notes.extend(
        [
            "",
            "## 類型概況",
            "",
            *[
                f"- `{place_type}`：{count} 筆"
                for place_type, count in sorted(place_type_counts.items(), key=lambda item: item[0])
            ],
            "",
            "## 行政區概況",
            "",
            *[
                f"- `{district}`：{count} 筆"
                for district, count in sorted(district_counts.items(), key=lambda item: item[0])
            ],
        ]
    )

    NOTES_PATH.write_text("\n".join(notes) + "\n", encoding="utf-8")


def main() -> None:
    fixes: list[str] = []
    features: list[dict[str, object]] = []

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    NOTES_PATH.parent.mkdir(parents=True, exist_ok=True)

    with RAW_PATH.open("r", encoding="cp950", newline="") as source:
        reader = csv.DictReader(source)
        for row_number, row in enumerate(reader, start=2):
            feature = build_feature(row, row_number, fixes)
            if feature is not None:
                features.append(feature)

    feature_collection = {
        "type": "FeatureCollection",
        "name": "taipei_cool_spots",
        "features": features,
    }

    OUT_PATH.write_text(
        json.dumps(feature_collection, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    place_type_counts = Counter(feature["properties"]["place_type"] for feature in features)
    district_counts = Counter(feature["properties"]["district"] for feature in features)
    write_notes(len(features), place_type_counts, district_counts, fixes)

    print(f"Wrote {len(features)} features to {OUT_PATH}")
    print(f"Wrote notes to {NOTES_PATH}")


if __name__ == "__main__":
    main()
