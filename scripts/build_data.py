#!/usr/bin/env python3
"""data/kaynak/*.json dosyalarını doğrular ve data/destinations.json olarak birleştirir.

Kullanım: python3 scripts/build_data.py
Hata varsa listeler ve 1 ile çıkar; birleşik dosyayı yazmaz.
"""
import glob
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "data", "kaynak")
OUT = os.path.join(ROOT, "data", "destinations.json")

CATS = {"deniz", "sehir", "kultur", "doga", "kis"}
MODES = {"direkt", "aktarmali", "istanbul-cikisli", "araba", "otobus-tren"}
BOARDS = ["herSeyDahil", "tamPansiyon", "yarimPansiyon", "kahvalti", "sadeceOda"]
VISAS = {"vizesiz", "kimlikle", "schengen", "e-vize", "kapida-vize", "vize-gerekli"}
RATINGS = {"iyi", "orta", "kotu"}
SEASONS = {"low", "mid", "high"}
CURS = {"TRY", "EUR", "USD"}


def tiers_ok(t):
    return isinstance(t, dict) and any(isinstance(t.get(k), (int, float)) and t.get(k) > 0 for k in ("low", "mid", "high"))


def check(d):
    e = []
    for k in ("id", "name", "country", "summary"):
        if not isinstance(d.get(k), str) or not d[k].strip():
            e.append(f"{k} eksik")
    if not isinstance(d.get("domestic"), bool):
        e.append("domestic true/false olmalı")
    cats = d.get("categories") or []
    if not cats or not set(cats) <= CATS:
        e.append(f"categories geçersiz: {cats}")
    if not isinstance(d.get("lat"), (int, float)) or not isinstance(d.get("lon"), (int, float)):
        e.append("lat/lon eksik")

    tr = d.get("transport") or []
    if not tr:
        e.append("transport boş")
    for i, t in enumerate(tr):
        if t.get("mode") not in MODES:
            e.append(f"transport[{i}].mode geçersiz: {t.get('mode')}")
        elif t["mode"] == "araba":
            if not isinstance(t.get("distanceKmOneWay"), (int, float)) or t["distanceKmOneWay"] <= 0:
                e.append(f"transport[{i}] araba için distanceKmOneWay eksik")
        else:
            if not tiers_ok(t.get("pricePerAdult")):
                e.append(f"transport[{i}].pricePerAdult eksik")
            if t.get("currency") not in CURS:
                e.append(f"transport[{i}].currency geçersiz")

    lod = d.get("lodging") or {}
    if lod.get("currency") not in CURS:
        e.append("lodging.currency geçersiz")
    dpn = lod.get("doublePerNight") or {}
    if not any(tiers_ok(dpn.get(b)) for b in BOARDS):
        e.append("lodging.doublePerNight içinde fiyat yok")
    for b in dpn:
        if b not in BOARDS:
            e.append(f"lodging.doublePerNight bilinmeyen pansiyon: {b}")

    if not d.get("domestic"):
        v = d.get("visa") or {}
        if v.get("type") not in VISAS:
            e.append(f"visa.type geçersiz: {v.get('type')}")

    ms = d.get("months") or []
    if len(ms) != 12:
        e.append(f"months 12 eleman olmalı, {len(ms)} var")
    for i, m in enumerate(ms):
        if m.get("rating") not in RATINGS or m.get("season") not in SEASONS:
            e.append(f"months[{i}] rating/season geçersiz")

    cl = d.get("climate") or {}
    for k in ("avgHighC", "avgLowC", "rainyDays"):
        if not isinstance(cl.get(k), list) or len(cl[k]) != 12:
            e.append(f"climate.{k} 12 eleman olmalı")
    if cl.get("seaTempC") is not None and len(cl["seaTempC"]) != 12:
        e.append("climate.seaTempC 12 eleman ya da null olmalı")

    s = d.get("safety") or {}
    if s.get("level") not in {"guvenli", "dikkat"} or not s.get("summary"):
        e.append("safety eksik ya da level geçersiz")
    return e


def main():
    files = sorted(glob.glob(os.path.join(SRC, "*.json")))
    if not files:
        sys.exit(f"Kaynak dosya yok: {SRC}")
    dests, excluded, errors, seen = [], [], [], {}
    for f in files:
        name = os.path.basename(f)
        with open(f, encoding="utf-8") as fh:
            data = json.load(fh)
        for d in data.get("destinations", []):
            did = d.get("id", "?")
            for msg in check(d):
                errors.append(f"{name}: {did}: {msg}")
            if did in seen:
                errors.append(f"{name}: {did}: aynı id {seen[did]} içinde de var")
            seen[did] = name
            d["group"] = os.path.splitext(name)[0]
            dests.append(d)
        excluded.extend(data.get("excluded", []))
    if errors:
        print("\n".join(errors))
        sys.exit(1)
    dests.sort(key=lambda d: d["name"])
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump({"destinations": dests, "excluded": excluded}, fh, ensure_ascii=False, indent=1)
        fh.write("\n")
    print(f"{len(dests)} destinasyon, {len(excluded)} alınmayan yer -> {os.path.relpath(OUT, ROOT)}")


if __name__ == "__main__":
    main()
