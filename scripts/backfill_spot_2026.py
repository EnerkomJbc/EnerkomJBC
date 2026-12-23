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
    start = dt.date(2026, 1, 1)
    end = dt.date(2026, 6, 1)
    day = start
    while day < end:
        rows = daily_rows(day)
        # Build real local timestamps by stepping in UTC; this handles 92/100
        # quarter-hours on the Czech daylight-saving transition days.
        local_start = dt.datetime.combine(day, dt.time.min, TZ)
        next_day = day + dt.timedelta(days=1)
        local_end = dt.datetime.combine(next_day, dt.time.min, TZ)
        utc_start = local_start.astimezone(dt.timezone.utc)
        utc_end = local_end.astimezone(dt.timezone.utc)
        instants = []
        cursor = utc_start
        while cursor < utc_end:
            instants.append(cursor.astimezone(TZ))
            cursor += dt.timedelta(minutes=15)
        if len(rows) != len(instants):
            raise RuntimeError(f"{day}: source has {len(rows)} values, expected {len(instants)}")
        for (source_time, price), instant in zip(rows, instants):
            if source_time != instant.strftime("%H:%M"):
                raise RuntimeError(f"{day}: source time {source_time} does not match expected {instant:%H:%M}")
            key = day.strftime("%Y-%m")
            by_month.setdefault(key, []).append((instant.isoformat(timespec="seconds"), f"{price:.2f}"))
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
