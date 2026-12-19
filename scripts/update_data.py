#!/usr/bin/env python3
"""Anahtarsız ücretsiz API'lerden otomatik veri günceller.

  iklim     Open-Meteo Archive (10 yıllık günlük veri -> aylık ortalama) ve Marine (deniz suyu)
            -> data/kaynak/*.json içindeki climate alanları
  uyari     Kanada, İngiltere (FCDO) ve ABD resmî seyahat uyarıları -> data/advisories.json
  yakit     OpenVan.camp Türkiye benzin fiyatı -> data/config.json
  kur       Frankfurter yedek kur -> data/config.json

Kullanım: python3 scripts/update_data.py [iklim] [uyari] [yakit] [kur]   (boş bırakılırsa uyari, yakit, kur)
iklim adımı yalnızca API verisi olmayan yerleri doldurur; hepsini yenilemek için --hepsi ekleyin.
Bir kaynak yanıt vermezse o adım atlanır, eldeki veri korunur.
"""
import datetime
import glob
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "data", "kaynak")
CONFIG = os.path.join(ROOT, "data", "config.json")
ADVISORIES = os.path.join(ROOT, "data", "advisories.json")
TODAY = datetime.date.today().isoformat()
FORCE = "--hepsi" in sys.argv
UA = {"User-Agent": "tatil-rehberi-veri-guncelleme/1.0"}

# FCDO ve ABD kaynaklarında ülke adı Kanada listesindekinden farklı olanlar.
FCDO_SLUG = {"TR": "turkey", "CZ": "czech-republic", "MK": "north-macedonia", "BA": "bosnia-and-herzegovina", "LK": "sri-lanka"}
US_NAME = {"TR": "Turkey", "CZ": "Czech Republic", "MK": "North Macedonia", "BA": "Bosnia and Herzegovina", "LK": "Sri Lanka"}


def get(url, timeout=40, tries=4):
    """JSON getirir; istek sınırına (429) ya da geçici ağ hatasına takılırsa bekleyip yeniden dener."""
    for attempt in range(tries):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return json.loads(r.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503) or attempt == tries - 1:
                raise
        except urllib.error.URLError:
            if attempt == tries - 1:
                raise
        time.sleep(20 * (attempt + 1))


def load(path):
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)


def save(path, data, indent=1):
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, indent=indent)
        fh.write("\n")


def source_files():
    return sorted(glob.glob(os.path.join(SRC, "*.json")))


# ---------- iklim ----------

def monthly(dates, values, fn):
    buckets = [[] for _ in range(12)]
    for d, v in zip(dates, values):
        if v is not None:
            buckets[int(d[5:7]) - 1].append((d[:4], v))
    return [fn(b) if b else None for b in buckets]


def mean(b):
    return round(sum(v for _, v in b) / len(b))


def rainy_days(b):
    years = {y for y, _ in b}
    return round(sum(1 for _, v in b if v >= 1.0) / len(years))


def update_climate():
    end = datetime.date.today().year - 1
    start = end - 9
    for path in source_files():
        data = load(path)
        for d in data.get("destinations", []):
            lat, lon = d["lat"], d["lon"]
            if (d.get("climate") or {}).get("source") and not FORCE:
                continue  # zaten API verisiyle dolu; yenilemek için --hepsi
            try:
                j = get(
                    "https://archive-api.open-meteo.com/v1/archive"
                    f"?latitude={lat}&longitude={lon}&start_date={start}-01-01&end_date={end}-12-31"
                    "&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto"
                )["daily"]
                cl = d.setdefault("climate", {})
                cl["avgHighC"] = monthly(j["time"], j["temperature_2m_max"], mean)
                cl["avgLowC"] = monthly(j["time"], j["temperature_2m_min"], mean)
                cl["rainyDays"] = monthly(j["time"], j["precipitation_sum"], rainy_days)
                cl["source"] = f"Open-Meteo (ERA5), {start}-{end} ortalaması"
                if cl.get("seaTempC"):
                    try:
                        m = get(
                            "https://marine-api.open-meteo.com/v1/marine"
                            f"?latitude={lat}&longitude={lon}&daily=sea_surface_temperature_mean"
                            f"&start_date={end - 2}-01-01&end_date={end}-12-31&cell_selection=sea"
                        )["daily"]
                        sea = monthly(m["time"], m["sea_surface_temperature_mean"], mean)
                        if all(v is not None for v in sea):
                            cl["seaTempC"] = sea
                    except Exception as e:  # deniz verisi yoksa eldeki değer kalır
                        print(f"  deniz suyu alınamadı: {d['id']}: {e}")
                print(f"iklim: {d['id']}")
            except Exception as e:
                print(f"iklim ATLANDI: {d['id']}: {e}")
            time.sleep(3)
            save(path, data)


# ---------- seyahat uyarıları ----------

def update_advisories():
    codes = set()
    for path in source_files():
        for d in load(path).get("destinations", []):
            if d.get("countryCode"):
                codes.add(d["countryCode"])
    out = load(ADVISORIES) if os.path.exists(ADVISORIES) else {}
    countries = out.setdefault("countries", {})

    ca = {}
    try:
        ca = get("https://data.international.gc.ca/travel-voyage/index-alpha-eng.json")["data"]
    except Exception as e:
        print(f"Kanada ATLANDI: {e}")
    us = []
    try:
        us = get("https://cadataapi.state.gov/api/TravelAdvisories")
    except Exception as e:
        print(f"ABD ATLANDI: {e}")

    for cc in sorted(codes):
        entry = countries.setdefault(cc, {})
        c = ca.get(cc)
        name = None
        if c:
            name = c["eng"]["name"]
            entry["ca"] = {
                "state": c["advisory-state"],
                "regional": bool(c.get("has-regional-advisory")),
                "date": c["date-published"]["date"][:10],
                "url": "https://travel.gc.ca/destinations/" + c["eng"]["url-slug"],
            }
        us_name = US_NAME.get(cc, name)
        if us and us_name:
            for a in us:
                m = re.match(r"^(.*?)\s*-\s*Level (\d)", a.get("Title", ""))
                if m and m.group(1).strip().lower() == us_name.lower():
                    entry["us"] = {"level": int(m.group(2)), "date": (a.get("Published") or "")[:10], "url": a.get("Link")}
                    break
        slug = FCDO_SLUG.get(cc) or (name.lower().replace(" ", "-") if name else None)
        if slug:
            try:
                j = get("https://www.gov.uk/api/content/foreign-travel-advice/" + slug)
                entry["uk"] = {
                    "status": j["details"].get("alert_status", []),
                    "date": (j.get("public_updated_at") or "")[:10],
                    "url": "https://www.gov.uk/foreign-travel-advice/" + slug,
                }
            except Exception as e:
                print(f"FCDO ATLANDI: {cc} ({slug}): {e}")
            time.sleep(0.2)
        print(f"uyari: {cc}: {json.dumps({k: v for k, v in entry.items()}, ensure_ascii=False)[:150]}")
    out["fetchedOn"] = TODAY
    save(ADVISORIES, out)


# ---------- yakıt ve kur ----------

def update_fuel():
    cfg = load(CONFIG)
    try:
        tr = get("https://openvan.camp/api/fuel/prices?source=tatil-rehberi")["data"]["TR"]
        prices = tr["prices"]
        price = prices.get("gasoline") or prices.get("gasoline_regular") or prices.get("premium")
        if tr.get("currency") != "TRY" and tr.get("local_currency") != "TRY":
            raise ValueError("fiyat TL değil")
        if not (20 < float(price) < 500):
            raise ValueError(f"beklenmeyen fiyat: {price}")
        cfg["car"]["fuelPricePerLiterTRY"] = round(float(price), 2)
        cfg["car"]["fuelPriceDate"] = TODAY
        cfg["car"]["fuelPriceSource"] = "OpenVan.camp"
        save(CONFIG, cfg, indent=2)
        print(f"yakit: {price} TL/lt")
    except Exception as e:
        print(f"yakit ATLANDI: {e}")


def update_fx():
    cfg = load(CONFIG)
    try:
        j = get("https://api.frankfurter.dev/v1/latest?base=EUR&symbols=TRY,USD")
        eur = j["rates"]["TRY"]
        cfg["fallbackRates"] = {"date": j["date"], "EUR": round(eur, 2), "USD": round(eur / j["rates"]["USD"], 2)}
        save(CONFIG, cfg, indent=2)
        print(f"kur: {cfg['fallbackRates']}")
    except Exception as e:
        print(f"kur ATLANDI: {e}")


def main():
    steps = [a for a in sys.argv[1:] if not a.startswith("--")] or ["uyari", "yakit", "kur"]
    table = {"iklim": update_climate, "uyari": update_advisories, "yakit": update_fuel, "kur": update_fx}
    for s in steps:
        if s not in table:
            sys.exit(f"Bilinmeyen adım: {s}. Geçerli: {', '.join(table)}")
        table[s]()


if __name__ == "__main__":
    main()
