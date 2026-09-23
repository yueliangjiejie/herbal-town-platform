#!/usr/bin/env python3
"""生成多年份二十四节气日历（Asia/Shanghai 日期），写入 clinic/backend/app/data/solar_terms.json。

算法：Meeus《Astronomical Algorithms》低阶太阳视黄经级数（约 0.01° 精度，时刻误差约 15 分钟），
迭代求目标黄经交点时刻后转 UTC+8 取日期。每年份的 24 个节气日期必须全部落在该公历年内的
合理窗口，且 2026 年输出必须与香港天文台对照表（solar_terms_2026.json）逐项一致才允许写入。

用法：python3 scripts/generate_solar_terms.py [起始年 结束年]（默认 2027 2030）
"""
import json
import math
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LEGACY_2026_PATH = ROOT / "clinic/backend/app/data/solar_terms_2026.json"
OUTPUT_PATH = ROOT / "clinic/backend/app/data/solar_terms.json"

# (名称, 目标视黄经°)。春分=0°，每 15° 一个节气。
TERMS = [
    ("小寒", 285), ("大寒", 300), ("立春", 315), ("雨水", 330),
    ("惊蛰", 345), ("春分", 0), ("清明", 15), ("谷雨", 30),
    ("立夏", 45), ("小满", 60), ("芒种", 75), ("夏至", 90),
    ("小暑", 105), ("大暑", 120), ("立秋", 135), ("处暑", 150),
    ("白露", 165), ("秋分", 180), ("寒露", 195), ("霜降", 210),
    ("立冬", 225), ("小雪", 240), ("大雪", 255), ("冬至", 270),
]
# 每个节气在公历年中的常规出现月份（用于迭代初值与结果合理性检查）。
EXPECTED_MONTH = {
    "小寒": 1, "大寒": 1, "立春": 2, "雨水": 2, "惊蛰": 3, "春分": 3,
    "清明": 4, "谷雨": 4, "立夏": 5, "小满": 5, "芒种": 6, "夏至": 6,
    "小暑": 7, "大暑": 7, "立秋": 8, "处暑": 8, "白露": 9, "秋分": 9,
    "寒露": 10, "霜降": 10, "立冬": 11, "小雪": 11, "大雪": 12, "冬至": 12,
}
# 节气时刻的 ΔT（TT-UT）近似秒数：2026 年约 69 秒，2030 年前误差 <1 秒。
DELTA_T_SECONDS = 69
CST = timezone(timedelta(hours=8))


def julian_day(moment: datetime) -> float:
    y, m = moment.year, moment.month
    if m <= 2:
        y -= 1
        m += 12
    q = math.floor(y / 100)
    b = 2 - q + math.floor(q / 4)
    return (math.floor(365.25 * (y + 4716)) + math.floor(30.6001 * (m + 1))
            + moment.day + b - 1524.5
            + (moment.hour + moment.minute / 60 + moment.second / 3600) / 24)


def apparent_solar_longitude(jd: float) -> float:
    t = (jd - 2451545.0) / 36525.0
    l0 = 280.46646 + 36000.76983 * t + 0.0003032 * t * t
    m = math.radians(357.52911 + 35999.05029 * t - 0.0001537 * t * t)
    c = ((1.914602 - 0.004817 * t - 0.000014 * t * t) * math.sin(m)
         + (0.019993 - 0.000101 * t) * math.sin(2 * m)
         + 0.000289 * math.sin(3 * m))
    omega = math.radians(125.04 - 1934.136 * t)
    return (l0 + c - 0.00569 - 0.00478 * math.sin(omega)) % 360


def term_instant(year: int, target_deg: float) -> datetime:
    """求目标视黄经交点时刻并转 UTC+8。

    先从当年 1 月 1 日正向推进（黄经差取模）落到目标附近，再用带符号黄经差
    （(-180,180]）牛顿细化，避免收敛附近过冲被取模放大成整年跳变。
    """
    jd = julian_day(datetime(year, 1, 1)) + DELTA_T_SECONDS / 86400.0
    jd += (target_deg - apparent_solar_longitude(jd)) % 360 / 0.98564733
    for _ in range(60):
        signed = ((target_deg - apparent_solar_longitude(jd)) + 180) % 360 - 180
        if abs(signed) < 1e-9:
            break
        jd += signed / 0.98564733
    utc_moment = datetime(2000, 1, 1, 12, tzinfo=utc_stub()) + timedelta(days=jd - 2451545.0) - timedelta(seconds=DELTA_T_SECONDS)
    return utc_moment.astimezone(CST)


def utc_stub():
    return timezone.utc


def compute_year(year: int) -> list[dict]:
    rows = []
    for name, target in TERMS:
        moment = term_instant(year, target)
        if moment.year != year or moment.month != EXPECTED_MONTH[name]:
            raise SystemExit(f"{year} {name} 计算结果异常：{moment}（期望 {EXPECTED_MONTH[name]} 月）")
        rows.append({"name": name, "month": moment.month, "day": moment.day})
    return rows


def main() -> None:
    legacy = json.loads(LEGACY_2026_PATH.read_text(encoding="utf-8"))
    hko_2026 = {item["name"]: (item["month"], item["day"]) for item in legacy["terms"]}
    editorial = {item["name"]: item for item in legacy["terms"]}

    computed_2026 = {row["name"]: (row["month"], row["day"]) for row in compute_year(2026)}
    mismatch = {name: (computed_2026[name], hko_2026[name]) for name in hko_2026 if computed_2026[name] != hko_2026[name]}
    if mismatch:
        raise SystemExit(f"算法与 2026 年香港天文台锚点不一致，拒绝写入：{mismatch}")

    start, end = (2027, 2030) if len(sys.argv) < 3 else (int(sys.argv[1]), int(sys.argv[2]))
    existing = {}
    if OUTPUT_PATH.exists():
        existing = json.loads(OUTPUT_PATH.read_text(encoding="utf-8")).get("years", {})
    # 2026 直接沿用已核对的香港天文台条目（含项目策划字段）。
    years = {
        "2026": {
            "date_source": legacy["date_source"],
            "date_source_url": legacy["date_source_url"],
            "terms": [editorial[name] for name, _ in TERMS],
        }
    }
    for year in range(start, end + 1):
        computed = {row["name"]: row for row in compute_year(year)}
        years[str(year)] = {
            "date_source": "Meeus 低阶太阳视黄经级数计算（scripts/generate_solar_terms.py，经 2026 香港天文台锚点校验，时刻误差约 15 分钟）",
            "terms": [{**editorial[name], **computed[name]} for name, _ in TERMS],
        }
    payload = {
        "schema_version": "2.0",
        "timezone": "Asia/Shanghai (UTC+8)",
        "editorial_fields": legacy.get("editorial_fields", []),
        "notice": "节气日期用于 UTC+8 文化学习和任务调度；食养主题与药材关注为项目策划字段，不属于天文台数据，不构成医疗建议。新增年份请运行 scripts/generate_solar_terms.py 并保留 2026 锚点校验。",
        "years": years,
    }
    OUTPUT_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"已写入 {OUTPUT_PATH}：{', '.join(years)} 共 {len(years)} 个年份；2026 锚点校验通过（24/24）。")


if __name__ == "__main__":
    main()
