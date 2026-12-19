# Ankara'dan Ucuz Tatil Rehberi: Ücretsiz API Araştırması

**Tarih:** 2026-12-19. **Yöntem:** Web araması, resmî doküman okuma ve bu oturumdan `curl` ile canlı test.

**İşaretler**
- ✅ TEST: Bu oturumda gerçek çağrı yapıldı, yanıt alındı.
- ⚠️ DOĞRULANAMADI: Yalnızca ikincil kaynak ya da eski bilgi var; kullanmadan önce kontrol edilmeli.
- "CORS: evet": Yanıtta `access-control-allow-origin: *` başlığı görüldü, tarayıcıdan doğrudan çağrılabilir.
- "CORS: yok": Başlık gelmedi; GitHub Actions gibi sunucu tarafı gerekir.

---

## 0. Kısa özet

- **Ücretsiz, güvenilir, canlı uçuş ya da otel fiyatı veren resmî bir API yok.** Amadeus Self-Service 17 Temmuz 2026'da kapandı. Kiwi Tequila 2024'ten beri davetle çalışıyor. Skyscanner yalnızca büyük partnerlere açık. Hotellook 20 Ekim 2025'te kapandı.
- Gerçekçi model: fiyatlar GitHub Actions ile periyodik çekilir, sitede "şu tarihte görülen en düşük / tipik fiyat" olarak tarihiyle gösterilir, canlı fiyat için Google Flights / havayolu / Booking arama bağlantısı verilir.
- Fiyat dışındaki her şey (iklim, deniz suyu, kur, güvenlik, vize, tatil günleri, yakıt, mesafe) ücretsiz ve çoğu anahtarsız çözülüyor.
- Kullanıcının açması gereken hesaplar: **Travelpayouts** (zorunlu) ve **SerpApi** (önerilir). Gerisi anahtarsız.

---

## 1. Uçuş fiyatı

| Aday | Durum (2026 sonu) | Ücretsiz kota | Anahtar | CORS | Karar |
|---|---|---|---|---|---|
| Travelpayouts / Aviasales Data API | Çalışıyor (anahtarsız çağrı 401 döndü ✅) | Ücretsiz; dakika başına limitli | Evet | Sunucu tarafı | **KULLAN (ana kaynak)** |
| SerpApi Google Flights | Çalışıyor (anahtarsız 401 ✅) | 250 arama/ay | Evet | Sunucu tarafı | **KULLAN (tamamlayıcı)** |
| SearchApi.io Google Flights | Çalışıyor | ⚠️ ~100 tek seferlik arama | Evet | Sunucu tarafı | Yedek |
| Amadeus for Developers (Self-Service) | **Kapandı, 17.07.2026** | Yok | - | - | Kullanma |
| Kiwi Tequila | Yeni kayıt yalnızca davetle (Mayıs 2024'ten beri) | Yok | - | - | Kullanma |
| Skyscanner API | Yalnızca onaylı partner | Yok | - | - | Kullanma |
| Sky-Scrapper vb. (RapidAPI) | Çalışıyor, resmî değil | ⚠️ kota doğrulanamadı | RapidAPI | Sunucu tarafı | Kullanma |
| Duffel | Çalışıyor | Test modu ücretsiz ama sahte veri | Evet | Sunucu tarafı | Kullanma |
| FlightAPI.io | Çalışıyor | ⚠️ 20–100 deneme çağrısı | Evet | - | Kullanma |
| Aviationstack | Çalışıyor | ⚠️ 100 istek/ay, fiyat vermez | Evet | - | Kullanma |
| AeroDataBox (RapidAPI) | Çalışıyor | ⚠️ ~600 birim/ay, fiyat vermez | RapidAPI | - | Yedek (rota listesi) |
| OpenSky | Buradan test edilemedi (bağlantı sıfırlandı) | Fiyat vermez | - | - | Kullanma |
| Havayolu resmî olmayan uçları | Kırılgan, bot korumalı | - | - | - | Kullanma |

### 1.1 Travelpayouts / Aviasales Data API (ana kaynak)

- **URL:** https://www.travelpayouts.com/developers/api: doküman: https://support.travelpayouts.com/hc/en-us/articles/203956163
- **Ne veriyor:** Aviasales kullanıcılarının son 48 saatte yaptığı aramalardan önbelleğe alınmış en ucuz fiyatlar. Canlı arama değil.
- **Uçlar** (taban `https://api.travelpayouts.com`):
  - `/aviasales/v3/prices_for_dates`: belirli tarih ya da ay için en ucuz biletler; `direct=true` ile aktarmasız.
  - `/aviasales/v3/grouped_prices`: güne ya da aya göre gruplanmış en ucuzlar (fiyat takvimi).
  - `/aviasales/v3/get_latest_prices`: son bulunan fiyatlar.
  - `/v1/prices/calendar`, `/v1/prices/monthly`, `/v2/prices/month-matrix`: eski takvim uçları.
  - `/v1/city-directions`: bir şehirden popüler varışlar.
- **Örnek:**
  ```
  curl -s 'https://api.travelpayouts.com/aviasales/v3/prices_for_dates?origin=ESB&destination=TBS&departure_at=2027-02&one_way=true&direct=false&currency=try&sorting=price&limit=30' -H 'X-Access-Token: $TP_TOKEN'
  ```
- **Kota:** Ücretsiz. Limit tablosunda `prices_for_dates` için 600 görünüyor (birim büyük olasılıkla dakika başına). Haftalık 50–100 rota için fazlasıyla yeter.
- **Kullanım şartı:** Travelpayouts hesabı ve Aviasales programına bağlanmak gerekiyor. Veri "partner sözleşmesine uyulduğu sürece" kullanılabilir; doküman veriyi statik sayfa üretmek için öneriyor, yani bizim kullanım biçimimiz. Fiyatın yanına affiliate bağlantısı koymak beklenen kullanım. Affiliate bağlantısının zorunlu olup olmadığını resmî metinden doğrulayamadım (destek sayfaları buradan 403 döndü) ⚠️.
- **Tazelik:** 48 saat ile 7 gün arası önbellek. Kimse aramadıysa o rota için veri boş döner.
- **Bilinmeyenler (token alınınca ilk iş test edilmeli):**
  1. **ESB çıkışlı kapsam.** Önbellek Aviasales kullanıcı aramalarından doluyor ve kitle ağırlıkla Rusya/BDT. IST çıkışı muhtemelen dolu; ESB çıkışı seyrek olabilir.
  2. **`currency=try`.** Dokümanda para birimi listesi yok, varsayılan RUB. Çalışmazsa USD/EUR alınıp kendi kurumuzla çevrilir.
  3. **`market` parametresi.** Önbellek pazara göre ayrı tutuluyor; `tr` pazarı var mı doğrulanamadı.
- **Gerçek zamanlı Search API:** Aylık 50.000 aktif kullanıcı şartı var; bize kapalı.

### 1.2 SerpApi Google Flights (tamamlayıcı)

- **URL:** https://serpapi.com/google-flights-api
- **Ne veriyor:** Google Flights sonuçları: gerçek güncel fiyat, havayolu, aktarma sayısı, "tipik fiyat aralığı" (price insights). ESB ve TRY destekli.
- **Kota:** 250 arama/ay, saatte 50. Önbellekten dönen aramalar kotadan düşmüyor.
- **Örnek:**
  ```
  https://serpapi.com/search.json?engine=google_flights&departure_id=ESB&arrival_id=TBS&outbound_date=2027-02-10&return_date=2027-02-14&currency=TRY&hl=tr&gl=tr&api_key=$SERPAPI_KEY
  ```
- **Gerçekçi kullanım:** 250 arama = haftada yaklaşık 60. Örnek bütçe: 25 varış × ayda 2 örnek tarih × haftalık yenileme ≈ 200/ay. Otel aramaları da aynı kotadan yer. "Her tarih, her kişi sayısı için canlı fiyat" bu kotayla mümkün değil; yalnızca referans fiyat üretir.
- **Risk:** Google'ı kazıyan üçüncü taraf bir servis; ücretsiz plan her an daralabilir.
- **Karar:** Travelpayouts'un boş döndüğü ESB rotalarını doldurmak ve çapraz doğrulama için.

### 1.3 Kapalı ya da uygun olmayanlar

- **Amadeus Self-Service:** Şubat 2026'da duyuruldu, yeni kayıt durduruldu, 17 Temmuz 2026'da tüm anahtarlar devre dışı kaldı. Yalnızca Enterprise sözleşmesi kaldı. Uçuş ve otel uçlarının ikisi de gitti. (Kaynak: PhocusWire; resmî Amadeus duyurusunu doğrudan açmadım.)
- **Kiwi Tequila:** Kiwi'nin Mayıs 2024 açıklaması yeni ortaklıkların yalnızca davetle olacağını söylüyor. 2026'da değiştiğine dair kaynak bulamadım.
- **Skyscanner:** Yalnızca onaylı partner; ikincil kaynaklar ~100.000 aylık kullanıcı eşiği ve fiyat önbellekleme yasağından söz ediyor.
- **Duffel:** Test modu ücretsiz ama gerçek fiyat vermiyor. Canlı mod işletme doğrulaması istiyor ve 1500:1 arama/rezervasyon oranı aşılınca arama başına 0,005 $ kesiyor. Rezervasyon yapmayan bir rehber site için uygun değil.
- **Havayolu resmî olmayan uçları (Pegasus, AJet, THY, SunExpress, Ryanair, Wizz):**
  - Test sonuçları: Pegasus `web.flypgs.com` GET'e 500 döndü; SunExpress Cloudflare bot kontrolü (403); Wizz sürümlü ucu 404; Ryanair `farfnd/v4/oneWayFares` 200 döndü ✅ ama Ryanair Ankara'ya uçmuyor.
  - Hepsi kullanım şartlarına aykırı kazıma sayılır, bot korumalı ve sık kırılır. Actions IP'leri kolayca engellenir.
  - THY'nin resmî portalı var (https://developer.turkishairlines.com, hesap + plan gerekli); fiyat ucunun ücretsiz olup olmadığı doğrulanamadı ⚠️.

### 1.4 Direkt uçuş olan rotalar için ücretsiz kaynak

**Güncel ve ücretsiz bir "ESB'den direkt uçulan yerler" API'si yok.**

- **Travelpayouts `data/routes.json`** (anahtarsız, ✅ TEST): 64.964 rota, ESB çıkışlı 54 kayıt. Ancak **bayat**: içinde 2015'te kapanan Germanwings (4U) ve 2020'de kapanan Berlin Tegel (TXL) var, AJet ESB rotaları yok. Kullanılmamalı.
- **OpenFlights `routes.dat`** (✅ indirildi): 2014'te donmuş. Kullanılmamalı.
- **Öneri:** Direkt rota listesi elle tutulur (`routes.json`; kaynak: Esenboğa ve havayolu tarifeleri, yılda 2 kez yaz/kış tarifesinde güncellenir). Otomatik doğrulama için Travelpayouts `direct=true` sorgusu ya da SerpApi `stops=1` kullanılır: sonuç dönüyorsa direkt uçuş vardır.

---

## 2. Otel fiyatı

| Aday | Durum | Ücretsiz kota | Anahtar | CORS | Karar |
|---|---|---|---|---|---|
| Xotelo | Çalışıyor ✅ TEST | Belirtilmemiş, anahtarsız | Hayır | Yok | **KULLAN (ana, riskli)** |
| SerpApi Google Hotels | Çalışıyor | 250/ay (uçuşla ortak) | Evet | Sunucu tarafı | **Yedek / doğrulama** |
| Travelpayouts Hotellook | **Kapandı, 20.10.2025** (404 ✅ TEST) | - | - | - | Kullanma |
| Amadeus Hotel | Kapandı (17.07.2026) | - | - | - | Kullanma |
| Booking.com Demand API | Yalnızca sözleşmeli Managed Affiliate Partner | - | - | - | Kullanma |
| Expedia Rapid | Partner onayı gerekli ⚠️ | - | - | - | Kullanma |
| LiteAPI (Nuitee) | Çalışıyor | Sandbox anahtarı ücretsiz; canlı için kart | Evet | Sunucu tarafı | Yedek |
| Makcorps | Çalışıyor | ⚠️ 30 günlük deneme, ~30 çağrı | Evet | - | Kullanma |
| Hotelbeds test ortamı | Çalışıyor | ⚠️ ~50 istek/gün, değerlendirme amaçlı | Evet | - | Kullanma |
| RateHawk | B2B sözleşme | - | - | - | Kullanma |

### 2.1 Xotelo

- **URL:** https://xotelo.com: API: `https://data.xotelo.com/api/`
- **Ne veriyor:** TripAdvisor tabanlı. `/list` bir şehirdeki otelleri (ad, puan, koordinat, görsel), `/rates` bir otelin belirli tarihler için Booking, Agoda vb. fiyatlarını veriyor. `/search` yalnızca RapidAPI'de.
- **Test ✅:**
  ```
  curl -s 'https://data.xotelo.com/api/list?location_key=g294195&limit=3'
  # Tiflis: 3.820 tesis döndü
  curl -s 'https://data.xotelo.com/api/rates?hotel_key=g297977-d305178&chk_in=2027-02-10&chk_out=2027-02-12'
  # Booking.com 218 $, Agoda 218 $, Amari 217 $
  ```
- **Kısıtlar:**
  - Para birimi yalnızca USD, GBP, EUR, CAD, CHF, AUD, JPY, CNY, INR, THB, BRL, HKD, RUB, BZD. **TRY yok** (`currency=TRY` 400 döndü ✅); kendi kurumuzla çevirmek gerekir.
  - CORS başlığı yok; Actions şart.
  - Kullanım şartı ve limit yayımlanmamış. Tek kişinin yürüttüğü, resmî olmayan bir servis; habersiz kapanabilir.
  - `location_key` TripAdvisor "g" kodudur, her şehir için bir kez elle bulunur.
- **Kullanım:** Actions haftada bir, şehir başına 8–10 otel (3 yıldız, iyi puanlı) için 2–3 örnek tarihte fiyat çeker; medyan "gecelik tipik fiyat" olarak yazılır. İstekler arasına bekleme konur. Servis kapanırsa elle girilen fiyatlara düşülür.

### 2.2 Diğerleri

- **SerpApi Google Hotels:** `engine=google_hotels&q=Tbilisi+hotels&check_in_date=...&check_out_date=...&adults=2&currency=TRY`. Tek aramada şehir geneli fiyat listesi veriyor ve TRY destekli. Kota dar olduğu için ayda şehir başına 1–2 arama.
- **Hotellook:** Travelpayouts SSS'si markanın 20 Ekim 2025'te tamamen kapandığını ve API'nin hata döndürdüğünü söylüyor. `engine.hotellook.com` uçları 404 döndü ✅. Travelpayouts yerine resmî bir otel veri API'si koymadı.
- **Booking Demand API:** Resmî ön koşul sayfası sözleşme imzalamış Managed Affiliate Partner olmayı şart koşuyor.
- **LiteAPI:** Sandbox ücretsiz ve kartsız; sandbox fiyatlarının gerçek olup olmadığı doğrulanamadı ⚠️. Canlı anahtar kart ister, 5000:1 arama/rezervasyon oranı var.
- **Hotelbeds:** Test ortamı net B2B fiyatı verir; halka açık gösterim sözleşmeye aykırı olur ⚠️ (bilgi eski, doğrulanmadı).

---

## 3. İklim ve hava

| Aday | Ne veriyor | Kota | Anahtar | CORS | Karar |
|---|---|---|---|---|---|
| Open-Meteo Archive (ERA5) | 1940'tan bugüne günlük sıcaklık, yağış | 10.000/gün, 300.000/ay | Hayır | Evet ✅ | **KULLAN** |
| Open-Meteo Marine | Deniz suyu sıcaklığı (güncel + geçmiş) | Aynı | Hayır | Evet ✅ | **KULLAN** |
| Open-Meteo Forecast | 16 günlük tahmin | Aynı | Hayır | Evet ✅ | Kullan (isteğe bağlı, canlı) |
| Open-Meteo Climate (CMIP6) | İklim modeli projeksiyonu | Aynı | Hayır | Evet ✅ | Kullanma (gereksiz) |
| NASA POWER | Aylık klimatoloji (MERRA-2) | Limitsize yakın | Hayır | Evet ✅ | **Yedek** |
| Meteostat | İstasyon ölçümü, aylık normaller | Bulk anahtarsız; JSON API 500/ay | Bulk: hayır | Evet ✅ | Yedek |
| Visual Crossing | Geçmiş + tahmin | ⚠️ ~1000 kayıt/gün | Evet | - | Kullanma |
| WeatherAPI.com | Tahmin | ⚠️ ücretsiz plan var | Evet | - | Kullanma |

### 3.1 Open-Meteo (en iyi seçenek)

- **Aylık ortalama sıcaklık ve yağışlı gün:** Arşiv ucundan 10 yıllık günlük veri tek istekte çekilir, ay bazında ortalama alınır; yağışlı gün `precipitation_sum >= 1 mm` olan günlerin sayımıdır.
  ```
  curl -s 'https://archive-api.open-meteo.com/v1/archive?latitude=41.69&longitude=44.80&start_date=2016-01-01&end_date=2025-12-31&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto'
  ```
  ✅ TEST: 10 yıl, 100 KB, 0,8 saniye. Ankara (39.93, 32.86) için de çalıştı.
- **Deniz suyu sıcaklığı:**
  ```
  curl -s 'https://marine-api.open-meteo.com/v1/marine?latitude=36.80&longitude=30.75&daily=sea_surface_temperature_mean&start_date=2023-01-01&end_date=2025-12-31'
  ```
  ✅ TEST: Antalya açığı için 1.096 günün 14'ü boş, kalanı dolu (Temmuz 2025 ≈ 27 °C). Koordinat kıyıdan biraz açıkta seçilmeli; karaya düşerse boş döner. 2023 öncesi geçmişin derinliği test edilmedi.
- **Kullanım şartı:** Ücretsiz API **yalnızca ticari olmayan kullanım** için. Şartlar reklam ya da abonelik içeren siteleri ticari sayıyor; affiliate bağlantısından söz etmiyor. Veri CC BY 4.0, atıf zorunlu. Siteye reklam ya da affiliate girerse NASA POWER'a geçilir.
- **Not:** Bir çağrı 429 "Daily API request limit exceeded" döndü, birkaç dakika sonra aynı çağrı 200 verdi. Limit IP başına ve bu oturum paylaşımlı bir IP'den çıkıyor; GitHub Actions'ta da görülebilir. Betikte yeniden deneme olmalı.

### 3.2 Yedekler

- **NASA POWER** ✅ TEST: Ankara için aylık T2M ve yağış döndü (Ocak −2,1 °C, Temmuz 22,2 °C). ABD kamu verisi, ticari kısıt yok. Çözünürlük kaba (~50 km), kıyı ve dağ şehirlerinde sapar; yağışlı gün sayısı vermez.
  ```
  https://power.larc.nasa.gov/api/temporal/climatology/point?parameters=T2M,T2M_MAX,T2M_MIN,PRECTOTCORR&community=AG&longitude=32.86&latitude=39.93&format=JSON
  ```
- **Meteostat** ✅ TEST: `https://bulk.meteostat.net/v2/normals/17130.csv.gz` (Ankara istasyonu) 200 döndü. JSON API RapidAPI üzerinden, ücretsiz 500 istek/ay. İstasyon bulmak ek iş.

---

## 4. Döviz kuru

| Aday | TRY | Anahtar | CORS | Durum | Karar |
|---|---|---|---|---|---|
| Frankfurter v2 (`api.frankfurter.dev/v2`) | Evet + GEL, RSD, EGP, BAM, ALL, MKD, AZN ✅ | Hayır | Evet ✅ | Çalışıyor | **KULLAN (ana)** |
| fawazahmed0 currency-api | Evet, 200+ para birimi ✅ | Hayır | Evet ✅ | Çalışıyor | **KULLAN (yedek)** |
| open.er-api.com | Evet ✅ | Hayır | Evet ✅ | Çalışıyor, atıf zorunlu | Yedek |
| TCMB today.xml | TRY bazlı resmî kur ✅ | Hayır | **Yok** ✅ | Çalışıyor | Kullan (Actions, resmî USD/EUR) |
| TCMB EVDS 3 | Evet | Evet (ücretsiz) | ⚠️ bilinmiyor | Ocak 2026'da evds3'e taşındı | Kullanma (gereksiz) |
| Frankfurter v1 | Evet ama yalnızca ~30 para birimi | Hayır | Evet ✅ | Çalışıyor | Kullanma |
| exchangerate.host | - | **Artık anahtar istiyor** | - | apilayer girişine yönlendiriyor ✅ | Kullanma |

- **Frankfurter v1 tuzağı:** Yalnızca ECB'nin ~30 para birimini veriyor. GEL, RSD, EGP istendiğinde sessizce yalnızca EUR ve USD döndü ✅. Ankara'dan ucuz rotaların çoğu (Gürcistan, Sırbistan, Mısır, Bosna, Arnavutluk, Kuzey Makedonya, Azerbaycan) bu listede yok. **v2 hepsini veriyor** ✅:
  ```
  curl -s 'https://api.frankfurter.dev/v2/rates?base=TRY&quotes=GEL,RSD,EGP,EUR,BAM,ALL,MKD,AZN'
  # GEL 0.050334, RSD 2.141, EGP 1.0541, EUR 0.018179 ...
  ```
- Eski `api.frankfurter.app` adresi 301 ile yönlendiriyor; yeni alan adı `api.frankfurter.dev`.
- **fawazahmed0:** `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/try.json`, yedek adres `https://latest.currency-api.pages.dev/v1/currencies/try.json`. İkisi de ✅. Günlük güncelleniyor, limit yok.
- **TCMB today.xml** ✅: 18.12.2026 bülteni, USD alış 51,2318. Resmî kur ama yalnızca ~20 para birimi ve CORS yok.
- **Bugünkü kur (test çıktısı):** 1 EUR ≈ 55,0 TL, 1 USD ≈ 51,2 TL.

---

## 5. Güvenlik ve seyahat uyarısı

| Aday | Biçim | Anahtar | CORS | Durum | Karar |
|---|---|---|---|---|---|
| UK FCDO (gov.uk Content API) | JSON | Hayır | Evet ✅ | Çalışıyor | **KULLAN** |
| ABD State Dept | JSON + RSS | Hayır | Yok ✅ | Çalışıyor | **KULLAN** |
| Kanada (travel.gc.ca) | JSON | Hayır | Yok ✅ | Çalışıyor | **KULLAN** |
| Avustralya Smartraveller | Bilinen API yok | - | - | Buradan test edilemedi (HTTP/2 hatası) | Kullanma |
| travel-advisory.info | JSON | Hayır | - | TLS bağlantısı kurulamadı; büyük olasılıkla ölü | Kullanma |
| T.C. Dışişleri | Yalnızca HTML | - | - | Buradan 403; makine okunur kaynak bulunamadı | Elle bağlantı |
| traveladvisory.io | JSON | Evet | - | Ücretli (19 $/ay'dan) | Kullanma |
| GDELT / ACLED | Olay verisi | ACLED: kayıt | - | Çalışıyor | Kullanma (aşırı karmaşık) |

- **FCDO** ✅:
  ```
  curl -s 'https://www.gov.uk/api/content/foreign-travel-advice/georgia'
  ```
  `details.alert_status` alanı makine okunur: boş liste, `avoid_all_but_essential_travel_to_parts`, `avoid_all_travel_to_parts`, `avoid_all_but_essential_travel_to_whole_country`, `avoid_all_travel_to_whole_country`. Gürcistan için `["avoid_all_travel_to_parts"]` döndü (Abhazya / Güney Osetya nedeniyle), son güncelleme 2026-12-12. Lisans Open Government Licence v3, atıf gerekir. Ülke listesi: `https://www.gov.uk/api/content/foreign-travel-advice`.
- **ABD State Dept** ✅:
  ```
  curl -s 'https://cadataapi.state.gov/api/TravelAdvisories'
  ```
  218 kayıt. Seviye (1–4) `Title` alanında: "Georgia - Level 1: Exercise Normal Precautions", "Turkey - Level 2". **Ülke kodları ISO değil, FIPS** (Gürcistan `GG`, Türkiye `TU`, Sırbistan `RI`); eşleme tablosu gerekir. RSS de çalışıyor: `https://travel.state.gov/_res/rss/TAsTWs.xml`.
- **Kanada** ✅:
  ```
  curl -s 'https://data.international.gc.ca/travel-voyage/index-alpha-eng.json'
  ```
  ISO-2 anahtarlı, `advisory-state` 0–3 (0 normal, 1 yüksek dikkat, 2 zorunlu olmayan seyahatten kaçın, 3 tüm seyahatten kaçın) ve `has-regional-advisory`. Üç kaynağın en temizi.
- **Kullanım:** Actions haftada bir üçünü çeker; "3 kaynaktan en kötümser seviye" + bölgesel uyarı bayrağı olarak tek bir gösterge üretilir. Bunlar İngiliz, Amerikan ve Kanadalı vatandaşlara yönelik değerlendirmeler; sayfada belirtilmeli ve T.C. Dışişleri sayfasına bağlantı verilmeli.

---

## 6. Vize (Türk pasaportu)

| Aday | Durum | Kota | Karar |
|---|---|---|---|
| `imorte/passport-index-data` (GitHub) | Güncel: 17 Şubat 2026 ✅ | Statik dosya, limitsiz | **KULLAN** |
| `ilyankou/passport-index-dataset` | **Arşivlendi**, son güncelleme 12 Ocak 2025 | - | Kullanma |
| Travel Buddy API (RapidAPI) | Çalışıyor | 120 istek/ay | Yedek (doğrulama) |

- **URL** ✅:
  ```
  https://raw.githubusercontent.com/imorte/passport-index-data/main/passport-index-tidy-iso2.csv
  ```
  MIT lisanslı; veri passportindex.org'dan kazınmış. `passport-index.json` de var.
- **TR satırlarının dağılımı (test):** 58 vize gerekli, 34 kapıda vize, 29 e-vize, 6 ETA; kalanı vizesiz: 41 ülke 90 gün, 16 ülke 30 gün, 4 ülke 180 gün ve diğerleri.
- **Eksikleri:** Yalnızca umuma mahsus (bordo) pasaport. Kimlikle giriş (Gürcistan, Azerbaycan, KKTC, Moldova, Ukrayna gibi), yeşil pasaport ve Schengen ayrıntısı yok. Bunlar için elle tutulan bir `visa-overrides.json` gerekir.
- Veri resmî değil ve Şubat 2026'dan beri güncellenmemiş. Sayfada "son kontrol tarihi" ve T.C. Dışişleri vize sayfası bağlantısı olmalı.

---

## 7. Yaşam maliyeti ve günlük harcama

**Ücretsiz, güvenilir bir API yok. Bu kategori elle tutulacak.**

| Aday | Durum | Karar |
|---|---|---|
| Numbeo API | Ücretli (ikincil kaynağa göre ayda 260 $'dan); siteden kazıma şartlara aykırı | Kullanma (elle bakmak için kaynak) |
| Budget Your Trip | Açık ücretsiz API bulunamadı ⚠️ | Elle bakmak için kaynak |
| Wikivoyage (MediaWiki API) | Çalışıyor ✅, CORS evet, CC BY-SA | **KULLAN (metin için)** |
| Dünya Bankası fiyat seviyesi (`PA.NUS.PPPC.RF`) | Test sırasında 502 döndü | Yedek (kaba ülke karşılaştırması) |
| WhereNext vb. | Küçük üçüncü taraf siteler | Kullanma |

- **Öneri:** `costs.json` elle tutulur: şehir başına ucuz yemek, restoran, şehir içi ulaşım, müze ve "günlük bütçe: düşük / orta" değerleri, yerel para biriminde ve "kontrol tarihi" ile. TL karşılığı sitede canlı kurla hesaplanır; böylece kur değişse de veri bayatlamaz.
- **Wikivoyage** ✅:
  ```
  https://en.wikivoyage.org/w/api.php?action=query&prop=extracts&titles=Tbilisi&explaintext=1&format=json&origin=*
  ```
  "Buy / Eat / Sleep" bölümlerinde fiyat ipuçları var ama yapısal değil.

---

## 8. Diğer faydalı kaynaklar

| Konu | Kaynak | Test | Anahtar | CORS | Karar |
|---|---|---|---|---|---|
| Resmî tatiller (TR) | Nager.Date `date.nager.at/api/v3/PublicHolidays/2027/TR` | ✅ | Hayır | Evet | **KULLAN** |
| Uzun hafta sonları | Nager.Date `/api/v3/LongWeekend/2027/TR` | ✅ | Hayır | Evet | **KULLAN** |
| Yakıt fiyatı (TR) | OpenVan.camp `openvan.camp/api/fuel/prices` | ✅ | Hayır | Evet | **KULLAN** |
| Ülke bilgisi | `mledoze/countries` (GitHub, statik JSON) | ✅ | Hayır | Evet | **KULLAN** |
| Ülke bilgisi | REST Countries | ✅ v1–v4 kapalı | **v5 anahtar istiyor** | - | Kullanma |
| Fotoğraf | Wikimedia Commons / Wikipedia REST | ⚠️ 429 | Hayır | Evet | **KULLAN (derleme anında)** |
| Fotoğraf | Unsplash | - | Evet | Evet | Yedek |
| Fotoğraf | Pexels | - | Evet | Evet | Yedek |
| Harita | Leaflet + OpenStreetMap karoları | - | Hayır | Evet | **KULLAN** |
| Coğrafi kodlama | Nominatim / Photon | ✅ | Hayır | Evet | Kullan (yalnızca derleme anında) |
| Rota mesafesi | OSRM demo `router.project-osrm.org` | ✅ | Hayır | Evet | **KULLAN (bir kez hesapla)** |
| Rota mesafesi | openrouteservice | ✅ eski URL 410, yenisi anahtarsız 401 | Evet | Evet | Yedek |

- **Nager.Date:** 2027 Türkiye tatilleri döndü. Dinî bayramlar "Tentative Date" olarak işaretli (Ramazan Bayramı 10 Mart 2027). Arife yarım günleri ve idari izin köprüleri yok. `LongWeekend` ucu "kaç gün izin alırsam kaç gün tatil" hesabı için hazır veri veriyor.
- **Yakıt (OpenVan.camp):** Türkiye için benzin 74,84 TL, motorin 85,84 TL, LPG 46,57 TL (13.12.2026). Kaynak olarak OPET ve Petrol Ofisi'ni gösteriyor. 180 ülke var, yani arabayla gidilen komşu ülkelerin fiyatı da mevcut. CC BY 4.0, görünür atıf bağlantısı zorunlu; isteklerde `?source=alanadi` parametresi rica ediliyor. Ülke ortalaması veriyor, il bazı yok. Küçük bir proje; elle girilen yedek değer tutulmalı. EPDK'nın resmî açık API'si bulunamadı; OPET'in uç noktası buradan bağlantıyı sıfırladı.
- **REST Countries:** v1–v4 "deprecated" hatası döndürüyor; v5 hesap ve Bearer anahtarı istiyor, ücretsiz plan 500–1000 istek/ay (kaynaklar çelişiyor). Bunun yerine `https://raw.githubusercontent.com/mledoze/countries/master/countries.json` bir kez indirilip repoya konur.
- **Wikimedia:** 2026 baharında anonim isteklere düşük küresel limitler geldi. Bu oturumdan tanımlayıcı User-Agent ile bile çoğu çağrı 429 döndü (paylaşımlı bulut IP'si); tek bir `page/summary/Tbilisi` çağrısı 200 verdi. GitHub Actions da bulut IP'si kullandığı için aynı sorunu yaşayabilir. **Öneri:** Fotoğraflar bir kez (yerel makineden ya da ücretsiz Wikimedia API tokenı ile) seçilir; dosya URL'si, yazar ve lisans `photos.json`'a yazılır. Lisansların çoğu CC BY-SA; yazar + lisans atfı zorunlu.
- **Unsplash:** Demo modunda 50 istek/saat. Fotoğrafçı + Unsplash atfı ve görseli Unsplash URL'sinden gösterme (hotlink) zorunlu. **Pexels:** 200 istek/saat, 20.000/ay.
- **OSRM** ✅: Ankara → Antalya 536 km, 6,5 saat:
  ```
  curl -s 'https://router.project-osrm.org/route/v1/driving/32.86,39.93;30.70,36.88?overview=false'
  ```
  Demo sunucunun hizmet garantisi yok. Varış listesi sabit olduğu için mesafeler bir kez hesaplanıp JSON'a yazılır.
- **OSM karoları:** Düşük trafikli site için kullanım politikası uygun; atıf zorunlu.

---

## 9. Önerilen mimari

### 9.1 Hangi veri nereden

| Veri | Kaynak | Nerede çalışır | Sıklık |
|---|---|---|---|
| Uçuş fiyatı (ESB, IST, SAW) | Travelpayouts Data API; boş kalan rotalar için SerpApi Google Flights | GitHub Actions → `data/flights.json` | Haftada 1–2 |
| Canlı uçuş fiyatı | Google Flights / havayolu arama bağlantısı (API değil) | Tarayıcı | Anlık |
| Otel fiyatı | Xotelo (medyan); ayda bir SerpApi Google Hotels ile doğrulama | GitHub Actions → `data/hotels.json` | Haftada 1 |
| Canlı otel fiyatı | Booking / Google Hotels arama bağlantısı | Tarayıcı | Anlık |
| Aylık iklim normalleri | Open-Meteo Archive (yedek: NASA POWER) | Actions ya da tek seferlik betik → `data/climate.json` | Yılda 1 |
| Deniz suyu sıcaklığı | Open-Meteo Marine | Aynı | Yılda 1 |
| Döviz kuru | Frankfurter v2; hata olursa fawazahmed0 | **Tarayıcıda canlı** + Actions günlük `data/fx.json` yedeği | Günlük |
| Güvenlik göstergesi | FCDO + ABD State + Kanada | GitHub Actions → `data/safety.json` | Haftada 1 |
| Vize | imorte/passport-index-data + elle `visa-overrides.json` | GitHub Actions | Ayda 1 |
| Resmî tatiller | Nager.Date | Actions → `data/holidays.json` | Yılda 1–2 |
| Yakıt fiyatı | OpenVan.camp | Actions → `data/fuel.json` | Haftada 1 |
| Karayolu mesafesi | OSRM | Tek seferlik betik | Bir kez |
| Direkt rota listesi | **Elle** | `data/routes.json` | Yılda 2 |
| Günlük harcama | **Elle** (Numbeo / Wikivoyage'a bakarak) | `data/costs.json` | 3–6 ayda 1 |
| Ülke bilgisi | mledoze/countries | Repoda statik | Bir kez |
| Fotoğraf | Wikimedia Commons | Bir kez seçilir | Bir kez |
| Harita | Leaflet + OSM | Tarayıcı | - |

### 9.2 Tarayıcıda canlı çağrılanlar

Yalnızca anahtarsız ve CORS açık olanlar: Frankfurter v2, fawazahmed0 ve isteğe bağlı Open-Meteo tahmini. Her biri için repodaki JSON yedeği kullanılır; API düşerse site bozulmaz. Anahtar isteyen hiçbir API tarayıcıdan çağrılmaz; anahtarlar yalnızca GitHub Actions Secrets'ta durur.

### 9.3 Gece, kişi ve tarih seçimi nasıl karşılanır

Canlı fiyat API'si olmadığı için hesap tarayıcıda, önceden çekilmiş birim fiyatlarla yapılır:

```
toplam = kişi × gidiş-dönüş uçuş (seçilen ayın en ucuz / tipik fiyatı)
       + gece × oda sayısı × gecelik otel medyanı
       + kişi × gün × günlük harcama
```

Uçuş fiyatı ay bazında tutulur (Travelpayouts `grouped_prices` bunu veriyor), otel fiyatı sezon bazında. Sonuç "tahmini" olarak etiketlenir ve yanında veri tarihi ile canlı arama bağlantısı durur.

### 9.4 Kullanıcının açması gereken hesaplar

1. **Travelpayouts** (ücretsiz, zorunlu): kayıt → Aviasales programına bağlan → API token → GitHub Secret `TP_TOKEN`. Kayıtta site adresi istenebilir.
2. **SerpApi** (ücretsiz plan, önerilir): 250 arama/ay → GitHub Secret `SERPAPI_KEY`.
3. İsteğe bağlı: Wikimedia API tokenı (fotoğraf çekimi 429 verirse), openrouteservice anahtarı (OSRM yedeği), Travel Buddy RapidAPI anahtarı (vize doğrulama).

Diğer her şey anahtarsız.

### 9.5 Riskler

- **Uçuş:** Travelpayouts ESB çıkışlı rotalarda boş dönebilir. O durumda ESB fiyatları 250 aramalık SerpApi kotasına kalır; yaklaşık 25 varış × ayda 2 tarih haftalık yenilenebilir. Daha fazlası ücretlidir (SerpApi 25 $/ay'dan).
- **Otel:** Xotelo tek kişilik, şartları yayımlanmamış bir servis. Kapanırsa ücretsiz otomatik otel fiyatı kalmaz, elle girişe dönülür.
- **Open-Meteo:** Siteye reklam girerse ücretsiz kullanım hakkı düşer.
- **Vize ve güvenlik:** Resmî Türk kaynağı makine okunur değil; gösterilen bilgi yardımcı niteliktedir, her sayfada resmî kaynağa bağlantı ve kontrol tarihi olmalı.
- **Genel:** Bu araştırmada üç "herkesin bildiği" ücretsiz servisin (Amadeus, REST Countries, exchangerate.host) kapandığı ya da anahtara bağlandığı görüldü. Her Actions işi hata durumunda eski JSON'u korumalı ve dosyaya `updated_at` yazmalı.

---

## 10. Buradan test edilemeyenler

- Travelpayouts ve SerpApi'nin gerçek yanıtları (anahtar yok). ESB kapsamı ve `currency=try` desteği bilinmiyor.
- Travelpayouts destek sayfaları (403): affiliate bağlantısı zorunluluğunun tam metni okunamadı.
- Smartraveller, OpenSky, OPET, NOAA ERDDAP: bağlantı hatası (ağ politikası ya da bot koruması olabilir).
- travel-advisory.info: TLS kurulamadı.
- mfa.gov.tr: 403.
- Dünya Bankası API'si: 502.
- GitHub API (depo erişimi kapalı): imorte deposunun son commit tarihi README'deki "17 Şubat 2026" ifadesinden alındı.
- İkincil kaynaktan gelen, resmî sayfada doğrulanmayan kotalar: SearchApi, FlightAPI.io, Aviationstack, AeroDataBox, Makcorps, Hotelbeds, Visual Crossing, LiteAPI sandbox.

## Kaynaklar

- Amadeus kapanışı: https://www.phocuswire.com/amadeus-shut-down-self-service-apis-portal-developers
- Kiwi davet modeli: https://media.kiwi.com/articles-and-interviews/better-for-business-kiwi-com-takes-a-new-approach-to-partnerships/
- Hotellook kapanışı: https://support.travelpayouts.com/hc/en-us/articles/29534131568530-FAQ-on-the-closure-of-Hotellook
- Travelpayouts Data API: https://support.travelpayouts.com/hc/en-us/articles/203956163: limitler: https://support.travelpayouts.com/hc/en-us/articles/4402565416594: eski doküman: https://travelpayouts.github.io/slate/
- SerpApi fiyatlandırma: https://serpapi.com/pricing
- Duffel fiyatlandırma: https://duffel.com/pricing
- Booking Demand ön koşulları: https://developers.booking.com/demand/docs/getting-started/prerequisites
- Xotelo: https://xotelo.com
- Open-Meteo şartları: https://open-meteo.com/en/terms
- Meteostat API: https://dev.meteostat.net/api
- REST Countries geçişi: https://restcountries.com/docs/legacy-api-deprecation
- Pasaport verisi: https://github.com/imorte/passport-index-data
- Travel Buddy: https://travel-buddy.ai/api/
- Numbeo API: https://www.numbeo.com/api/cost-of-living-api
- Wikimedia limitleri: https://www.mediawiki.org/wiki/Wikimedia_APIs/Rate_limits
- OpenVan.camp: https://openvan.camp/en/developers
- TCMB EVDS 3: https://evds3.tcmb.gov.tr
