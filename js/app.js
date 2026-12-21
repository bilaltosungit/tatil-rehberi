// Tatil Rehberi: tek sayfalık, sunucusuz uygulama.
// Veriler data/ altındaki JSON dosyalarından okunur; maliyetler seçimlere göre tarayıcıda hesaplanır.

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const MONTHS_SHORT = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const BOARDS = {
  herSeyDahil: 'Her şey dahil',
  tamPansiyon: 'Tam pansiyon',
  yarimPansiyon: 'Yarım pansiyon',
  kahvalti: 'Oda + kahvaltı',
  sadeceOda: 'Sadece oda',
};
// Pansiyon türüne göre dışarıda yenecek yemeğin payı (yemek masrafı eklendiğinde kullanılır).
const FOOD_FACTOR = { herSeyDahil: 0, tamPansiyon: 0.1, yarimPansiyon: 0.45, kahvalti: 0.8, sadeceOda: 1 };

const MODES = {
  direkt: 'Direkt uçuş',
  aktarmali: 'Aktarmalı uçuş',
  'istanbul-cikisli': 'İstanbul çıkışlı uçuş',
  araba: 'Araba',
  'otobus-tren': 'Otobüs / tren',
};
const MODE_GROUP = { direkt: 'direkt', aktarmali: 'aktarmali', 'istanbul-cikisli': 'aktarmali', araba: 'araba', 'otobus-tren': 'otobus' };
const MODE_GROUPS = { direkt: 'Direkt uçuş', aktarmali: 'Aktarmalı uçuş', araba: 'Araba', otobus: 'Otobüs / tren' };

const CATEGORIES = { deniz: 'Deniz', sehir: 'Şehir', kultur: 'Kültür', doga: 'Doğa', kis: 'Kış' };
const VISA = {
  vizesiz: 'Vizesiz',
  kimlikle: 'Kimlikle giriş',
  schengen: 'Schengen vizesi',
  'e-vize': 'e-Vize',
  'kapida-vize': 'Kapıda vize',
  'vize-gerekli': 'Vize gerekli',
};
const RATING = { iyi: 'Uygun', orta: 'İdare eder', kotu: 'Önerilmez' };
const SEASON = { low: 'düşük sezon', mid: 'orta sezon', high: 'yüksek sezon' };

const STORE_KEY = 'tatil-rehberi-secimler-v1';
const RATE_KEY = 'tatil-rehberi-kur-v1';

let cfg = null;
let dests = [];
let excluded = [];
let advisories = { countries: {} };
let rates = { EUR: 1, USD: 1, date: '', live: false };
let st = null;
let detailSel = { id: null, t: null, b: null };

// ---------- durum ----------

function defaultState() {
  return {
    adults: cfg.defaults.adults,
    children: cfg.defaults.children,
    nights: cfg.defaults.nights,
    month: 0,
    hasSchengen: cfg.defaults.hasSchengen,
    cat: 'all',
    scope: 'all',
    board: 'any',
    modes: { direkt: true, aktarmali: true, araba: true, otobus: true },
    visa: 'all',
    budget: '',
    budgetMode: 'kisi',
    includeFood: false,
    showBad: false,
    sort: 'ucuz',
    q: '',
    fuelPrice: cfg.car.fuelPricePerLiterTRY,
    consumption: cfg.car.consumptionLPer100Km,
  };
}

function loadState() {
  const base = defaultState();
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
    if (saved && typeof saved === 'object') {
      Object.assign(base, saved, { modes: { ...base.modes, ...(saved.modes || {}) } });
    }
  } catch {
    /* bozuk kayıt: varsayılanla devam */
  }
  return base;
}

function saveState() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(st));
  } catch {
    /* depolama kapalıysa sorun değil */
  }
}

// ---------- kur ----------

async function loadRates() {
  const fb = cfg.fallbackRates;
  rates = { EUR: fb.EUR, USD: fb.USD, date: fb.date, live: false };
  try {
    const c = JSON.parse(localStorage.getItem(RATE_KEY) || 'null');
    if (c && Date.now() - c.at < 12 * 3600 * 1000) {
      rates = c.rates;
      return;
    }
  } catch {
    /* yok say */
  }
  const sources = [
    async () => {
      const r = await fetch('https://api.frankfurter.dev/v1/latest?base=EUR&symbols=TRY,USD');
      const j = await r.json();
      return { EUR: j.rates.TRY, USD: j.rates.TRY / j.rates.USD, date: j.date };
    },
    async () => {
      const r = await fetch('https://open.er-api.com/v6/latest/EUR');
      const j = await r.json();
      return { EUR: j.rates.TRY, USD: j.rates.TRY / j.rates.USD, date: new Date(j.time_last_update_unix * 1000).toISOString().slice(0, 10) };
    },
  ];
  for (const src of sources) {
    try {
      const x = await src();
      if (x.EUR > 0 && x.USD > 0) {
        rates = { ...x, live: true };
        localStorage.setItem(RATE_KEY, JSON.stringify({ at: Date.now(), rates }));
        return;
      }
    } catch {
      /* sıradaki kaynağı dene */
    }
  }
}

const toTRY = (amount, cur) => (cur && cur !== 'TRY' ? amount * (rates[cur] || rates.EUR) : amount);
const fmt = (n) => (Math.round(n / 100) * 100).toLocaleString('tr-TR') + ' TL';
const fmtEur = (n) => '≈ ' + Math.round(n / rates.EUR).toLocaleString('tr-TR') + ' €';

// ---------- maliyet hesabı ----------

function seasonOf(d, s = st) {
  return s.month ? d.months[s.month - 1].season : 'mid';
}

function tier(obj, season) {
  if (!obj) return null;
  const v = obj[season] ?? obj.mid ?? obj.low ?? obj.high;
  return typeof v === 'number' && v > 0 ? v : null;
}

// Oda sayısı ve çift kişilik oda fiyatına uygulanacak çarpan.
function partyFactor(adults, children, board) {
  const people = adults + children;
  const rooms = Math.max(1, Math.ceil(adults / 3), Math.ceil(people / 4));
  const kidF = board === 'sadeceOda' || board === 'kahvalti' ? 0.12 : 0.25;
  const a = Array(rooms).fill(0);
  const k = Array(rooms).fill(0);
  for (let i = 0; i < adults; i++) a[i % rooms]++;
  for (let i = 0; i < children; i++) {
    let j = 0;
    for (let r = 1; r < rooms; r++) if (a[r] + k[r] < a[j] + k[j]) j = r;
    k[j]++;
  }
  let total = 0;
  for (let r = 0; r < rooms; r++) {
    let aa = a[r];
    let kk = k[r];
    while (aa < 1 && kk > 0) {
      aa++;
      kk--;
    }
    if (aa === 0) continue;
    total += (aa === 1 ? 0.8 : aa === 2 ? 1 : 1.35) + kk * kidF;
  }
  return { rooms, total };
}

function transportCost(opt, season, s = st) {
  const people = s.adults + s.children;
  if (opt.mode === 'araba') {
    if (!opt.distanceKmOneWay) return null;
    const cars = Math.ceil(people / cfg.car.seats);
    const fuel = ((opt.distanceKmOneWay * 2 * s.consumption) / 100) * s.fuelPrice * cars;
    const extra = toTRY(opt.extraCostsPerCar || 0, opt.currency || 'TRY') * cars;
    const parts = [
      [`Yakıt (${(opt.distanceKmOneWay * 2).toLocaleString('tr-TR')} km gidiş-dönüş${cars > 1 ? ', ' + cars + ' araç' : ''})`, fuel],
      [opt.extraCostsNote || 'Otoyol ve diğer yol masrafları', extra],
    ];
    let cost = fuel + extra;
    // Kişi başı ödenen feribot (ör. Yunan adaları) araç masrafına sığmadığı için ayrı tutulur.
    const ferry = tier(opt.ferryPerAdultRoundTrip, season);
    if (ferry != null) {
      const f = toTRY(ferry, opt.ferryCurrency || 'EUR') * (s.adults + s.children * cfg.childFlightFactor);
      parts.push(['Feribot (gidiş-dönüş, yolcu)', f]);
      cost += f;
    }
    // Güzergâh Schengen ülkesinden geçiyorsa ve vize yoksa transit için vize masrafı eklenir.
    if (opt.requiresSchengen && !s.hasSchengen) {
      const v = toTRY(cfg.schengenVisaPerPersonEUR || 0, 'EUR') * people;
      parts.push([`Yol üstü Schengen vizesi (${people} kişi)`, v]);
      cost += v;
    }
    return { cost, parts };
  }
  const p = tier(opt.pricePerAdult, season);
  if (p == null) return null;
  const units = s.adults + s.children * cfg.childFlightFactor;
  const ticket = toTRY(p, opt.currency) * units;
  const parts = [[opt.mode === 'otobus-tren' ? 'Bilet (gidiş-dönüş)' : 'Uçak bileti (gidiş-dönüş)', ticket]];
  let cost = ticket;
  if (opt.mode === 'istanbul-cikisli' && !opt.includesAnkaraTransfer) {
    const tr = cfg.ankaraIstanbulRoundTripPerPersonTRY * people;
    parts.push(['Ankara - İstanbul arası (tren/otobüs, gidiş-dönüş)', tr]);
    cost += tr;
  }
  return { cost, parts };
}

function lodgingCost(d, board, season, s = st) {
  const perDouble = tier(d.lodging?.doublePerNight?.[board], season);
  if (perDouble == null) return null;
  const pf = partyFactor(s.adults, s.children, board);
  const perNight = toTRY(perDouble, d.lodging.currency) * pf.total;
  return { board, rooms: pf.rooms, perNight, cost: perNight * s.nights };
}

function foodCost(d, board, s = st) {
  const f = d.dailyFoodPerPerson;
  if (!f || !f.amount) return 0;
  return toTRY(f.amount, f.currency) * (s.adults + s.children * 0.6) * s.nights * FOOD_FACTOR[board];
}

function visaCost(d, s = st) {
  const v = d.visa || {};
  if (d.domestic || !v.costPerPerson) return 0;
  if ((v.type === 'schengen' || v.waivedWithSchengen) && s.hasSchengen) return 0;
  return toTRY(v.costPerPerson, v.currency) * (s.adults + s.children);
}

// Seçimlere göre bir destinasyonun toplam maliyeti. Uygun ulaşım ya da pansiyon yoksa null.
function compute(d, opts = {}) {
  const s = opts.state || st;
  const season = opts.season || seasonOf(d, s);
  const people = s.adults + s.children;

  const allTransport = d.transport
    .map((opt, i) => ({ i, opt, ...(transportCost(opt, season, s) || { cost: null }) }))
    .filter((x) => x.cost != null);
  let tChoices = opts.ignoreFilters ? allTransport : allTransport.filter((x) => s.modes[MODE_GROUP[x.opt.mode]]);
  if (opts.t != null) tChoices = allTransport.filter((x) => x.i === opts.t);
  if (!tChoices.length) return null;
  const transport = tChoices.reduce((a, b) => (b.cost < a.cost ? b : a));

  const allBoards = Object.keys(BOARDS)
    .map((b) => lodgingCost(d, b, season, s))
    .filter(Boolean)
    .map((l) => ({ ...l, food: foodCost(d, l.board, s) }));
  let bChoices = allBoards;
  const wantBoard = opts.b || (opts.ignoreFilters || s.board === 'any' ? null : s.board);
  if (wantBoard) bChoices = allBoards.filter((l) => l.board === wantBoard);
  if (!bChoices.length) return null;
  const score = (l) => l.cost + (s.includeFood ? l.food : 0);
  const lodging = bChoices.reduce((a, b) => (score(b) < score(a) ? b : a));

  const visa = visaCost(d, s);
  const exitFee = d.exitFeeApplies ? cfg.exitFeePerPersonTRY * people : 0;
  const food = s.includeFood ? lodging.food : 0;
  const total = transport.cost + lodging.cost + visa + exitFee + food;
  return { season, transport, lodging, visa, exitFee, food, total, perPerson: total / people, allTransport, allBoards };
}

// ---------- filtreleme ----------

function visaGroup(d) {
  if (d.domestic) return 'yok';
  const t = d.visa?.type;
  if (t === 'vizesiz' || t === 'kimlikle') return 'yok';
  if (t === 'schengen') return 'schengen';
  return 'diger';
}

function matches(d) {
  if (st.cat !== 'all') {
    const cats = d.categories || [];
    const ok = st.cat === 'sehir' ? cats.includes('sehir') || cats.includes('kultur') : cats.includes(st.cat);
    if (!ok) return false;
  }
  if (st.scope === 'yurtici' && !d.domestic) return false;
  if (st.scope === 'yurtdisi' && d.domestic) return false;
  if (st.visa !== 'all' && visaGroup(d) !== st.visa) return false;
  if (st.month && !st.showBad && d.months[st.month - 1].rating === 'kotu') return false;
  if (st.q) {
    const hay = (d.name + ' ' + d.country).toLocaleLowerCase('tr-TR');
    if (!hay.includes(st.q.toLocaleLowerCase('tr-TR'))) return false;
  }
  return true;
}

function results() {
  const out = [];
  for (const d of dests) {
    if (!matches(d)) continue;
    const c = compute(d);
    if (!c) continue;
    if (st.budget) {
      const limit = Number(st.budget);
      const val = st.budgetMode === 'kisi' ? c.perPerson : c.total;
      if (limit > 0 && val > limit) continue;
    }
    out.push({ d, c });
  }
  const by = {
    ucuz: (a, b) => a.c.total - b.c.total,
    pahali: (a, b) => b.c.total - a.c.total,
    yakin: (a, b) => (a.c.transport.opt.durationHours || 99) - (b.c.transport.opt.durationHours || 99),
    ad: (a, b) => a.d.name.localeCompare(b.d.name, 'tr'),
  };
  out.sort(by[st.sort] || by.ucuz);
  return out;
}

// ---------- resmî seyahat uyarıları (otomatik çekilen) ----------

const CA_STATE = ['Normal önlem', 'Yüksek dikkat', 'Zorunlu olmayan seyahatten kaçının', 'Seyahat etmeyin'];
const UK_STATUS = {
  avoid_all_travel_to_parts: 'bazı bölgelere gidilmemeli',
  avoid_all_but_essential_travel_to_parts: 'bazı bölgelere zorunlu olmadıkça gidilmemeli',
  avoid_all_but_essential_travel_to_whole_country: 'ülkenin tamamına zorunlu olmadıkça gidilmemeli',
  avoid_all_travel_to_whole_country: 'ülkenin tamamına gidilmemeli',
};

function advisoryFor(d) {
  return d.domestic ? null : advisories.countries?.[d.countryCode] || null;
}

// Ülke geneli için ciddi bir resmî uyarı var mı? Elle yazılan güvenlik notu eskirse emniyet payı olur.
function advisoryHigh(d) {
  const a = advisoryFor(d);
  if (!a) return false;
  return (a.ca?.state ?? 0) >= 2 || (a.us?.level ?? 0) >= 3 || (a.uk?.status || []).some((x) => x.endsWith('whole_country'));
}

function advisoryHTML(d) {
  const a = advisoryFor(d);
  if (!a) return '';
  const rows = [];
  const link = (t, u) => (u && /^https:\/\//.test(u) ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${t}</a>` : t);
  if (a.ca) rows.push(`<li>${link('Kanada', a.ca.url)}: ${CA_STATE[a.ca.state] || '?'}${a.ca.regional ? ', bazı bölgeler için ayrı uyarı var' : ''} <span class="muted">(${esc(a.ca.date)})</span></li>`);
  if (a.uk) rows.push(`<li>${link('İngiltere', a.uk.url)}: ${a.uk.status.length ? esc(a.uk.status.map((x) => UK_STATUS[x] || x).join('; ')) : 'ülke geneli için uyarı yok'} <span class="muted">(${esc(a.uk.date)})</span></li>`);
  if (a.us) rows.push(`<li>${link('ABD', a.us.url)}: Seviye ${a.us.level} / 4 <span class="muted">(${esc(a.us.date)})</span></li>`);
  if (!rows.length) return '';
  return `<h3>Resmî seyahat uyarıları</h3>
    ${advisoryHigh(d) ? '<p class="month-note r-kotu"><strong>Dikkat:</strong> bu ülke için yüksek seviyeli resmî uyarı var. Gitmeden önce güncel durumu mutlaka kontrol edin.</p>' : ''}
    <ul class="advisories">${rows.join('')}</ul>
    <p class="muted small">${esc(d.country)} geneli için, otomatik çekildi (${esc(advisories.fetchedOn || '')}). Bu ülkelerin kendi vatandaşlarına yönelik değerlendirmelerdir; Türk vatandaşları için <a href="https://www.mfa.gov.tr/" target="_blank" rel="noopener noreferrer">Dışişleri Bakanlığı</a> duyurularına da bakın.</p>`;
}

// ---------- ortak parçalar ----------

const flag = (cc) =>
  cc && cc.length === 2 ? String.fromCodePoint(...[...cc.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)) : '';

function visaLabel(d) {
  if (d.domestic) return 'Yurt içi';
  return VISA[d.visa?.type] || 'Vize: bilinmiyor';
}

function visaClass(d) {
  const g = visaGroup(d);
  if (g === 'yok') return 'ok';
  if (g === 'schengen') return st.hasSchengen ? 'ok' : 'warn';
  return 'warn';
}

function partyText() {
  const parts = [`${st.adults} yetişkin`];
  if (st.children) parts.push(`${st.children} çocuk`);
  parts.push(`${st.nights} gece`);
  if (st.month) parts.push(MONTHS[st.month - 1]);
  return parts.join(' · ');
}

function stepper(key, label) {
  return `<div class="field stepper">
    <span class="lbl" id="lbl-${key}">${label}</span>
    <div class="stepper-row" role="group" aria-labelledby="lbl-${key}">
      <button type="button" data-step="${key}" data-d="-1" aria-label="${label} azalt">−</button>
      <output data-out="${key}">${st[key]}</output>
      <button type="button" data-step="${key}" data-d="1" aria-label="${label} artır">+</button>
    </div>
  </div>`;
}

function monthSelect() {
  return `<label class="field"><span class="lbl">Ay</span>
    <select data-k="month" data-num="1">
      <option value="0">Fark etmez</option>
      ${MONTHS.map((m, i) => `<option value="${i + 1}" ${st.month === i + 1 ? 'selected' : ''}>${m}</option>`).join('')}
    </select></label>`;
}

function tripControls() {
  return `<div class="trip">
    ${stepper('adults', 'Yetişkin', 1, 9)}
    ${stepper('children', 'Çocuk (2-11)', 0, 6)}
    ${stepper('nights', 'Gece', 1, 30)}
    ${monthSelect()}
  </div>`;
}

const LIMITS = { adults: [1, 9], children: [0, 6], nights: [1, 30] };

// ---------- liste görünümü ----------

function renderList() {
  const app = $('#app');
  const opt = (v, t, cur) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${t}</option>`;
  app.innerHTML = `
  <section class="hero">
    <h1>Ankara'dan nereye, <em>kaça</em> gidilir?</h1>
    <p>Ulaşım ve konaklama dahil tahmini maliyet. Kişi, gece ve ayı seçin; liste ucuzdan pahalıya sıralanır.</p>
  </section>

  <section class="panel" aria-label="Seçimler">
    ${tripControls()}
    <label class="field cat"><span class="lbl">Tatil türü</span>
      <select data-k="cat">${[['all', 'Hepsi'], ['deniz', 'Deniz'], ['sehir', 'Şehir / kültür'], ['doga', 'Doğa'], ['kis', 'Kış']]
        .map(([v, t]) => opt(v, t, st.cat))
        .join('')}</select></label>

    <details class="more" ${localStorage.getItem('tatil-rehberi-filtre-acik') === '1' ? 'open' : ''}>
      <summary>Diğer filtreler</summary>
      <div class="grid">
        <label class="field"><span class="lbl">Ara</span>
          <input type="search" data-k="q" value="${esc(st.q)}" placeholder="Yer ya da ülke adı"></label>

        <label class="field"><span class="lbl">Yurt içi / yurt dışı</span>
          <select data-k="scope">${opt('all', 'Hepsi', st.scope)}${opt('yurtici', 'Yurt içi', st.scope)}${opt('yurtdisi', 'Yurt dışı', st.scope)}</select></label>

        <label class="field"><span class="lbl">Pansiyon türü</span>
          <select data-k="board">${opt('any', 'En ucuzu', st.board)}${Object.entries(BOARDS).map(([v, t]) => opt(v, t, st.board)).join('')}</select></label>

        <label class="field"><span class="lbl">Vize</span>
          <select data-k="visa">${opt('all', 'Hepsi', st.visa)}${opt('yok', 'Vize gerekmeyen', st.visa)}${opt('schengen', 'Schengen', st.visa)}${opt('diger', 'e-Vize / kapıda / diğer', st.visa)}</select></label>

        <div class="field"><span class="lbl">Bütçe üst sınırı (TL)</span>
          <div class="inline">
            <input type="number" inputmode="numeric" min="0" step="5000" data-k="budget" value="${esc(st.budget)}" placeholder="Sınır yok" aria-label="Bütçe üst sınırı">
            <select data-k="budgetMode" aria-label="Bütçe türü">${opt('kisi', 'kişi başı', st.budgetMode)}${opt('toplam', 'toplam', st.budgetMode)}</select>
          </div></div>

        <label class="field"><span class="lbl">Sıralama</span>
          <select data-k="sort">${opt('ucuz', 'Ucuzdan pahalıya', st.sort)}${opt('pahali', 'Pahalıdan ucuza', st.sort)}${opt('yakin', 'Yol süresi kısa olan', st.sort)}${opt('ad', 'Ada göre', st.sort)}</select></label>
      </div>

      <fieldset class="checks"><legend>Ulaşım şekli</legend>
        ${Object.entries(MODE_GROUPS)
          .map(([v, t]) => `<label><input type="checkbox" data-mode="${v}" ${st.modes[v] ? 'checked' : ''}> ${t}</label>`)
          .join('')}
      </fieldset>

      <fieldset class="checks"><legend>Hesap seçenekleri</legend>
        <label><input type="checkbox" data-k="hasSchengen" ${st.hasSchengen ? 'checked' : ''}> Geçerli Schengen vizem var</label>
        <label><input type="checkbox" data-k="includeFood" ${st.includeFood ? 'checked' : ''}> Yeme içme masrafını ekle</label>
        <label><input type="checkbox" data-k="showBad" ${st.showBad ? 'checked' : ''}> Seçili ayda önerilmeyen yerleri de göster</label>
      </fieldset>

      <fieldset class="checks car"><legend>Araba ayarları${cfg.car.fuelPriceDate ? ` (güncel benzin ${cfg.car.fuelPricePerLiterTRY.toLocaleString('tr-TR')} TL/lt, ${cfg.car.fuelPriceDate})` : ''}</legend>
        <label>Yakıt fiyatı (TL/lt) <input type="number" inputmode="decimal" min="1" step="0.5" data-k="fuelPrice" data-num="1" value="${st.fuelPrice}"></label>
        <label>Tüketim (lt/100 km) <input type="number" inputmode="decimal" min="1" step="0.5" data-k="consumption" data-num="1" value="${st.consumption}"></label>
      </fieldset>

      <button type="button" class="link" id="reset">Seçimleri sıfırla</button>
    </details>
  </section>

  <section id="results" aria-label="Sonuçlar"></section>
  <p class="excluded-link"><a href="#/alinmayanlar">Listeye alınmayan yerler ve nedenleri</a></p>`;

  $('.more', app).addEventListener('toggle', (e) => localStorage.setItem('tatil-rehberi-filtre-acik', e.target.open ? '1' : '0'));
  $('#reset', app).addEventListener('click', () => {
    st = defaultState();
    saveState();
    renderList();
  });
  renderResults();
}

function card({ d, c }) {
  const m = st.month ? d.months[st.month - 1] : null;
  let range = '';
  if (!st.month) {
    const lo = compute(d, { season: 'low' });
    const hi = compute(d, { season: 'high' });
    if (lo && hi && Math.round(hi.total / 100) !== Math.round(lo.total / 100)) range = `Sezona göre ${fmt(lo.total)} ile ${fmt(hi.total)} arası`;
  }
  const cats = (d.categories || []).map((x) => `<span class="tag">${CATEGORIES[x] || esc(x)}</span>`).join('');
  return `<a class="card" href="#/d/${encodeURIComponent(d.id)}">
    ${routeLine(d, c.transport.opt)}
    <div class="card-head">
      <div>
        <h2>${esc(d.name)}</h2>
        <p class="country">${flag(d.countryCode)} ${esc(d.country)}</p>
      </div>
      <div class="price">
        <strong>${fmt(c.total)}</strong>
        <span>kişi başı ${fmt(c.perPerson)}</span>
      </div>
    </div>
    <p class="summary">${esc(d.summary)}</p>
    ${monthStrip(d)}
    <p class="how">${BOARDS[c.lodging.board]} · ${SEASON[c.season]}${range ? ' · ' + range.charAt(0).toLocaleLowerCase('tr-TR') + range.slice(1) : ''}</p>
    <div class="badges">
      ${cats}
      <span class="badge ${visaClass(d)}">${visaLabel(d)}</span>
      <span class="badge ${d.safety?.level === 'dikkat' ? 'warn' : 'ok'}">${d.safety?.level === 'dikkat' ? 'Dikkatli gidin' : 'Güvenli'}</span>
      ${advisoryHigh(d) ? '<span class="badge r-kotu">Resmî uyarı var</span>' : ''}
      ${m ? `<span class="badge r-${m.rating}">${MONTHS[st.month - 1]}: ${RATING[m.rating]}</span>` : ''}
    </div>
  </a>`;
}

// Kartın üstündeki rota satırı: uçuşta havalimanı kodları, karada mesafe.
function routeLine(d, opt) {
  const flight = opt.mode === 'direkt' || opt.mode === 'aktarmali' || opt.mode === 'istanbul-cikisli';
  let from = cfg.origin.name;
  let to = d.name.split(/[ (,+]/)[0];
  if (flight && d.airport) {
    from = opt.mode === 'istanbul-cikisli' ? 'IST' : cfg.origin.airport;
    to = d.airport;
  }
  const km = opt.mode === 'araba' && opt.distanceKmOneWay ? `, ${opt.distanceKmOneWay.toLocaleString('tr-TR')} km` : '';
  return `<p class="route"><span class="code">${esc(from)}</span><span class="leg" aria-hidden="true"></span><span class="code">${esc(to)}</span>
    <span class="dur">${MODES[opt.mode]}${km}${opt.durationHours ? ' · ' + hours(opt.durationHours) : ''}</span></p>`;
}

// 12 aylık uygunluk şeridi: yeşil uygun, sarı idare eder, kırmızı önerilmez.
function monthStrip(d) {
  const good = d.months.map((x, i) => (x.rating === 'iyi' ? MONTHS[i] : null)).filter(Boolean);
  return `<div class="mstrip" role="img" aria-label="Uygun aylar: ${esc(good.join(', ') || 'yok')}">${d.months
    .map((x, i) => `<span class="r-${x.rating}${st.month === i + 1 ? ' cur' : ''}" title="${MONTHS[i]}: ${RATING[x.rating]}">${MONTHS[i][0]}</span>`)
    .join('')}</div>`;
}

function hours(h) {
  const hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60);
  return (hh ? hh + ' sa' : '') + (mm ? (hh ? ' ' : '') + mm + ' dk' : '');
}

function renderResults() {
  const box = $('#results');
  if (!box) return;
  const list = results();
  const hidden = dests.length - list.length;
  box.innerHTML = `
    <p class="count"><strong>${list.length}</strong> yer · ${esc(partyText())}${hidden ? ` · ${hidden} yer filtre dışında` : ''}</p>
    ${
      list.length
        ? `<div class="cards">${list.map(card).join('')}</div>`
        : `<div class="empty"><p>Bu seçimlere uyan yer yok.</p><p>Bütçe sınırını yükseltmeyi, pansiyon türünü ya da ulaşım şeklini genişletmeyi deneyin.</p></div>`
    }`;
}

// ---------- detay görünümü ----------

function searchLinks(d, c) {
  const links = [];
  const o = cfg.origin.airport;
  if (d.airport) {
    const q = `Flights from ${o} to ${d.airport}` + (st.month ? ` in ${MONTHS_EN[st.month - 1]}` : '');
    links.push([`Google Flights: ${o} → ${d.airport}`, 'https://www.google.com/travel/flights?q=' + encodeURIComponent(q)]);
    links.push(['Skyscanner', `https://www.skyscanner.com.tr/transport/flights/${o.toLowerCase()}/${d.airport.toLowerCase()}/`]);
  }
  const place = encodeURIComponent(d.name + ', ' + d.country);
  links.push([
    'Booking.com otelleri',
    `https://www.booking.com/searchresults.tr.html?ss=${place}&group_adults=${st.adults}&group_children=${st.children}&no_rooms=${c.lodging.rooms}`,
  ]);
  links.push(['Google Otel', 'https://www.google.com/travel/search?q=' + encodeURIComponent(d.name + ' otelleri')]);
  if (d.transport.some((t) => t.mode === 'araba')) {
    links.push(['Yol tarifi', `https://www.google.com/maps/dir/Ankara/${d.lat},${d.lon}`]);
  }
  return links;
}

function renderDetail(id) {
  const d = dests.find((x) => x.id === id);
  const app = $('#app');
  if (!d) {
    app.innerHTML = `<div class="empty"><p>Bu yer bulunamadı.</p><p><a href="#/">Listeye dön</a></p></div>`;
    return;
  }
  if (detailSel.id !== id) detailSel = { id, t: null, b: null };
  let c = compute(d, { ignoreFilters: true, t: detailSel.t, b: detailSel.b });
  if (!c) {
    detailSel = { id, t: null, b: null };
    c = compute(d, { ignoreFilters: true });
  }
  if (!c) {
    app.innerHTML = `<div class="empty"><p>${esc(d.name)} için fiyat verisi eksik.</p><p><a href="#/">Listeye dön</a></p></div>`;
    return;
  }
  const people = st.adults + st.children;
  const m = st.month ? d.months[st.month - 1] : null;
  const cl = d.climate || {};

  const tRows = c.allTransport
    .map((x) => {
      const o = x.opt;
      return `<label class="opt ${x.i === c.transport.i ? 'sel' : ''}">
        <input type="radio" name="t" value="${x.i}" ${x.i === c.transport.i ? 'checked' : ''}>
        <span class="opt-main"><strong>${MODES[o.mode]}</strong>${o.durationHours ? ` <span class="muted">${hours(o.durationHours)}</span>` : ''}
          <span class="opt-note">${esc(o.note || '')}</span></span>
        <span class="opt-price">${fmt(x.cost)}</span>
      </label>`;
    })
    .join('');

  const bRows = c.allBoards
    .map(
      (l) => `<label class="opt ${l.board === c.lodging.board ? 'sel' : ''}">
        <input type="radio" name="b" value="${l.board}" ${l.board === c.lodging.board ? 'checked' : ''}>
        <span class="opt-main"><strong>${BOARDS[l.board]}</strong>
          <span class="opt-note">Gecelik ${fmt(l.perNight)}${l.rooms > 1 ? ', ' + l.rooms + ' oda' : ''}</span></span>
        <span class="opt-price">${fmt(l.cost)}</span>
      </label>`
    )
    .join('');

  const lines = [
    ...c.transport.parts.filter(([, v]) => v > 0),
    [`Konaklama (${BOARDS[c.lodging.board]}, ${st.nights} gece${c.lodging.rooms > 1 ? ', ' + c.lodging.rooms + ' oda' : ''})`, c.lodging.cost],
  ];
  if (c.visa > 0) lines.push([`Vize (${people} kişi)`, c.visa]);
  if (c.exitFee > 0) lines.push([`Yurt dışı çıkış harcı (${people} kişi)`, c.exitFee]);
  if (c.food > 0) lines.push(['Yeme içme (tahmini)', c.food]);

  const hotels = (d.lodging?.sampleHotels || [])
    .map(
      (h) => `<li><strong>${esc(h.name)}</strong>${h.stars ? ` <span class="muted">${h.stars} yıldız</span>` : ''}
        <span class="muted"> · ${BOARDS[h.board] || esc(h.board || '')}</span>
        ${h.googleRating ? `<span class="rating" title="Google Haritalar puanı${h.ratingCheckedOn ? ', ' + esc(h.ratingCheckedOn) : ''}">★ ${Number(h.googleRating).toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}${h.googleReviews ? ` <span class="muted">(${Number(h.googleReviews).toLocaleString('tr-TR')} yorum)</span>` : ''}</span>` : ''}
        ${h.pricePerNight ? `<span class="hotel-price">gecelik ${fmt(toTRY(h.pricePerNight, h.currency))}</span>` : ''}
        ${h.note ? `<span class="opt-note">${esc(h.note)}</span>` : ''}
        <a class="maps" href="${esc(/^https:\/\//.test(h.googleMapsUrl || '') ? h.googleMapsUrl : 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(h.name + ', ' + d.name + ', ' + d.country))}" target="_blank" rel="noopener noreferrer">${h.googleRating ? 'Google Haritalar’da aç' : 'Google Haritalar’da puanına bak'}</a></li>`
    )
    .join('');

  const monthCells = d.months
    .map(
      (x, i) => `<button type="button" class="mcell r-${x.rating} ${st.month === i + 1 ? 'cur' : ''}" data-month="${i + 1}" aria-pressed="${st.month === i + 1}" title="${esc(x.note || '')}">
        <span class="mname">${MONTHS_SHORT[i]}</span><span class="mrate">${RATING[x.rating]}</span></button>`
    )
    .join('');

  const climateRows = d.months
    .map(
      (x, i) => `<tr class="${st.month === i + 1 ? 'cur' : ''}">
        <th scope="row">${MONTHS[i]}</th>
        <td><span class="dot r-${x.rating}" aria-hidden="true"></span>${RATING[x.rating]}</td>
        <td class="num">${cl.avgHighC?.[i] ?? '–'}° / ${cl.avgLowC?.[i] ?? '–'}°</td>
        <td class="num">${cl.rainyDays?.[i] ?? '–'}</td>
        ${cl.seaTempC ? `<td class="num">${cl.seaTempC[i] ?? '–'}°</td>` : ''}
        <td class="note">${esc(x.note || '')}</td>
      </tr>${x.note ? `<tr class="note-row ${st.month === i + 1 ? 'cur' : ''}"><td colspan="${cl.seaTempC ? 5 : 4}">${esc(x.note)}</td></tr>` : ''}`
    )
    .join('');

  const src = (list) =>
    (list || [])
      .filter((u) => /^https?:\/\//.test(u))
      .map((u) => {
        let host = u;
        try {
          host = new URL(u).hostname.replace(/^www\./, '');
        } catch {
          /* olduğu gibi göster */
        }
        return `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(host)}</a>`;
      })
      .join(', ');

  const v = d.visa || {};
  const visaText = d.domestic
    ? 'Yurt içi, vize gerekmez.'
    : `${VISA[v.type] || ''}${v.costPerPerson ? `: kişi başı yaklaşık ${fmt(toTRY(v.costPerPerson, v.currency))}` : ''}${
        (v.type === 'schengen' || v.waivedWithSchengen) && st.hasSchengen ? ' (geçerli Schengen vizeniz olduğu için hesaba eklenmedi)' : ''
      }`;

  app.innerHTML = `
  <p class="back"><a href="#/">← Listeye dön</a></p>
  <article class="detail">
    <header class="ticket">
      ${routeLine(d, c.transport.opt)}
      <div>
        <h1>${esc(d.name)}</h1>
        <p class="country">${flag(d.countryCode)} ${esc(d.country)} · ${(d.categories || []).map((x) => CATEGORIES[x] || x).join(', ')}</p>
      </div>
      <p class="lead">${esc(d.summary)}</p>
      ${(d.highlights || []).length ? `<ul class="highlights">${d.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}
      <div class="total">
        <strong>${fmt(c.total)}</strong>
        <span>${esc(partyText())} · kişi başı ${fmt(c.perPerson)} · ${fmtEur(c.total)}</span>
      </div>
    </header>

    <nav class="dnav" aria-label="Bölümler">
      ${[['maliyet', 'Maliyet'], ['ulasim', 'Ulaşım'], ['konaklama', 'Konaklama'], ['takvim', 'Ne zaman'], ['vize', 'Vize ve güvenlik']]
        .map(([id, t]) => `<button type="button" data-jump="b-${id}">${t}</button>`)
        .join('')}
    </nav>

    <section class="panel">
      ${tripControls()}
      ${m ? `<p class="month-note r-${m.rating}"><strong>${MONTHS[st.month - 1]}: ${RATING[m.rating]}.</strong> ${esc(m.note || '')}</p>` : `<p class="muted small">Ay seçilmedi, orta sezon fiyatı gösteriliyor. Aşağıdaki takvimden bir aya dokunarak o ayın fiyatını görebilirsiniz.</p>`}
    </section>

    <section id="b-maliyet">
      <h2>Maliyet dökümü</h2>
      <table class="cost">
        <tbody>${lines.map(([k, val]) => `<tr><th scope="row">${esc(k)}</th><td class="num">${fmt(val)}</td></tr>`).join('')}</tbody>
        <tfoot><tr><th scope="row">Toplam (${esc(partyText())})</th><td class="num">${fmt(c.total)}</td></tr></tfoot>
      </table>
      ${!st.includeFood && d.dailyFoodPerPerson?.amount ? `<p class="muted small">Yeme içme dahil değil. Buradaki günlük yeme içme kişi başı yaklaşık ${fmt(toTRY(d.dailyFoodPerPerson.amount, d.dailyFoodPerPerson.currency))} (${esc(d.dailyFoodPerPerson.note || 'tahmini')}).</p>` : ''}
      <p class="muted small">Fiyat güveni: ${esc({ yuksek: 'yüksek', orta: 'orta', dusuk: 'düşük' }[d.confidence] || 'orta')} · ${SEASON[c.season]} · son güncelleme ${esc(d.updatedOn || '')}</p>
    </section>

    <section id="b-ulasim">
      <h2>Ulaşım</h2>
      <div class="opts" data-group="t">${tRows}</div>
    </section>

    <section id="b-konaklama">
      <h2>Konaklama</h2>
      <div class="opts" data-group="b">${bRows}</div>
      ${d.lodging?.note ? `<p class="muted small">${esc(d.lodging.note)}</p>` : ''}
      ${hotels ? `<h3>Örnek oteller</h3><ul class="hotels">${hotels}</ul>` : ''}
    </section>

    <section>
      <h2>Güncel fiyata bak</h2>
      <p class="links">${searchLinks(d, c)
        .map(([t, u]) => `<a class="btn" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>`)
        .join('')}</p>
    </section>

    <section id="b-takvim">
      <h2>Ne zaman gidilir?</h2>
      <div class="mgrid">${monthCells}</div>
      <div class="table-wrap">
        <table class="climate">
          <thead><tr><th scope="col">Ay</th><th scope="col">Durum</th><th scope="col" class="num">Gündüz / gece</th><th scope="col" class="num">Yağışlı gün</th>${cl.seaTempC ? '<th scope="col" class="num">Deniz</th>' : ''}<th scope="col" class="note">Not</th></tr></thead>
          <tbody>${climateRows}</tbody>
        </table>
      </div>
      ${cl.source ? `<p class="muted small">İklim verisi: ${esc(cl.source)}</p>` : ''}
      <div id="forecast"></div>
    </section>

    <section class="two" id="b-vize">
      <div>
        <h2>Vize</h2>
        <p>${esc(visaText)}</p>
        ${v.note ? `<p class="muted">${esc(v.note)}</p>` : ''}
      </div>
      <div>
        <h2>Güvenlik</h2>
        <p><span class="badge ${d.safety?.level === 'dikkat' ? 'warn' : 'ok'}">${d.safety?.level === 'dikkat' ? 'Dikkatli gidin' : 'Güvenli'}</span></p>
        <p>${esc(d.safety?.summary || '')}</p>
        <p class="muted small">Kontrol tarihi: ${esc(d.safety?.checkedOn || '')}${src(d.safety?.sources) ? ' · Kaynak: ' + src(d.safety?.sources) : ''}</p>
        ${advisoryHTML(d)}
      </div>
    </section>

    ${(d.tips || []).length ? `<section><h2>İpuçları</h2><ul class="tips">${d.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></section>` : ''}
    ${src(d.sources) ? `<p class="muted small">Fiyat kaynakları: ${src(d.sources)}</p>` : ''}
  </article>`;

  loadForecast(d);
}

const WMO = { 0: 'Açık', 1: 'Az bulutlu', 2: 'Parçalı bulutlu', 3: 'Kapalı', 45: 'Sisli', 48: 'Sisli', 51: 'Çisenti', 53: 'Çisenti', 55: 'Çisenti', 61: 'Yağmurlu', 63: 'Yağmurlu', 65: 'Kuvvetli yağmur', 66: 'Dondurucu yağmur', 67: 'Dondurucu yağmur', 71: 'Karlı', 73: 'Karlı', 75: 'Yoğun kar', 77: 'Kar taneleri', 80: 'Sağanak', 81: 'Sağanak', 82: 'Kuvvetli sağanak', 85: 'Kar sağanağı', 86: 'Kar sağanağı', 95: 'Gök gürültülü', 96: 'Dolu', 99: 'Dolu' };

async function loadForecast(d) {
  const box = $('#forecast');
  if (!box || d.lat == null || d.lon == null) return;
  try {
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${d.lat}&longitude=${d.lon}&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=7`;
    const j = await (await fetch(u)).json();
    if (!j.daily || !$('#forecast')) return;
    const days = j.daily.time
      .map((t, i) => {
        const dt = new Date(t + 'T12:00:00');
        return `<li><span class="fd">${dt.toLocaleDateString('tr-TR', { weekday: 'short', day: 'numeric' })}</span>
          <span class="ft">${Math.round(j.daily.temperature_2m_max[i])}° / ${Math.round(j.daily.temperature_2m_min[i])}°</span>
          <span class="fw">${WMO[j.daily.weather_code[i]] || ''}</span></li>`;
      })
      .join('');
    box.innerHTML = `<h3>Önümüzdeki 7 gün (canlı)</h3><ul class="forecast">${days}</ul><p class="muted small">Kaynak: <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a></p>`;
  } catch {
    /* tahmin gelmezse bölüm boş kalır */
  }
}

// ---------- alınmayanlar ----------

function renderExcluded() {
  $('#app').innerHTML = `
  <p class="back"><a href="#/">← Listeye dön</a></p>
  <article class="detail">
    <h1>Listeye alınmayan yerler</h1>
    <p class="lead">Araştırıldı ama güvenlik, bütçe ya da ulaşım nedeniyle listeye girmedi.</p>
    ${
      excluded.length
        ? `<ul class="excluded">${excluded
            .map(
              (e) => `<li><h2>${esc(e.name)}</h2><p>${esc(e.reason)}</p>
              <p class="muted small">Kontrol tarihi: ${esc(e.checkedOn || '')}</p></li>`
            )
            .join('')}</ul>`
        : '<p>Henüz kayıt yok.</p>'
    }
  </article>`;
}

// ---------- olaylar ve yönlendirme ----------

function route() {
  const h = location.hash.replace(/^#\/?/, '');
  if (h.startsWith('d/')) return { view: 'detail', id: decodeURIComponent(h.slice(2)) };
  if (h === 'alinmayanlar') return { view: 'excluded' };
  return { view: 'list' };
}

function render() {
  const r = route();
  if (r.view === 'detail') renderDetail(r.id);
  else if (r.view === 'excluded') renderExcluded();
  else renderList();
}

function refresh() {
  saveState();
  const r = route();
  if (r.view === 'detail') {
    const y = window.scrollY;
    renderDetail(r.id);
    window.scrollTo(0, y);
  } else if (r.view === 'list') renderResults();
}

function bindEvents() {
  const app = $('#app');

  app.addEventListener('click', (e) => {
    const step = e.target.closest('[data-step]');
    if (step) {
      const k = step.dataset.step;
      const [min, max] = LIMITS[k];
      st[k] = Math.min(max, Math.max(min, st[k] + Number(step.dataset.d)));
      const out = step.parentElement.querySelector('output');
      if (out) out.textContent = st[k];
      refresh();
      return;
    }
    const jump = e.target.closest('[data-jump]');
    if (jump) {
      document.getElementById(jump.dataset.jump)?.scrollIntoView();
      return;
    }
    const mc = e.target.closest('[data-month]');
    if (mc) {
      const mm = Number(mc.dataset.month);
      st.month = st.month === mm ? 0 : mm;
      refresh();
    }
  });

  const onInput = (e) => {
    const el = e.target;
    if (el.dataset.mode) {
      st.modes[el.dataset.mode] = el.checked;
      return refresh();
    }
    if (el.name === 't' && el.closest('.opts')) {
      detailSel.t = Number(el.value);
      return refresh();
    }
    if (el.name === 'b' && el.closest('.opts')) {
      detailSel.b = el.value;
      return refresh();
    }
    const k = el.dataset.k;
    if (!k) return;
    if (el.type === 'checkbox') st[k] = el.checked;
    else if (el.dataset.num) {
      const n = Number(el.value);
      if (!(n >= 0)) return;
      if ((k === 'fuelPrice' || k === 'consumption') && n <= 0) return;
      st[k] = n;
    } else st[k] = el.value;
    refresh();
  };
  app.addEventListener('change', onInput);
  app.addEventListener('input', (e) => {
    if (e.target.matches('input[type="search"], input[type="number"]')) onInput(e);
  });

  window.addEventListener('hashchange', () => {
    render();
    window.scrollTo(0, 0);
  });
}

async function init() {
  try {
    const [c, data] = await Promise.all([
      fetch('data/config.json').then((r) => r.json()),
      fetch('data/destinations.json').then((r) => r.json()),
    ]);
    cfg = c;
    dests = data.destinations || [];
    excluded = data.excluded || [];
    advisories = await fetch('data/advisories.json').then((r) => (r.ok ? r.json() : advisories)).catch(() => advisories);
  } catch (err) {
    $('#app').innerHTML = `<div class="empty"><p>Veriler yüklenemedi.</p><p class="muted small">${esc(err.message)}</p></div>`;
    return;
  }
  st = loadState();
  await loadRates();
  $('#origin-label').textContent = 'Çıkış: ' + cfg.origin.name;
  $('#rate-info').textContent = `Kur: 1 € = ${rates.EUR.toFixed(2)} TL, 1 $ = ${rates.USD.toFixed(2)} TL (${rates.date}${rates.live ? '' : ', kayıtlı değer'}). Veri güncellemesi: ${cfg.updatedOn}.`;
  bindEvents();
  render();
}

init();
