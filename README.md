# Tatil Rehberi

Ankara'dan uygun fiyata nereye, hangi ayda, kaça gidilir? Ulaşım, konaklama, vize ve güvenlik bilgisiyle tatil rehberi.

## Çalıştırma

Sunucu ya da derleme adımı yok. Depo klasöründe:

```
python3 -m http.server 8000
```

Sonra tarayıcıda `http://localhost:8000` adresini açın.

## Yapı

- `index.html`, `css/`, `js/app.js`: site. Maliyetler seçimlere (kişi, gece, ay, pansiyon, ulaşım) göre tarayıcıda hesaplanır.
- `data/kaynak/*.json`: destinasyon verisi, grup grup. Elle düzenlenen dosyalar bunlar.
- `data/destinations.json`: sitenin okuduğu birleşik dosya. Elle düzenlemeyin.
- `data/config.json`: varsayılanlar, yedek kur, yakıt fiyatı, yurt dışı çıkış harcı.
- `data/advisories.json`: Kanada, İngiltere ve ABD resmî seyahat uyarıları (otomatik çekilir).
- `scripts/build_data.py`: kaynak dosyaları doğrular ve birleştirir.
- `scripts/update_data.py`: anahtarsız API'lerden iklim, seyahat uyarısı, yakıt fiyatı ve yedek kur çeker.
- `.github/workflows/veri-guncelle.yml`: uyarı, yakıt ve kuru haftada bir otomatik günceller (ana dalda çalışır).
- `docs/veri-kaynaklari.md`: incelenen ücretsiz API'ler ve hangisinin neden kullanıldığı.

## Veri güncelleme

1. `data/kaynak/` altındaki ilgili dosyada fiyatı, ay notunu ya da güvenlik bilgisini düzeltin; `updatedOn` ve `safety.checkedOn` tarihlerini güncelleyin.
2. `python3 scripts/build_data.py` çalıştırın. Hata varsa listeler, yoksa `data/destinations.json` dosyasını yeniden yazar.

## Hesap nasıl yapılır

- Toplam = ulaşım + konaklama + vize + yurt dışı çıkış harcı (+ istenirse yeme içme).
- Fiyatlar üç kademede tutulur: düşük, orta, yüksek sezon. Ay seçilince o ayın kademesi kullanılır.
- Yurt dışı fiyatları euro olarak saklanır, güncel kurla TL'ye çevrilir.
- Oda hesabı çift kişilik oda fiyatından türetilir: üçüncü yetişkin yaklaşık %35, çocuk %12-25 ek. Bu bir tahmindir.
- Araba: mesafe x tüketim x yakıt fiyatı + otoyol, sigorta gibi ek masraflar.

## Otomatik ve elle tutulan veriler

| Veri | Kaynak | Nasıl güncellenir |
|---|---|---|
| Döviz kuru | Frankfurter | Tarayıcıda canlı; yedeği haftalık |
| 7 günlük hava | Open-Meteo | Tarayıcıda canlı |
| Aylık iklim, deniz suyu | Open-Meteo (10 yıllık ortalama) | `python3 scripts/update_data.py iklim --hepsi`, yılda bir |
| Seyahat uyarıları | Kanada, İngiltere, ABD | Haftalık otomatik |
| Yakıt fiyatı | OpenVan.camp | Haftalık otomatik |
| Otel Google Haritalar puanı | Google Places API | Haftalık otomatik, `GOOGLE_MAPS_API_KEY` gizli değişkeni tanımlıysa |
| Uçak, otel, vize, ay notları, güvenlik özeti | Elle araştırma | `data/kaynak/` dosyaları |

Ücretsiz ve güvenilir canlı uçak ya da otel fiyatı veren bir API yok; ayrıntı `docs/veri-kaynaklari.md` içinde.

Fiyatlar tahmindir, canlı fiyat değildir.
