#!/usr/bin/env python3
"""Örnek otellerin Google Haritalar puanını Google Places API (New) ile çeker.

Gereken: GOOGLE_MAPS_API_KEY ortam değişkeni (Google Cloud'da "Places API (New)" açık bir anahtar).
Kullanım: GOOGLE_MAPS_API_KEY=... python3 scripts/update_ratings.py [--hepsi]

Varsayılan olarak yalnızca puanı olmayan ya da 60 günden eski olan otelleri sorgular.
Sonuçlar data/kaynak/*.json içindeki otellere yazılır: googleRating, googleReviews, googleMapsUrl, ratingCheckedOn.
Ardından python3 scripts/build_data.py çalıştırın.
"""
import datetime
import glob
import json
import os
import sys
import time
import urllib.error
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "data", "kaynak")
TODAY = datetime.date.today()
MAX_AGE_DAYS = 60
URL = "https://places.googleapis.com/v1/places:searchText"
FIELDS = "places.displayName,places.rating,places.userRatingCount,places.googleMapsUri"


def search(key, query):
    body = json.dumps({"textQuery": query, "languageCode": "tr", "pageSize": 1}).encode("utf-8")
    req = urllib.request.Request(
        URL,
        data=body,
        headers={"Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": FIELDS},
    )
    with urllib.request.urlopen(req, timeout=30) as r:
        places = json.loads(r.read().decode("utf-8")).get("places", [])
    return places[0] if places else None


def stale(hotel):
    checked = hotel.get("ratingCheckedOn")
    if not checked or not hotel.get("googleRating"):
        return True
    try:
        return (TODAY - datetime.date.fromisoformat(checked)).days > MAX_AGE_DAYS
    except ValueError:
        return True


def main():
    key = os.environ.get("GOOGLE_MAPS_API_KEY")
    if not key:
        print("GOOGLE_MAPS_API_KEY tanımlı değil, otel puanları atlandı.")
        return
    force = "--hepsi" in sys.argv
    done = missed = 0
    for path in sorted(glob.glob(os.path.join(SRC, "*.json"))):
        with open(path, encoding="utf-8") as fh:
            data = json.load(fh)
        for d in data.get("destinations", []):
            for h in (d.get("lodging") or {}).get("sampleHotels", []):
                if not force and not stale(h):
                    continue
                query = f"{h['name']}, {d['name']}, {d['country']}"
                try:
                    p = search(key, query)
                except urllib.error.HTTPError as e:
                    detail = e.read().decode("utf-8", "replace")[:300]
                    sys.exit(f"Places API hatası {e.code}: {detail}")
                if p and p.get("rating"):
                    h["googleRating"] = p["rating"]
                    h["googleReviews"] = p.get("userRatingCount")
                    h["googleMapsUrl"] = p.get("googleMapsUri")
                    h["googlePlaceName"] = (p.get("displayName") or {}).get("text")
                    h["ratingCheckedOn"] = TODAY.isoformat()
                    done += 1
                    print(f"{h['name']} -> {h['googlePlaceName']}: {h['googleRating']} ({h['googleReviews']})")
                else:
                    missed += 1
                    print(f"BULUNAMADI: {query}")
                time.sleep(0.2)
        with open(path, "w", encoding="utf-8") as fh:
            json.dump(data, fh, ensure_ascii=False, indent=1)
            fh.write("\n")
    print(f"{done} otel güncellendi, {missed} otel bulunamadı.")


if __name__ == "__main__":
    main()
