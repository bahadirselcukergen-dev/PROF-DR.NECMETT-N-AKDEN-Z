import { hazirla, isikOlc, boyaTirnak, yapistir, kartelaCiz, kenarUzakligi, BITISLER, BICIMLER, UZUNLUKLAR } from './boya.js';
import { modeliYukle, tirnaklariBul, PARMAKLAR, EN_UZUN } from './tirnak-bul.js';
import { durusOlc, durusSorunu, isikDenetle, hedefKur, kalipCiz } from './durus.js';
import { kalipliCek } from './cekim.js';
import { modelBul, modelYap, parmaginDeseni, modelleriOku, modelSakla, modelSil } from './model.js';
import { tirnaklariGoster } from './goster.js';

const $ = id => document.getElementById(id);
const sahne = $('sahne'), tuval = $('tuval'), cx = tuval.getContext('2d'), NS = 'http://www.w3.org/2000/svg';
const dugme = (html, sinif = '') => { const b = document.createElement('button'); b.type = 'button'; b.className = sinif; b.append(html); return b; };
const azHareket = matchMedia('(prefers-reduced-motion: reduce)');

let kartela = [], bitis = 'hepsi';
let foto = null, sonuc = null;      // özgün fotoğraf ve boyanmış hali
let tirnaklar = [];                 // tirnak-bul.js çıktısı + { renk, bicim, uzunluk, gizli, hazir }
let isik, secim = null;             // secim: null = hepsi, yoksa tırnak sıraları
let ornek = true, onceki = false, duzelt = null, is = 0;
let gor = { s: 1, x: 0, y: 0 };     // fotoğraf → sahne dönüşümü

/* ---------- fotoğraf ---------- */

function fotoyuKur(kaynak, w, h) {
  const k = Math.min(1, EN_UZUN / Math.max(w, h));
  foto = document.createElement('canvas'); foto.width = Math.round(w * k); foto.height = Math.round(h * k);
  const c = foto.getContext('2d', { willReadFrequently: true });
  c.imageSmoothingQuality = 'high'; c.drawImage(kaynak, 0, 0, foto.width, foto.height);
  sonuc = document.createElement('canvas'); sonuc.width = foto.width; sonuc.height = foto.height;
  sonuc.getContext('2d').drawImage(foto, 0, 0);
}

async function resimAc(url) {
  const i = new Image(); i.src = url; await i.decode(); return i;
}

async function dosyaAc(dosya) {
  if (!dosya) return;
  const no = ++is, url = URL.createObjectURL(dosya);
  bildir(null);
  let i;
  try { i = await resimAc(url); } catch {
    return bildir('Bu fotoğraf açılamadı. JPEG ya da PNG bir fotoğraf seç.');
  } finally { URL.revokeObjectURL(url); }
  if (no === is) await fotoAl(i, i.naturalWidth, i.naturalHeight);
}

/** bulunan: canlı çekimde tırnaklar zaten aranmıştır; telefonun kendi kamerasıyla çekilen fotoğrafta burada aranır. */
async function fotoAl(kaynak, w, h, bulunan) {
  const no = ++is;
  bildir(null); fotoyuKur(kaynak, w, h);
  // Aynı müşteri yeniden çekerse parmak parmak seçtikleri yeni fotoğrafa taşınır.
  if (!ornek && tirnaklar.length) tasinan = Object.fromEntries(tirnaklar.filter(t => t.renk).map(({ parmak, renk, bicim, uzunluk }) => [parmak, { renk, bicim, uzunluk }]));
  ornek = false; tirnaklar = []; bakilan = []; secim = null; onceki = false; duzeltKapat(false); kadrajla(false); arayuz();
  if (bulunan) await goster(bulunan, no); else await algila(no);
}

// Telefonun kendi kamerasıyla çekilen fotoğrafa da kalıbın kuralları uygulanır. Uymuyorsa nedeni söylenir, tek yol yeniden çekmektir.
function fotoSorunu(eller) {
  if (!eller.length) return 'Elini bulamadım. Elini düz bir zemine koy, tamamı görünsün';
  const [e, d] = eller.map(e => [e, durusOlc(e.p, e.ad, e.emin)]).sort((a, b) => b[1].avuc - a[1].avuc)[0];
  const k = 416 / Math.max(foto.width, foto.height), t = document.createElement('canvas'); t.width = foto.width * k; t.height = foto.height * k;
  const c = t.getContext('2d', { willReadFrequently: true }); c.drawImage(foto, 0, 0, t.width, t.height);
  return isikDenetle(c, e.p.map(q => q.map(v => v * k))).soz ?? (d.avuc < 200 ? 'Elin uzakta kalmış, telefonu yaklaştır' : durusSorunu(d));
}

async function algila(no = ++is) {
  bekle('Hazırlanıyor', 0);
  try {
    await modeliYukle(o => { if (no === is) bekle(o < 1 ? 'Hazırlanıyor' : 'Tırnakların bulunuyor', o < 1 ? o : null); });
    if (no !== is) return;
    bekle('Tırnakların bulunuyor');
    await new Promise(r => requestAnimationFrame(() => setTimeout(r)));
    const { eller, tirnaklar: bulunan } = await tirnaklariBul(foto);
    if (no !== is) return;
    bekle(null);
    const sorun = fotoSorunu(eller) ?? (bulunan.filter(t => t.parmak > 0 && t.net).length < 4 ? 'Tırnakların net çıkmadı, daha aydınlık bir yerde çek' : null);
    if (sorun) return bildir(sorun + '.', [['Tekrar çek', cekimiAc]]);
    await goster(bulunan, no);
  } catch (h) {
    console.error(h);
    if (no !== is) return;
    bekle(null);
    bildir('Tırnak algılama yüklenemedi. İnternet bağlantını kontrol et.', [['Tekrar dene', () => algila()]]);
  }
}

async function goster(bulunan, no) {
  // Seçilemeyen tırnak boyanmaz: deriyi boyamaktansa boş kalsın.
  tirnaklar = bulunan.map(t => ({ ...t, ...secilen(t.parmak), ...tasinan?.[t.parmak], gizli: !t.net }));
  isigiOlc(); kadrajla(true); arayuz();
  await tekTekBoya(no);
  if (no !== is) return;
  const gizli = tirnaklar.filter(t => t.gizli);
  if (gizli.length) bildir(gizli.length === 1 ? `${PARMAKLAR[gizli[0].parmak]} parmağının tırnağı seçilmedi, onu boyamadım.` : 'Bazı tırnakların seçilmedi, onları boyamadım.', [['Tekrar çek', cekimiAc]]);
  else bildir('Renge dokun, tırnaklarında gör.', [], 5000);
}

/* ---------- boyama ---------- */

let kartelaSecili = null, sekil = { bicim: 'dogal', uzunluk: 'orta' };
// Yüklenen modelde her parmağın deseni ayrıdır: seçilen modelden o parmağa düşen oje üretilir, hepsi aynı modele aittir.
const ojesi = (r, parmak) => r?.desenler ? { ...r, desenler: null, model: r, desen: parmaginDeseni(r, parmak) } : r;
const ayniOje = (a, b) => !!a && !!b && a.kod === b.kod;
const bitisi = r => r.bitis === 'desen' ? 'Fotoğraftaki desen' : BITISLER[r.bitis];
const secilen = parmak => ({ renk: ojesi(kartelaSecili, parmak), ...sekil });
// Düzeltirken yalnız müşterinin kendi tırnağı görünür; verilen şekil bitince geri gelir.
const coz = t => { t.hazir = hazirla(foto.getContext('2d', { willReadFrequently: true }), duzelt == null ? t : { ...t, bicim: 'dogal' }); };

function isigiOlc() {
  tirnaklar.forEach(coz);
  isik = isikOlc(tirnaklar.filter(t => !t.gizli).map(t => t.hazir));
}

function boya(kac = tirnaklar.length) {
  const c = sonuc.getContext('2d');
  c.drawImage(foto, 0, 0);
  tirnaklar.slice(0, kac).forEach(t => { if (!t.gizli && t.renk && t.hazir) yapistir(c, t.hazir, boyaTirnak(t.hazir, t.renk, isik)); });
  ciz();
}

async function tekTekBoya(no) { // bulunan tırnaklar sırayla boyanır
  if (azHareket.matches) return boya();
  for (let i = 1; i <= tirnaklar.length && no === is; i++) { boya(i); await new Promise(r => setTimeout(r, 90)); }
}

/* ---------- görünüm ---------- */

const olcu = () => ({ W: sahne.clientWidth, H: sahne.clientHeight });
let bekleyen = 0;
const ciz = () => { bekleyen ||= requestAnimationFrame(() => { bekleyen = 0; cizHemen(); }); };
function cizHemen() {
  const { W, H } = olcu(), d = Math.min(3, devicePixelRatio || 1);
  if (tuval.width !== Math.round(W * d) || tuval.height !== Math.round(H * d)) { tuval.width = Math.round(W * d); tuval.height = Math.round(H * d); }
  cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, tuval.width, tuval.height);
  if (!foto) return;
  cx.imageSmoothingQuality = 'high';
  cx.setTransform(gor.s * d, 0, 0, gor.s * d, gor.x * d, gor.y * d);
  cx.drawImage(onceki ? foto : sonuc, 0, 0);
  if (duzelt != null) { // düzeltirken oje saydamlaşır ki gerçek tırnak kenarı görünsün
    cx.save(); cx.setTransform(d, 0, 0, d, 0, 0); cx.clip(new Path2D(cevre(tirnaklar[duzelt])));
    cx.setTransform(gor.s * d, 0, 0, gor.s * d, gor.x * d, gor.y * d); cx.globalAlpha = .7; cx.drawImage(foto, 0, 0); cx.restore();
  }
  cerceveCiz();
}

const kapla = (W, H) => Math.max(W / foto.width, H / foto.height), sigdir = (W, H) => Math.min(W / foto.width, H / foto.height);
const enAz = () => { const { W, H } = olcu(); return sigdir(W, H); };
/** Tırnakların hepsini gösteren büyütme. Kısa ekranda fotoğraf alanı doldurunca parmak ucu kesiliyorsa boşluk daralır, gerekirse fotoğraf küçülür. */
function tamKadraj(g, W, H, pay, altEk = 0) {
  const ol = k => Math.min(W / (k[2] - k[0]), H / (k[3] - k[1]));
  let k = tirnakKutusu(g, pay); k[3] += altEk * (k[3] - k[1]); let s = ol(k);
  if (s < kapla(W, H)) { k = tirnakKutusu(g, 1.25); s = Math.max(sigdir(W, H), Math.min(kapla(W, H), ol(k))); }
  return { s: Math.min(s, 8), x: (k[0] + k[2]) / 2, y: (k[1] + k[3]) / 2 };
}
const yasla = (v, alan, boy) => boy < alan ? (alan - boy) / 2 : Math.min(0, Math.max(alan - boy, v));
function sinirla(g) {
  const { W, H } = olcu(), s = Math.min(Math.max(g.s, enAz()), 8);
  return { s, x: yasla(g.x, W, foto.width * s), y: yasla(g.y, H, foto.height * s) };
}
let gecis = 0;
function git(hedef, yumusak) {
  hedef = sinirla(hedef); cancelAnimationFrame(gecis);
  if (!yumusak || azHareket.matches) { gor = hedef; return ciz(); }
  const ilk = gor, t0 = performance.now();
  const adim = t => {
    const f = Math.min(1, (t - t0) / 380), e = 1 - (1 - f) ** 4;
    gor = { s: ilk.s + (hedef.s - ilk.s) * e, x: ilk.x + (hedef.x - ilk.x) * e, y: ilk.y + (hedef.y - ilk.y) * e };
    cizHemen(); if (f < 1) gecis = requestAnimationFrame(adim);
  };
  gecis = requestAnimationFrame(adim);
}
function kutuyaGit(x0, y0, x1, y1, bosluk, yumusak) {
  const { W, H } = olcu(), g = Math.min(Math.max(Math.min((W - 2 * bosluk) / (x1 - x0), (H - 2 * bosluk) / (y1 - y0)), kapla(W, H)), 8);
  git({ s: g, x: W / 2 - g * (x0 + x1) / 2, y: H / 2 - g * (y0 + y1) / 2 }, yumusak);
}
function kadrajla(yumusak) {
  const g = tirnaklar.filter(t => !t.gizli);
  if (!g.length) return kutuyaGit(0, 0, foto.width, foto.height, 0, yumusak);
  const { W, H } = olcu(), alan = H - (ornek ? 0 : 60), k = tamKadraj(g, W, alan, 1.6); // 60: alttaki düğmeler tırnağı örtmesin
  git({ s: k.s, x: W / 2 - k.s * k.x, y: alan / 2 - k.s * k.y }, yumusak);
}
const gorunumu = t => t.hazir?.gorunum ?? t;
function tirnakKutusu(g, pay) {
  const v = g.map(gorunumu), r = pay * Math.max(...v.map(t => t.boy)), x = v.map(t => t.x), y = v.map(t => t.y);
  return [Math.min(...x) - r, Math.min(...y) - r, Math.max(...x) + r, Math.max(...y) + r];
}

const cevre = t => {
  let d = '';
  for (let f = 0; f < 360; f += 6) {
    const g = f * Math.PI / 180, r = kenarUzakligi(t, g), p = r * Math.cos(g) * t.boy, q = r * Math.sin(g) * t.en, a = Math.cos(t.aci), b = Math.sin(t.aci);
    d += `${f ? 'L' : 'M'}${(gor.x + gor.s * (t.x + p * a - q * b)).toFixed(1)} ${(gor.y + gor.s * (t.y + p * b + q * a)).toFixed(1)}`;
  }
  return d + 'Z';
};

const TUTAMAC = { uc: 'Uç', dip: 'Dip', sol: 'Sol kenar', sag: 'Sağ kenar' };
const cerceve = $('cerceve');
const parca = (ad, oz, ...ic) => { const e = document.createElementNS(NS, ad); for (const k in oz) e.setAttribute(k, oz[k]); e.append(...ic); return e; };
const secCizgi = parca('g', {}), duzenCizgi = parca('g', { hidden: '' }), tasi = parca('path', { class: 'tasi', 'data-is': 'tasi' }), kontur = parca('path', { class: 'cizgi' });
const tutlar = Object.fromEntries(Object.entries(TUTAMAC).map(([k, ad]) => [k, parca('g', { class: 'tut', 'data-is': k, tabindex: 0, role: 'button', 'aria-label': ad + ', ok tuşlarıyla ayarla' }, parca('circle', { class: 'hedef', r: 24 }), parca('circle', { class: 'nokta', r: 8 }))]));
duzenCizgi.append(kontur, tasi, ...Object.values(tutlar)); cerceve.append(secCizgi, duzenCizgi);

function cerceveCiz() {
  const t = duzelt != null && tirnaklar[duzelt];
  duzenCizgi.toggleAttribute('hidden', !t); duzenCizgi.style.display = t ? '' : 'none';
  cerceve.toggleAttribute('aria-hidden', !t);
  secCizgi.replaceChildren(...(!t && secim && !onceki ? secim.filter(i => tirnaklar[i] && !tirnaklar[i].gizli).map(i => parca('path', { class: 'cizgi', d: cevre(gorunumu(tirnaklar[i])) })) : []));
  if (!t) return;
  const d = cevre(t); kontur.setAttribute('d', d); tasi.setAttribute('d', d);
  const a = Math.cos(t.aci), b = Math.sin(t.aci), yer = { uc: [t.boy, 0], dip: [-t.boy, 0], sol: [0, -t.en], sag: [0, t.en] };
  for (const k in tutlar) {
    const [p, q] = yer[k];
    tutlar[k].setAttribute('transform', `translate(${gor.x + gor.s * (t.x + p * a - q * b)} ${gor.y + gor.s * (t.y + p * b + q * a)})`);
  }
}

/* ---------- dokunma ---------- */

const parmak = new Map(); let hareket = null;
const yer = e => { const r = sahne.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const fotoda = ([x, y]) => [(x - gor.x) / gor.s, (y - gor.y) / gor.s];
const tirnakta = (nokta, pay = 1.25) => tirnaklar.findIndex(q => {
  const t = duzelt == null ? gorunumu(q) : q, dx = nokta[0] - t.x, dy = nokta[1] - t.y, a = Math.cos(t.aci), b = Math.sin(t.aci);
  return !q.gizli && ((dx * a + dy * b) / t.boy) ** 2 + ((-dx * b + dy * a) / t.en) ** 2 < pay * pay;
});

sahne.addEventListener('pointerdown', e => {
  if (!foto || e.target.closest('button,#bildirim') || e.button) return;
  cancelAnimationFrame(gecis);
  parmak.set(e.pointerId, yer(e)); sahne.setPointerCapture(e.pointerId);
  const tut = duzelt != null && e.target.closest('[data-is]');
  hareket = parmak.size === 1
    ? { tur: tut ? tut.dataset.is : 'kaydir', ilk: yer(e), gor, t: tut && { ...tirnaklar[duzelt] }, oynadi: false }
    : { tur: 'yakinlas', ilk: [...parmak.values()].slice(0, 2), gor, oynadi: true };
});
sahne.addEventListener('pointermove', e => {
  if (!parmak.has(e.pointerId) || !hareket) return;
  parmak.set(e.pointerId, yer(e));
  const h = hareket;
  if (h.tur === 'yakinlas') {
    const [a, b] = [...parmak.values()], [c, d] = h.ilk; if (!b) return;
    const s = h.gor.s * Math.hypot(a[0] - b[0], a[1] - b[1]) / Math.max(20, Math.hypot(c[0] - d[0], c[1] - d[1])), S = Math.min(Math.max(s, enAz()), 8);
    const ox = (c[0] + d[0]) / 2, oy = (c[1] + d[1]) / 2, nx = (a[0] + b[0]) / 2, ny = (a[1] + b[1]) / 2;
    gor = sinirla({ s: S, x: nx - (ox - h.gor.x) * S / h.gor.s, y: ny - (oy - h.gor.y) * S / h.gor.s });
    return ciz();
  }
  const p = yer(e), dx = p[0] - h.ilk[0], dy = p[1] - h.ilk[1];
  if (!h.oynadi && Math.hypot(dx, dy) < 6) return;
  h.oynadi = true;
  if (h.tur === 'kaydir') { gor = sinirla({ s: h.gor.s, x: h.gor.x + dx, y: h.gor.y + dy }); return ciz(); }
  sekillendir(h.tur, h.t, dx / gor.s, dy / gor.s);
});
const birak = e => {
  if (!parmak.delete(e.pointerId)) return;
  const h = hareket;
  if (parmak.size) { hareket = { tur: 'kaydir', ilk: [...parmak.values()][0], gor, oynadi: true }; return; }
  hareket = null;
  if (!h || h.oynadi || e.type === 'pointercancel' || h.tur !== 'kaydir') return;
  const i = tirnakta(fotoda(h.ilk));
  if (duzelt != null) { if (i >= 0) duzeltAc(i); return; }
  secimYap(i < 0 || (secim?.length === 1 && secim[0] === i) ? null : [i]);
};
sahne.addEventListener('pointerup', birak); sahne.addEventListener('pointercancel', birak);
sahne.addEventListener('wheel', e => {
  if (!foto) return; e.preventDefault();
  const [x, y] = yer(e), s = Math.min(Math.max(gor.s * Math.exp(-e.deltaY * .0016), enAz()), 8);
  gor = sinirla({ s, x: x - (x - gor.x) * s / gor.s, y: y - (y - gor.y) * s / gor.s }); ciz();
}, { passive: false });

/** Çerçeveyi değiştirir. dx, dy: fotoğraf pikseli cinsinden sürükleme; t: sürükleme başındaki tırnak */
function sekillendir(tur, t, dx, dy) {
  const h = tirnaklar[duzelt], a = Math.cos(t.aci), b = Math.sin(t.aci), al = 5;
  if (tur === 'tasi') { h.x = t.x + dx; h.y = t.y + dy; }
  else if (tur === 'uc' || tur === 'dip') { // karşı uç sabit kalır; boy ve yön birlikte değişir
    const y = tur === 'uc' ? 1 : -1, sx = t.x - y * t.boy * a, sy = t.y - y * t.boy * b, ux = t.x + y * t.boy * a + dx, uy = t.y + y * t.boy * b + dy;
    const L = Math.max(2 * al, Math.hypot(ux - sx, uy - sy)), yon = Math.atan2(y * (uy - sy), y * (ux - sx));
    h.aci = yon; h.boy = L / 2; h.x = sx + y * Math.cos(yon) * L / 2; h.y = sy + y * Math.sin(yon) * L / 2;
  } else {
    const y = tur === 'sag' ? 1 : -1, k = y * (-dx * b + dy * a), en = Math.max(al, t.en + k / 2), kay = y * (en - t.en);
    h.en = en; h.x = t.x - kay * b; h.y = t.y + kay * a;
  }
  h.x = Math.min(foto.width, Math.max(0, h.x)); h.y = Math.min(foto.height, Math.max(0, h.y));
  coz(h); boya();
}
cerceve.addEventListener('keydown', e => {
  const yon = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], tut = e.target.closest('[data-is]');
  if (!yon || !tut || duzelt == null) return;
  e.preventDefault(); const k = (e.shiftKey ? 8 : 2) / gor.s; sekillendir(tut.dataset.is, { ...tirnaklar[duzelt] }, yon[0] * k, yon[1] * k);
});

/* ---------- düzeltme ---------- */

function duzeltAc(i = Math.max(0, tirnaklar.findIndex(t => !t.gizli))) {
  if (!tirnaklar[i]) return;
  const ilk = duzelt == null; duzelt = i; secim = null; onceki = false; bildir(null);
  if (ilk) tirnaklar.forEach(coz);
  if (tirnaklar[i].gizli || ilk) { tirnaklar[i].gizli = false; boya(); }
  arayuz();
  const t = tirnaklar[i], r = 1.9 * Math.max(t.boy, t.en); kutuyaGit(t.x - r, t.y - r, t.x + r, t.y + r, 16, true);
}
function duzeltKapat(yeniden = true) {
  duzelt = null;
  if (!yeniden) return;
  isigiOlc(); boya(); arayuz(); kadrajla(true);
}
function tirnakEkle() {
  const { W, H } = olcu(), orta = fotoda([W / 2, H / 2]), o = tirnaklar.find(t => !t.gizli);
  const en = o ? o.en : 34 / gor.s;
  const t = { el: 0, parmak: Math.min(4, tirnaklar.length), x: orta[0], y: orta[1], aci: o ? o.aci : -Math.PI / 2, en, boy: o ? o.boy : en * 1.4, net: true, ...secilen(Math.min(4, tirnaklar.length)), gizli: false, elle: true };
  coz(t);
  tirnaklar.push(t); boya(); duzeltAc(tirnaklar.length - 1);
}
const gezin = y => {
  const n = tirnaklar.length; let i = duzelt;
  do i = (i + y + n) % n; while (tirnaklar[i].gizli && i !== duzelt);
  duzeltAc(i);
};
$('duzelt').onclick = () => duzeltAc();
$('onceki').onclick = () => gezin(-1); $('sonraki').onclick = () => gezin(1);
$('bitti').onclick = () => duzeltKapat();
$('ekle').onclick = tirnakEkle;
$('gizle').onclick = () => {
  const t = tirnaklar[duzelt];
  if (t.elle) tirnaklar.splice(duzelt, 1); else t.gizli = true;
  boya();
  if (tirnaklar.some(q => !q.gizli)) { duzelt = Math.min(duzelt, tirnaklar.length - 1); if (tirnaklar[duzelt].gizli) gezin(1); else duzeltAc(duzelt); } else duzeltKapat();
};

/* ---------- panel ---------- */

const ad = t => t.elle ? 'Eklenen tırnak' : PARMAKLAR[t.parmak] + ' parmak';
function secimYap(s) { secim = s; onceki = false; arayuz(); ciz(); }

function renkSec(r) {
  if (bildirimGecici) bildir(null);
  kartelaSecili = r; onceki = false;
  secilenler().forEach(t => { t.renk = ojesi(r, t.parmak); });
  if (!r.desenler) try { localStorage.setItem('oje-son', r.kod); } catch { /* gizli sekme */ }
  boya(); arayuz();
}

const secilenler = () => tirnaklar.filter((t, i) => !secim || secim.includes(i));
function sekilSec(yeni) {
  if (bildirimGecici) bildir(null);
  sekil = { ...sekil, ...yeni }; onceki = false;
  secilenler().forEach(t => { Object.assign(t, sekil); coz(t); });
  boya(); arayuz(); kadrajla(true);
}

let sekme = 'renk';
document.querySelectorAll('#sekme button').forEach(b => { b.onclick = () => { sekme = b.dataset.sekme; arayuz(); }; });
function sekilleriCiz(b, u) {
  $('boylar').replaceChildren(...Object.entries(UZUNLUKLAR).map(([k, ad]) => { const d = dugme(ad); d.disabled = b === 'dogal'; d.setAttribute('aria-pressed', b !== 'dogal' && k === u); d.onclick = () => sekilSec({ uzunluk: k }); return d; }));
  $('sekiller').replaceChildren(...Object.entries(BICIMLER).map(([k, ad]) => {
    const t = document.createElement('canvas'); t.width = 84; t.height = 132; kartelaCiz(t, ojesi(kartelaSecili, 2), k === 'dogal' ? null : k, 'orta');
    const d = dugme(t); d.append(ad); d.setAttribute('role', 'option'); d.setAttribute('aria-selected', k === b); d.tabIndex = k === b || (!b && k === 'dogal') ? 0 : -1; d.onclick = () => sekilSec({ bicim: k });
    return d;
  }));
}

function arayuz() {
  const duz = duzelt != null, gorunen = tirnaklar.filter(t => !t.gizli);
  $('dene').hidden = duz; $('ayar').hidden = !duz;
  document.querySelector('footer').hidden = duz;
  $('etiket').hidden = !ornek || duz; $('duzelt').hidden = ornek || duz || !tirnaklar.length;
  $('once').hidden = duz || !gorunen.length; $('once').setAttribute('aria-pressed', onceki);
  const dolu = !ornek && !!gorunen.length;
  $('ipucu').hidden = !ornek || sekme === 'model'; $('onizle-ac').hidden = !dolu;
  $('cek').lastElementChild.textContent = ornek ? 'Elini çek' : 'Yeniden çek';
  $('cek').className = dolu ? 'ikinci' : 'birinci';
  document.querySelectorAll('#sekme button').forEach(b => b.setAttribute('aria-pressed', b.dataset.sekme === sekme));
  const renkte = sekme === 'renk', modelde = sekme === 'model'; $('kartela').hidden = !renkte; $('suzgec').hidden = !renkte || $('suzgec').children.length < 3; $('sekiller').hidden = $('boylar').hidden = sekme !== 'sekil'; $('modeller').hidden = $('model-not').hidden = !modelde;
  $('ornek-not').hidden = !renkte || !kartela.some(r => r.ornek);
  if (duz) {
    const t = tirnaklar[duzelt];
    $('ayar-ad').textContent = ad(t); $('gizle').textContent = t.elle ? 'Bu tırnağı sil' : 'Bu tırnağı boyama';
    $('onceki').disabled = $('sonraki').disabled = gorunen.length < 2;
  }
  // seçilen yerdeki renk
  const sec = secim ? secim.map(i => tirnaklar[i]) : gorunen, s = sec.map(t => t.renk), r = s[0] ?? kartelaSecili, tek = s.every(q => ayniOje(q, r));
  $('secili-ad').textContent = tek ? r?.ad ?? '' : 'Karışık renkler';
  $('secili-kod').textContent = tek && r ? (r.desen || r.desenler ? bitisi(r) : `${r.kod} · ${bitisi(r)}`) : [...new Set(s.map(q => q.kod))].join(', ');
  if (modelde) { modelleriCiz(tek ? r : null); if (!s.some(q => q?.desen)) { $('secili-ad').textContent = 'Kendi modelin'; $('secili-kod').textContent = ''; } }
  if (sekme === 'sekil') {
    const ayni = k => sec.every(t => t[k] === sec[0][k]) ? (sec[0] ?? sekil)[k] : null, b = ayni('bicim'), u = ayni('uzunluk');
    $('secili-ad').textContent = b ? BICIMLER[b] : 'Karışık şekiller'; $('secili-kod').textContent = !b ? 'Parmaklarda farklı' : b === 'dogal' ? 'Kendi tırnak boyu' : u ? UZUNLUKLAR[u] + ' boy' : 'Farklı boylar';
    sekilleriCiz(b, u);
  }
  document.querySelectorAll('#kartela button').forEach(b => { const v = tek && ayniOje(b.renk, r); b.setAttribute('aria-selected', v); b.tabIndex = v ? 0 : -1; });
  if (!document.querySelector('#kartela [aria-selected=true]')) document.querySelector('#kartela button')?.setAttribute('tabindex', 0);
  parmaklariCiz(gorunen);
}

function parmaklariCiz(gorunen) {
  const kutu = $('parmaklar'), var_ = [0, 1, 2, 3, 4].filter(p => gorunen.some(t => t.parmak === p && !t.elle));
  kutu.replaceChildren(...var_.map(p => {
    const sira = tirnaklar.flatMap((t, i) => t.parmak === p && !t.gizli && !t.elle ? [i] : []), k = document.createElement('canvas');
    k.width = 36; k.height = 54; kartelaCiz(k, tirnaklar[sira[0]].renk, tirnaklar[sira[0]].bicim === 'dogal' ? null : tirnaklar[sira[0]].bicim, tirnaklar[sira[0]].uzunluk);
    const b = dugme(k); b.setAttribute('aria-label', PARMAKLAR[p] + ' parmak'); b.title = PARMAKLAR[p] + ' parmak';
    const acik = !!secim && sira.some(i => secim.includes(i)); b.setAttribute('aria-pressed', acik);
    b.onclick = () => secimYap(acik ? null : sira);
    return b;
  }));
  if (var_.length > 1) { const h = dugme('Hepsi', 'hepsi'); h.setAttribute('aria-pressed', !secim); h.onclick = () => secimYap(null); kutu.append(h); }
}

function suzgecKur() {
  const turler = ['hepsi', ...Object.keys(BITISLER).filter(b => kartela.some(r => r.bitis === b))];
  $('suzgec').replaceChildren(...turler.map(t => {
    const b = dugme(t === 'hepsi' ? 'Tümü' : BITISLER[t]); b.setAttribute('aria-pressed', t === bitis);
    b.onclick = () => { bitis = t; suzgecKur(); kartelaKur(); arayuz(); $('kartela').scrollLeft = 0; };
    return b;
  }));
}

const ornekler = new Map();
function kartelaKur() {
  $('kartela').replaceChildren(...kartela.filter(r => bitis === 'hepsi' || r.bitis === bitis).map(r => {
    if (!ornekler.has(r)) { const k = document.createElement('canvas'); k.width = 84; k.height = 132; kartelaCiz(k, r); ornekler.set(r, k); }
    const b = dugme(ornekler.get(r)); b.append(r.kod); b.renk = r;
    b.setAttribute('role', 'option'); b.setAttribute('aria-label', `${r.ad}, ${BITISLER[r.bitis]}, ${r.kod}`); b.title = r.ad;
    b.onclick = () => renkSec(r);
    return b;
  }));
}
for (const liste of [$('kartela'), $('sekiller'), $('modeller')]) liste.addEventListener('keydown', e => {
  const y = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!y) return;
  const i = [...liste.children].indexOf(document.activeElement) + y;
  e.preventDefault(); if (liste.children[i]) { liste.children[i].click(); liste.children[i].focus(); liste.children[i].scrollIntoView({ block: 'nearest', inline: 'nearest' }); } // şekil seçilince düğmeler yeniden çizilir, sıra korunur
});

$('once').onclick = () => { onceki = !onceki; arayuz(); ciz(); };

/* ---------- model: beğenilen bir tırnağın fotoğrafı ---------- */

let modeller = []; // { no, kod, ad, bitis: 'desen', bicim, uzunluk, desenler, resim }; resim: tırnakların göründüğü kare
function modelKur(m) {
  const t = document.createElement('canvas'); t.width = t.height = m.resim.width;
  t.getContext('2d').putImageData(m.resim, 0, 0); return { ...m, tuval: t };
}
function modelleriCiz(secili) {
  const yol = (ikon, ad, f) => { const d = dugme('', 'yukle'); d.innerHTML = `<svg><use href="#${ikon}"/></svg><span>${ad}</span>`; d.onclick = f; return d; };
  $('modeller').replaceChildren(yol('i-kamera', 'Kalıpla çek', modeliCek), yol('i-ekle', 'Fotoğraf yükle', modelSecici), ...modeller.map(m => {
    const d = dugme(m.tuval), v = ayniOje(m, secili); d.setAttribute('role', 'option'); d.setAttribute('aria-label', m.ad); d.setAttribute('aria-selected', v); d.tabIndex = v ? 0 : -1;
    d.onclick = () => modelSec(m); return d;
  }));
  const m = modeller.find(m => ayniOje(m, secili)), n = $('model-not');
  if (!m) return n.replaceChildren(modeller.length ? 'Bir modele dokun, tırnaklarında gör.' : 'Beğendiğin tırnak yanındaysa kalıpla çek, en doğru sonucu o verir. Instagram’da ya da galerindeyse fotoğrafını yükle.');
  const sil = dugme(''); sil.id = 'model-sil'; sil.innerHTML = '<svg><use href="#i-sil"/></svg><span>Modeli sil</span>';
  sil.onclick = () => { modelKaldir(m); boya(); arayuz(); };
  const soz = document.createElement('span'); soz.textContent = 'Şeklini Şekil bölümünden değiştir.'; n.replaceChildren(soz, sil);
}
/** Modeli sürer: önce modelin şekli verilir, sonra her parmağa kendi deseni. */
function modelSec(m) {
  sekil = { bicim: m.bicim, uzunluk: m.uzunluk };
  secilenler().forEach(t => { Object.assign(t, sekil); coz(t); });
  renkSec(m); kadrajla(true);
}
const modelSecici = () => { $('dosya-model').value = ''; $('dosya-model').click(); };
async function modelAc(dosya) {
  if (!dosya) return;
  const no = is, url = URL.createObjectURL(dosya); bildir(null); bekle('Modeldeki tırnaklar bulunuyor');
  let resim;
  try { resim = await resimAc(url); } catch { bekle(null); return bildir('Bu fotoğraf açılamadı. JPEG ya da PNG bir fotoğraf seç.'); } finally { URL.revokeObjectURL(url); }
  const k = Math.min(1, EN_UZUN / Math.max(resim.naturalWidth, resim.naturalHeight)), t = document.createElement('canvas'); t.width = Math.round(resim.naturalWidth * k); t.height = Math.round(resim.naturalHeight * k);
  const c = t.getContext('2d', { willReadFrequently: true }); c.imageSmoothingQuality = 'high'; c.drawImage(resim, 0, 0, t.width, t.height);
  await modelAl(t, no);
}
/** Ustanın yaptığı örnek, müşterinin eliyle aynı kalıpta çekilir: kuşbakışı, ölçülü uzaklık ve ışık. */
async function modeliCek() {
  modeliYukle().catch(() => {}); const no = is; let c; bildir(null);
  try { c = await kalipliCek(true); } catch (h) { return rehberAc(h.name === 'NotAllowedError', true); }
  if (c) await modelAl(c.kare, no);
}
/** Fotoğraftaki tırnaklardan modeli kurar ve sürer. El tanınmazsa ya da az tırnak seçilirse müşteri tırnakları kendi gösterir. */
async function modelAl(t, no = is, elle, eski) {
  try {
    let g = elle;
    if (!g) {
      bekle('Modeldeki tırnaklar bulunuyor'); await modeliYukle(); await new Promise(r => requestAnimationFrame(() => setTimeout(r)));
      g = await modelBul(t); bekle(null); if (no !== is) return;
      if (g.length < 3) { g = await tirnaklariGoster(t, g); if (!g || no !== is) return; }
    }
    const { kutu: [x, y, en], kucuk, ...m } = modelYap(t, g), kare = document.createElement('canvas'), q = kare.getContext('2d', { willReadFrequently: true }); kare.width = kare.height = 360; q.imageSmoothingQuality = 'high'; q.drawImage(t, x, y, en, en, 0, 0, 360, 360);
    if (eski) modelKaldir(eski);
    const sira = eski?.sira ?? Math.max(0, ...modeller.map(m => m.sira)) + 1, yeni = { ...m, no: Date.now(), sira, kod: 'model-' + Date.now(), ad: 'Model ' + sira, bitis: 'desen', resim: q.getImageData(0, 0, 360, 360) };
    modelSakla(yeni); const k2 = modelKur(yeni); modeller = [k2, ...modeller].slice(0, 12); $('modeller').scrollLeft = 0; modelSec(k2);
    const eksik = !elle && g.length < 5 && g.filter(t => t.parmak).length < 4;
    bildir(kucuk ? 'Fotoğraf küçük, desen bulanık görünebilir. Varsa daha büyüğünü yükle ya da modeli kalıpla çek.' : eksik ? `${g.length} tırnak seçilebildi, öbür parmaklara yanındakinin deseni sürüldü.` : 'Model tırnaklarında. Parmak seçip başka renkle karıştırabilirsin.',
      eksik ? [['Eksikleri göster', async () => { const h = await tirnaklariGoster(t, g); if (h?.length) modelAl(t, is, h, k2); }]] : [], eksik ? 12000 : 6000);
  } catch (h) { console.error(h); bekle(null); bildir('Tırnak algılama yüklenemedi. İnternet bağlantını kontrol et.', [['Tekrar dene', () => modelAl(t)]]); }
}
function modelKaldir(m) {
  modeller = modeller.filter(q => q !== m); modelSil(m.no); kartelaSecili = kartela[0];
  tirnaklar.forEach(t => { if (ayniOje(t.renk, m)) t.renk = kartelaSecili; }); bakilan = bakilan.filter(b => !b.tirnaklar.some(t => ayniOje(t.renk, m)));
}
$('dosya-model').onchange = e => modelAc(e.target.files[0]);

/* ---------- mesajlar ---------- */

let bildirimSaat = 0, bildirimGecici = false;
function bildir(yazi, eylemler = [], sure = 0) {
  const b = $('bildirim'); clearTimeout(bildirimSaat); b.hidden = !yazi; if (!yazi) return;
  b.replaceChildren(yazi, ...(eylemler.length ? [document.createElement('br')] : []), ...eylemler.map(([a, f]) => { const d = dugme(a); d.onclick = () => { bildir(null); f(); }; return d; }));
  bildirimGecici = !!sure; if (sure) bildirimSaat = setTimeout(() => bildir(null), sure);
}
function bekle(yazi, oran) {
  $('bekle').hidden = !yazi; if (!yazi) return;
  $('bekle-yazi').textContent = yazi;
  if (oran == null) $('bekle-cubuk').removeAttribute('value'); else $('bekle-cubuk').value = oran;
}

/* ---------- önizleme ve hazırlık kartı ---------- */

let studyo = { ad: '', whatsapp: '' }, onayli = false;
const sekilYaz = t => t.bicim === 'dogal' ? 'Kendi tırnak boyu' : `${BICIMLER[t.bicim]}, ${UZUNLUKLAR[t.uzunluk].toLocaleLowerCase('tr')} boy`;

/** Hangi parmağa ne yapılacak: aynı renk ve şekildeki parmaklar tek satırda */
function tarif() {
  const m = new Map(), g = tirnaklar.filter(t => !t.gizli && t.renk);
  g.forEach(t => { const k = [t.renk.kod, t.bicim, t.bicim === 'dogal' ? '' : t.uzunluk].join(); if (!m.has(k)) m.set(k, { ...t, kim: new Set() }); m.get(k).kim.add(t.elle ? 'Eklenen' : PARMAKLAR[t.parmak]); });
  return [...m.values()].map(t => ({ renk: t.renk, bicim: t.bicim, uzunluk: t.uzunluk, kim: m.size === 1 ? 'Bütün tırnaklar' : [...t.kim].join(', '), renkYazi: t.renk.desen ? `${t.renk.ad}, yüklenen fotoğraftaki gibi` : `${t.renk.ad} ${t.renk.kod}, ${BITISLER[t.renk.bitis].toLocaleLowerCase('tr')}`, sekilYazi: sekilYaz(t) }));
}
// Kartta ojenin yanında örnek tırnak, yüklenen modelde ise fotoğrafın kendisi durur: usta aslına bakarak çalışır.
const ornekTirnak = (t, w, h) => { if (t.renk.desen) return modelKaresi(t.renk.model, h); const k = document.createElement('canvas'); k.width = w; k.height = h; kartelaCiz(k, t.renk, t.bicim === 'dogal' ? null : t.bicim, t.uzunluk); return k; };

function modelKaresi(m, b) { const k = document.createElement('canvas'), c = k.getContext('2d'); k.width = k.height = b; k.className = 'model'; c.imageSmoothingQuality = 'high'; c.drawImage(m.tuval, 0, 0, b, b); return k; }

function onizleCiz() {
  const k = $('onizle-sahne'), W = k.clientWidth, H = k.clientHeight, d = Math.min(3, devicePixelRatio || 1); if (!W || !foto) return;
  const { s, x: ox, y: oy } = tamKadraj(tirnaklar.filter(t => !t.gizli), W, H, 1.5, .35);
  const x = yasla(W / 2 - s * ox, W, foto.width * s), y = yasla(H / 2 - s * oy, H, foto.height * s);
  for (const [ad, kaynak] of [['onizle-sonra', sonuc], ['onizle-once', foto]]) {
    const t = $(ad), c = t.getContext('2d'); t.width = Math.round(W * d); t.height = Math.round(H * d);
    c.imageSmoothingQuality = 'high'; c.setTransform(s * d, 0, 0, s * d, x * d, y * d); c.drawImage(kaynak, 0, 0);
  }
}
const ayracKoy = v => { $('onizle-ayrac').value = v; $('onizle-sahne').style.setProperty('--ayrac', v + '%'); };
/* Müşteri iki renk arasında kalınca: önizlenen her görünüm saklanır, küçük resmine dokununca aynı elde geri gelir. */
let tasinan = null, bakilan = []; // { iz, tirnaklar: [{ renk, bicim, uzunluk, gizli }], resim }
const izi = g => JSON.stringify(g.map(t => t.gizli || !t.renk ? 0 : [t.renk.kod, t.bicim, t.bicim === 'dogal' ? '' : t.uzunluk]));
function bakilaniSakla() {
  const g = tirnaklar.map(({ renk, bicim, uzunluk, gizli }) => ({ renk, bicim, uzunluk, gizli })), iz = izi(g);
  if (bakilan.some(b => b.iz === iz)) return;
  const [x0, y0, x1, y1] = tirnakKutusu(tirnaklar.filter(t => !t.gizli), 1.2), k = Math.max((x1 - x0) / 104, (y1 - y0) / 84), t = document.createElement('canvas'), c = t.getContext('2d');
  t.width = 208; t.height = 168; c.imageSmoothingQuality = 'high'; c.drawImage(sonuc, (x0 + x1) / 2 - 52 * k, (y0 + y1) / 2 - 42 * k, 104 * k, 84 * k, 0, 0, 208, 168);
  bakilan.push({ iz, tirnaklar: g, resim: t }); if (bakilan.length > 6) bakilan.shift();
}
function bakilanlariCiz() {
  const iz = izi(tirnaklar); $('bakilanlar').hidden = onayli || bakilan.length < 2;
  $('bakilanlar').replaceChildren(...bakilan.map((b, i) => {
    const d = dugme(b.resim), renkler = [...new Set(b.tirnaklar.filter(t => !t.gizli && t.renk).map(t => t.renk.ad))].join(', '); d.setAttribute('aria-label', `${i + 1}. görünüm: ${renkler}`); d.setAttribute('aria-pressed', b.iz === iz);
    d.onclick = () => { b.tirnaklar.forEach((g, j) => { if (tirnaklar[j]) { Object.assign(tirnaklar[j], g); coz(tirnaklar[j]); } }); cancelAnimationFrame(perde); ayracKoy(0); boya(); arayuz(); onizleDurum(false); $('bakilanlar').children[i].focus({ preventScroll: true }); };
    return d;
  }));
}
function onizleDurum(o) {
  onayli = o; bakilanlariCiz();
  $('onizle').classList.toggle('kart', o); $('onizle-baslik').textContent = o ? 'Hazırlık kartı' : 'Böyle olacak';
  $('onizle-karar').hidden = o; $('onizle-hazir').hidden = !o; $('onizle-durum').textContent = '';
  $('tarif').replaceChildren(...tarif().map(t => { const l = document.createElement('li'), m = document.createElement('p'); for (const [e, y] of [['b', t.kim], ['span', t.renkYazi], ['span', t.sekilYazi]]) { const q = document.createElement(e); q.textContent = y; m.append(q); } l.append(ornekTirnak(t, 60, 94), m); return l; }));
  randevuyuKur(); onizleCiz();
}
let perde = 0;
$('onizle-ac').onclick = () => {
  bildir(null); bakilaniSakla(); $('onizle').showModal(); onizleDurum(false); $('bakilanlar').lastElementChild?.scrollIntoView({ inline: 'nearest', block: 'nearest' }); cancelAnimationFrame(perde);
  if (azHareket.matches) return ayracKoy(0);
  const t0 = performance.now(), adim = t => { const f = Math.min(1, Math.max(0, (t - t0 - 350) / 1100)); ayracKoy(100 * (1 - (1 - (1 - f) ** 3))); if (f < 1) perde = requestAnimationFrame(adim); }; // öncesinden sonrasına açılır
  ayracKoy(100); perde = requestAnimationFrame(adim);
};
$('onizle-ayrac').oninput = e => { cancelAnimationFrame(perde); ayracKoy(+e.target.value); };
$('onizle').oncancel = e => { e.preventDefault(); onizleGeri(); };
const onizleGeri = () => onayli ? onizleDurum(false) : $('onizle').close();
$('onizle-kapat').onclick = onizleGeri; $('degistir').onclick = () => $('onizle').close();
$('onayla').onclick = () => { cancelAnimationFrame(perde); ayracKoy(0); onizleDurum(true); $('paylas').focus({ preventScroll: true }); };
$('yeni').onclick = () => { // önceki müşterinin eli ve seçimleri ekrandan kalkar
  tasinan = null; bakilan = []; secim = null; onceki = false; sekil = { bicim: 'dogal', uzunluk: 'orta' }; sekme = 'renk'; kartelaSecili = kartela[0];
  $('onizle').close(); ornegiAc().catch(console.error); cekimiAc();
};
new ResizeObserver(() => { if ($('onizle').open) onizleCiz(); }).observe($('onizle-sahne'));

function randevuyuKur() {
  const no = String(studyo.whatsapp || '').replace(/\D/g, ''), a = $('randevu');
  a.hidden = !no; if (!no) return;
  a.href = `https://wa.me/${no}?text=${encodeURIComponent('Merhaba, uygulamada denediğim tırnak için randevu almak istiyorum:\n' + tarif().map(t => `${t.kim}: ${t.renkYazi}. ${t.sekilYazi}`).join('\n'))}`;
}

async function kartGorseli() {
  // Kartta asıl bakılan tırnaklardır: boş zemin ve bilek kırpılır, el biraz altından görünür.
  const [a0, b0, a1, b1] = tirnakKutusu(tirnaklar.filter(t => !t.gizli), 1.7), en = Math.min(foto.width, Math.max(a1 - a0, (b1 - b0) * .8)), boy = Math.min(foto.height, Math.max((b1 - b0) * 1.12, en));
  const kx = Math.min(foto.width - en, Math.max(0, (a0 + a1 - en) / 2)), ky = Math.min(foto.height - boy, Math.max(0, b0));
  const T = tarif(), W = Math.round(Math.min(1600, Math.max(1080, en))), H = Math.round(W * boy / en), sat = Math.round(W * .15), ust = Math.round(W * .1), boylar = T.map(r => Math.round(sat * (r.renk.desen ? 1.9 : 1))), t = document.createElement('canvas'); // modelin fotoğrafı ustanın bakabileceği kadar büyük
  t.width = W; t.height = H + ust + boylar.reduce((a, b) => a + b, 0) + Math.round(sat * .25);
  const c = t.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(sonuc, kx, ky, en, boy, 0, 0, W, H);
  c.fillStyle = '#fff'; c.fillRect(0, H, W, t.height); c.fillStyle = '#5c0a1e'; c.fillRect(0, H, W, ust);
  const yaz = (m, x, y, b, kalin, en, hiza = 'left') => { c.textAlign = hiza; do c.font = `${kalin} ${b}px Onest, sans-serif`; while (c.measureText(m).width > en && (b *= .94) > 8); c.fillText(m, x, y); };
  c.textBaseline = 'middle'; c.fillStyle = '#fff'; const kn = W * .04;
  yaz(studyo.ad, kn, H + ust / 2, ust * .42, 700, W * .6); yaz(new Date().toLocaleDateString('tr-TR'), W - kn, H + ust / 2, ust * .34, 400, W * .3, 'right');
  const ornekler = T.map((r, i) => ornekTirnak(r, Math.round(sat * .48), Math.round(boylar[i] - sat * .25))), sutun = Math.max(...ornekler.map(k => k.width)), x = kn * 2 + sutun; let y = H + ust + sat * .125;
  T.forEach((r, i) => {
    c.drawImage(ornekler[i], kn + (sutun - ornekler[i].width) / 2, y + sat * .125); const o = y + boylar[i] / 2;
    c.fillStyle = '#2a0a13'; yaz(r.kim, x, o - sat * .26, sat * .21, 700, W - x - kn); yaz(r.renkYazi, x, o, sat * .19, 400, W - x - kn); c.fillStyle = '#7b5560'; yaz(r.sekilYazi, x, o + sat * .25, sat * .19, 400, W - x - kn); y += boylar[i];
  });
  return new Promise(r => t.toBlob(r, 'image/jpeg', .94));
}
const indirici = window.claude?.use?.('downloads'); // yalnız claude.ai önizlemesinde vardır
$('paylas').onclick = async () => {
  const d = new File([await kartGorseli()], 'hazirlik-karti.jpg', { type: 'image/jpeg' });
  try {
    if (indirici) return void await (await indirici).save({ filename: d.name, data: d });
    if (navigator.canShare?.({ files: [d] })) {
      try { return void await navigator.share({ files: [d] }); }
      catch (h) { if (h.name === 'AbortError') return; } // paylaşmaya izin vermeyen tarayıcı: aşağıda indir
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(d); a.download = d.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    $('onizle-durum').textContent = 'Kart cihazına indirildi.';
  } catch { $('onizle-durum').textContent = 'Kaydedilmedi. İstersen ekran görüntüsü al.'; }
};

/* ---------- başlangıç ---------- */

async function cekimiAc() {
  modeliYukle().catch(() => {}); // müşteri elini yerleştirirken model insin
  let c;
  try { c = await kalipliCek(); } catch (h) { return rehberAc(h.name === 'NotAllowedError'); }
  if (c) await fotoAl(c.kare, c.kare.width, c.kare.height, c.tirnaklar);
}
// Canlı kamera yoksa (izin verilmedi, uygulama içi tarayıcı) aynı kurallar telefonun kendi kamerasıyla çekilen fotoğrafa uygulanır.
function rehberAc(izinYok, ornekEl) {
  cekilen = ornekEl ? modelAc : dosyaAc; $('rehber-baslik').textContent = ornekEl ? 'Modeli böyle çek' : 'Elini böyle çek';
  $('rehber-koy').textContent = ornekEl ? 'Modelin elini düz, açık renk bir zemine koy.' : 'Ojesiz elini düz, açık renk bir zemine koy.';
  const s = $('rehber-el'), W = 380, H = 300;
  s.setAttribute('viewBox', `0 0 ${W} ${H}`); s.innerHTML = kalipCiz(W, H, hedefKur(W, H, 14, 0), true).replaceAll('k-dis', 'r-dis');
  $('rehber-not').textContent = izinYok
    ? 'Kameraya izin verilmediği için canlı kalıp açılamadı. İzin ver ya da bu sayfayı Safari veya Chrome’da aç.'
    : 'Bu ekranda canlı kalıp açılamıyor. Sayfayı Safari veya Chrome’da açarsan uzaklığı ve ışığı uygulama senin için ölçer.';
  $('rehber-cek').textContent = matchMedia('(pointer: coarse)').matches ? 'Kamerayı aç' : 'Fotoğraf seç';
  $('rehber').showModal();
}
let cekilen = dosyaAc; // telefonun kamerasıyla çekilen: müşterinin eli ya da model
$('cek').onclick = cekimiAc;
$('rehber-kapat').onclick = () => $('rehber').close();
$('rehber-cek').onclick = () => { $('rehber').close(); $('dosya-kamera').value = ''; $('dosya-kamera').click(); };
$('dosya-kamera').onchange = e => cekilen(e.target.files[0]);

async function basla() {
  let veri; // stüdyo ekranındaki "Uygulamada dene" bu cihazdaki taslağı açar
  if (location.hash === '#taslak') try { veri = JSON.parse(localStorage.getItem('oje-taslak')); } catch { /* yok */ }
  veri ??= await oku('renkler.json');
  studyo = veri.studyo; kartela = veri.renkler.filter(r => r.stokta !== false);
  $('studyo-ad').textContent = studyo.ad; document.title = `Oje provası, ${studyo.ad}`;
  let son = null; try { son = localStorage.getItem('oje-son'); } catch { /* gizli sekme */ }
  kartelaSecili = kartela.find(r => r.kod === son) ?? kartela[0];
  suzgecKur(); kartelaKur();
  modelleriOku().then(l => { modeller = l.map(modelKur); if (sekme === 'model') arayuz(); });
  await ornegiAc();
}
const oku = async y => { const c = await fetch(y); if (!c.ok) throw new Error(y); return c.json(); };
async function ornegiAc() {
  const no = is, [i, t] = await Promise.all([resimAc('ornek.jpg'), oku('ornek.json')]);
  if (no !== is) return; // müşteri beklemeden fotoğraf çektiyse
  fotoyuKur(i, i.naturalWidth, i.naturalHeight); ornek = true;
  tirnaklar = t.map(q => ({ ...q, x: q.x * foto.width, y: q.y * foto.width, boy: q.boy * foto.width, en: q.en * foto.width, bek: (q.bek ?? q.en) * foto.width, ...secilen(q.parmak) }));
  isigiOlc(); kadrajla(false); boya(); arayuz();
}
new ResizeObserver(() => { if (foto) { if (duzelt != null) { gor = sinirla(gor); ciz(); } else kadrajla(false); } }).observe(sahne);
basla().catch(h => { console.error(h); bildir('Kartela yüklenemedi. Sayfayı yenile.'); });
if ('serviceWorker' in navigator && location.protocol === 'https:' && !window.claude) navigator.serviceWorker.register('sw.js').catch(() => {});
