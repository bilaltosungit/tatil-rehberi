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
- `scripts/build_data.py`: kaynak dosyaları doğrular ve birleştirir.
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

Fiyatlar tahmindir, canlı fiyat değildir.
