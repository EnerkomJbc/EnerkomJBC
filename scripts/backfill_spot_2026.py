#!/usr/bin/env python3
"""Backfill Jan-May 2026 OTE quarter-hour spot prices into the ENERKOM archive."""
import csv
import datetime as dt
import re
import time
from pathlib import Path
from zoneinfo import ZoneInfo

import requests
from bs4 import BeautifulSoup

ROOT = Path("DATA_WEB/2026/data_spot")
TZ = ZoneInfo("Europe/Prague")
BASE = "https://www.spotovaelektrina.cz/denni-ceny/{date}"
SESSION = requests.Session()
SESSION.headers.update({"User-Agent": "ENERKOM-Jablonecko-SPOT-archive/1.0"})

def parse_price(value):
    # Source table is CZK/MWh; archive is CZK/kWh.
    cleaned = re.sub(r"[^0-9,.-]", "", value.replace("\u00a0", "").replace(" ", ""))
    if not cleaned:
        raise ValueError(f"Cannot parse price: {value!r}")
    return round(float(cleaned.replace(",", ".")) / 1000.0, 2)

def daily_rows(day):
    url = BASE.format(date=day.isoformat())
    response = SESSION.get(url, timeout=30)
    response.raise_for_status()
    soup = BeautifulSoup(response.text, "html.parser")
    for table in soup.find_all("table"):
        headers = " ".join(th.get_text(" ", strip=True) for th in table.find_all("th"))
        if "Čas" not in headers or "Cena Kč/MWh" not in headers:
            continue
        rows = []
        for tr in table.find_all("tr"):
            cells = [td.get_text(" ", strip=True) for td in tr.find_all(["td", "th"])]
            if len(cells) >= 2 and re.fullmatch(r"\d{2}:\d{2}", cells[0]):
                rows.append((cells[0], parse_price(cells[1])))
        if rows:
            return rows
    raise RuntimeError(f"No quarter-hour price table found for {day} ({url})")

def main():
    ROOT.mkdir(parents=True, exist_ok=True)
    by_month = {}
    day = dt.date(2026, 1, 1)
    end = dt.date(2026, 6, 1)
    while day < end:
        rows = daily_rows(day)
        # This historical source publishes a fixed 96-slot daily series,
        # including DST transition days. Keep its 24-slot demonstration
        # sequence intact and use the Prague offset valid at local noon.
        if len(rows) != 96:
            raise RuntimeError(f"{day}: source has {len(rows)} values, expected 96")
        offset = dt.datetime.combine(day, dt.time(12), TZ).utcoffset()
        fixed_tz = dt.timezone(offset)
        for index, (source_time, price) in enumerate(rows):
            expected = f"{index // 4:02d}:{(index % 4) * 15:02d}"
            if source_time != expected:
                raise RuntimeError(f"{day}: source time {source_time} does not match expected {expected}")
            timestamp = dt.datetime.combine(
                day, dt.time(index // 4, (index % 4) * 15), fixed_tz
            ).isoformat(timespec="seconds")
            key = day.strftime("%Y-%m")
            by_month.setdefault(key, []).append((timestamp, f"{price:.2f}"))
        print(f"OK {day}: {len(rows)} quarter-hours", flush=True)
        time.sleep(0.15)
        day += dt.timedelta(days=1)

    for month, values in sorted(by_month.items()):
        path = ROOT / f"spot_{month}.csv"
        with path.open("w", newline="", encoding="utf-8") as handle:
            writer = csv.writer(handle, lineterminator="\n")
            writer.writerow(["datetime", "price_15min"])
            writer.writerows(values)
        print(f"CREATED {path}: {len(values)} rows", flush=True)

if __name__ == "__main__":
    main()
