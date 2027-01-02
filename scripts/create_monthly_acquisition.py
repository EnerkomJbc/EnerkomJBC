#!/usr/bin/env python3
"""Create the monthly ENERKOM acquisition snapshot by carrying forward the previous month.

The operation is idempotent: an existing target file is never overwritten.
Direct/indirect identities are inherited; branch stages and commission splits are
recalculated from the EAN validity dates for the first day of the new month.
"""
from __future__ import annotations

import json
import sys
from datetime import date, datetime, timezone
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
ACQUISITION_DIR = ROOT / "DATA_WEB" / "AKVIZICE"
EANS_PATH = ROOT / "DATA_WEB" / "CLENOVE" / "eany.json"


def shift_month(year: int, month: int, delta: int) -> tuple[int, int]:
    index = year * 12 + month - 1 + delta
    return index // 12, index % 12 + 1


def parse_period(value: str) -> tuple[int, int]:
    try:
        year_text, month_text = value.split("-", 1)
        year, month = int(year_text), int(month_text)
        date(year, month, 1)
        return year, month
    except Exception as exc:
        raise ValueError("Období musí být ve formátu RRRR-MM.") from exc


def load_json(path: Path):
    with path.open("r", encoding="utf-8") as handle:
        return json.load(handle)


def main() -> int:
    requested = (sys.argv[1] if len(sys.argv) > 1 else "").strip()
    today = datetime.now(timezone.utc).date()
    year, month = parse_period(requested) if requested else (today.year, today.month)
    period = f"{year:04d}-{month:02d}"
    previous_year, previous_month = shift_month(year, month, -1)
    previous_period = f"{previous_year:04d}-{previous_month:02d}"

    target_path = ACQUISITION_DIR / f"{period}.json"
    if target_path.exists():
        print(f"BEZE ZMĚNY: {target_path.relative_to(ROOT)} již existuje; historie zůstává nedotčena.")
        return 0

    previous_path = ACQUISITION_DIR / f"{previous_period}.json"
    if not previous_path.exists():
        raise FileNotFoundError(f"Chybí předchozí měsíční evidence: {previous_path.relative_to(ROOT)}")
    if not EANS_PATH.exists():
        raise FileNotFoundError("Chybí DATA_WEB/CLENOVE/eany.json.")

    previous = load_json(previous_path)
    eans = load_json(EANS_PATH)
    if previous.get("period") != previous_period:
        raise ValueError("Předchozí soubor neodpovídá očekávanému období.")
    if not isinstance(previous.get("rules"), dict) or not isinstance(previous.get("assignments"), list):
        raise ValueError("Předchozí Akvizice JSON nemá očekávanou strukturu.")
    if not isinstance(eans, list):
        raise ValueError("eany.json nemá očekávanou strukturu.")

    ean_by_number = {str(item.get("ean", "")).strip(): item for item in eans}
    month_start = date(year, month, 1)
    assignments = previous["assignments"]
    seen = set()
    normalized = []
    branch_counts: dict[str, int] = {}

    for original in assignments:
        row = dict(original)
        number = str(row.get("ean", "")).strip()
        direct_id = row.get("directAcquirerMemberId")
        if not number or number in seen:
            raise ValueError(f"Prázdný nebo duplicitní EAN v Akvizici: {number!r}")
        seen.add(number)
        if not direct_id:
            raise ValueError(f"EAN {number} nemá určeného přímého akvizitora.")
        ean = ean_by_number.get(number)
        if not ean:
            raise ValueError(f"EAN {number} z měsíční evidence chybí v eany.json.")
        valid_from_text = str(ean.get("validFrom") or "")[:10]
        try:
            valid_from = date.fromisoformat(valid_from_text)
        except ValueError as exc:
            raise ValueError(f"EAN {number} nemá platné validFrom: {valid_from_text!r}") from exc
        row["_validFromForCalculation"] = valid_from
        normalized.append(row)
        if valid_from < month_start:
            branch_counts[direct_id] = branch_counts.get(direct_id, 0) + 1

    tier_rates = previous["rules"].get("directTierRatesPerKwh")
    per_side_rate = float(previous["rules"].get("perSideRatePerKwh", 0.12))
    if not isinstance(tier_rates, list) or len(tier_rates) != 4 or per_side_rate <= 0:
        raise ValueError("Sazby v pravidlech Akvizice nejsou úplné.")

    indirect_count = 0
    for row in normalized:
        row.pop("_validFromForCalculation", None)
        direct_id = row["directAcquirerMemberId"]
        branch_count = branch_counts.get(direct_id, 0)
        # A completely new branch starts in the first tariff tier.
        effective_stage = max(1, min(branch_count, 4))
        direct_tier_rate = float(tier_rates[effective_stage - 1])
        indirect_id = row.get("indirectAcquirerMemberId")
        row["branchEanCount"] = branch_count
        row["branchStage"] = effective_stage
        row["directTierRatePerKwh"] = direct_tier_rate
        if indirect_id:
            indirect_count += 1
            indirect_rate = round(per_side_rate - direct_tier_rate, 10)
            direct_share = round(direct_tier_rate / per_side_rate * 100, 8)
            row["directSharePercent"] = direct_share
            row["indirectSharePercent"] = round(100 - direct_share, 8)
            row["directRatePerKwh"] = direct_tier_rate
            row["indirectRatePerKwh"] = indirect_rate
        else:
            row["directSharePercent"] = float(previous["rules"].get("noIndirectDirectSharePercent", 100))
            row["indirectSharePercent"] = float(previous["rules"].get("noIndirectIndirectSharePercent", 0))
            row["directRatePerKwh"] = float(previous["rules"].get("noIndirectDirectRatePerKwh", per_side_rate))
            row["indirectRatePerKwh"] = 0

    result = dict(previous)
    result["period"] = period
    result["previousPeriod"] = previous_period
    result["inheritedFromPeriod"] = previous_period
    result["status"] = "open"
    result["createdAt"] = datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    result["source"] = {
        "type": "carried-forward",
        "description": f"Převzetí přiřazení z období {previous_period} a přepočet stupňů akvizičních větví pro {period}."
    }
    result["assignments"] = normalized
    notes = list(result.get("notes") or [])
    if notes:
        notes[0] = (
            f"V tomto období je určen nepřímý akvizitor u {indirect_count} z {len(normalized)} EAN."
            if indirect_count else
            f"V tomto období není u žádného z {len(normalized)} EAN určen nepřímý akvizitor; přímému náleží celý fond 0,12 Kč/kWh."
        )
    result["notes"] = notes

    target_path.parent.mkdir(parents=True, exist_ok=True)
    with target_path.open("x", encoding="utf-8", newline="\n") as handle:
        json.dump(result, handle, ensure_ascii=False, indent=2)
        handle.write("\n")

    print(f"VYTVOŘENO: {target_path.relative_to(ROOT)}")
    print(f"PŘEVZATO Z: {previous_period}")
    print(f"EAN: {len(normalized)} | EAN s nepřímým akvizitorem: {indirect_count}")
    for direct_id, count in sorted(branch_counts.items()):
        stage = max(1, min(count, 4))
        print(f"VĚTEV {direct_id}: {count} EAN | stupeň {stage} | sazba přímého {tier_rates[stage - 1]:.2f} Kč/kWh")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as error:
        print(f"CHYBA: {error}", file=sys.stderr)
        raise SystemExit(1)
