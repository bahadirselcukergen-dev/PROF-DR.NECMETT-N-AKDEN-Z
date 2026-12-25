// Fotoğraftaki tırnakları bulur. Her şey müşterinin cihazında çalışır, fotoğraf hiçbir yere gönderilmez.
// 1) MediaPipe el modeli parmak uçlarını verir. 2) Her uçta küçük bir sinir ağı (tirnak-agi.js) tırnağın gerçek sınırını çizer.
import { agiYukle, agiCalistir, KENAR, CIKIS } from './tirnak-agi.js';
import { yaricaplar } from './boya.js';

export const EN_UZUN = 2400; // fotoğrafın uzun kenarı en çok bu kadar piksel işlenir
export const PARMAKLAR = ['Baş', 'İşaret', 'Orta', 'Yüzük', 'Serçe'];

// Avuç genişliğine göre ortalama tırnak: [genişlik, boy / genişlik]
const OLCU = [[.142, 1.75], [.153, 1.35], [.166, 1.3], [.15, 1.35], [.112, 1.6]];
const UC = [4, 8, 12, 16, 20];

let model = null, ilerleme = () => {}, deneme = 0;

/** El modelini indirir (ilk seferde ~12 MB, sonra tarayıcı saklar). ilerle: 0–1 */
export function modeliYukle(ilerle) {
  if (ilerle) ilerleme = ilerle;
  model ??= (async () => {
    const kok = new URL('.', import.meta.url).href;
    const boyut = [14936533, 7819105], inen = [0, 0];
    const indir = async (yol, i) => {
      const y = await fetch(kok + yol);
      if (!y.ok) throw new Error(yol + ' ' + y.status);
      const parcalar = [], oku = y.body.getReader();
      for (let p; !(p = await oku.read()).done;) {
        parcalar.push(p.value); inen[i] += p.value.length;
        ilerleme(Math.min(1, (inen[0] * .27 + inen[1]) / (boyut[0] * .27 + boyut[1]))); // wasm sıkıştırılmış iner
      }
      return new Blob(parcalar, { type: i ? 'application/octet-stream' : 'application/wasm' });
    };
    const [{ HandLandmarker }, wasm, agirlik] = await Promise.all([
      import('./vendor/mediapipe/vision_bundle.mjs' + (deneme++ ? '?' + deneme : '')), // bkz. agiYukle
      indir('vendor/mediapipe/wasm/vision_wasm_internal.wasm', 0),
      indir('modeller/hand_landmarker.task', 1),
      agiYukle(),
    ]);
    const ayar = {
      baseOptions: { modelAssetBuffer: new Uint8Array(await agirlik.arrayBuffer()), delegate: 'CPU' },
      runningMode: 'IMAGE', numHands: 2, minHandDetectionConfidence: .3, minHandPresenceConfidence: .3,
    };
    const yukleyici = kok + 'vendor/mediapipe/wasm/vision_wasm_internal.js', adres = URL.createObjectURL(wasm);
    try {
      return await HandLandmarker.createFromOptions({ wasmLoaderPath: yukleyici, wasmBinaryPath: adres }, ayar);
    } catch { // blob adresine izin vermeyen tarayıcılar için doğrudan dosyadan
      return await HandLandmarker.createFromOptions({ wasmLoaderPath: yukleyici, wasmBinaryPath: kok + 'vendor/mediapipe/wasm/vision_wasm_internal.wasm' }, ayar);
    } finally { URL.revokeObjectURL(adres); }
  })().catch(h => { model = null; throw h; });
  return model;
}

const nefes = () => new Promise(r => setTimeout(r)); // uzun hesap arasında ekran donmasın

/**
 * Her fotoğrafta tırnaklar baştan aranır; önceki fotoğraftan hiçbir ölçü taşınmaz.
 * @param {HTMLCanvasElement} foto
 * @returns {Promise<{eller: Array, tirnaklar: Array}>} eller: { p: 21 nokta, ad, emin }; tırnaklar fotoğraf pikseli cinsinden: x, y, aci, boy, en (yarı ölçüler), kenar (dış hat), guven, net
 */
export async function tirnaklariBul(foto) {
  const m = await modeliYukle();
  await nefes();
  // Model eli büyük fotoğrafta ya da kadraja çok yakınken kaçırabiliyor; küçük ve çevresi boş bir kopya en güveniliri.
  let sonuc, W, H, k, kayma;
  for (const [uzun, pay] of [[640, .1], [416, .25], [1200, .5]]) {
    const t = document.createElement('canvas'), en = Math.max(foto.width, foto.height);
    k = uzun / (en * (1 + 2 * pay)); kayma = en * pay * k; W = t.width = Math.round(foto.width * k + 2 * kayma); H = t.height = Math.round(foto.height * k + 2 * kayma);
    const c = t.getContext('2d');
    c.fillStyle = '#999'; c.fillRect(0, 0, W, H); c.imageSmoothingQuality = 'high';
    c.drawImage(foto, kayma, kayma, foto.width * k, foto.height * k);
    sonuc = m.detect(t);
    if (sonuc.landmarks.length) break;
    await nefes();
  }
  const eller = sonuc.landmarks.map((lm, i) => ({ p: lm.map(q => [(q.x * W - kayma) / k, (q.y * H - kayma) / k]), ad: sonuc.handedness[i][0].categoryName, emin: sonuc.handedness[i][0].score })), tirnaklar = [];
  const ag = await agiYukle();
  for (const [i, e] of eller.entries()) {
    const esle = isikEsitle(foto, tenOlc(foto, e.p));
    for (const a of adaylariCikar(foto, e.p, i)) {
      let t = tirnagiCiz(ag, foto, a, esle);
      if (!t.net && esle) { const z = tirnagiCiz(ag, foto, a); if (z.net || z.guven > t.guven) t = z; } // eşitleme işe yaramadıysa fotoğrafın kendi haliyle
      tirnaklar.push(t); await nefes();
    }
  }
  return { eller, tirnaklar };
}

export function adaylariCikar(foto, p, elNo) {
  // Avuç genişliği. El yan ya da kıvrıksa avuç dar görünür; o zaman parmak boyu ve el sırtı devreye girer.
  const ara = (i, j) => Math.hypot(p[i][0] - p[j][0], p[i][1] - p[j][1]);
  const zincir = i => ara(i, i + 1) + ara(i + 1, i + 2) + ara(i + 2, i + 3);
  const avuc = Math.max(ara(5, 17), .6 * Math.max(zincir(5), zincir(9), zincir(13)), .58 * ara(0, 9));

  return UC.map((u, i) => {
    const [x, y] = p[u], [ax, ay] = p[u - 1];
    return {
      el: elNo, parmak: i, x, y, aci: Math.atan2(y - ay, x - ax),
      en: OLCU[i][0] * avuc / 2, boy: OLCU[i][0] * OLCU[i][1] * avuc / 2,
    };
  }).filter(t => t.x > 0 && t.y > 0 && t.x < foto.width && t.y < foto.height && t.en > 3);
}

/* ---------- ışığı eşitleme ---------- */

const LIN = Float32Array.from({ length: 256 }, (_, v) => (v / 255) ** 2.2);
const orta = d => d.sort((a, b) => a - b)[d.length >> 1];

/** Tenin rengi: parmak kemiklerinin ve el sırtının ortasından, doğrusal ışıkta. */
export function tenOlc(foto, p) {
  const c = foto.getContext('2d', { willReadFrequently: true }), R = [[], [], []], r = Math.max(2, Math.round(.05 * Math.hypot(p[5][0] - p[17][0], p[5][1] - p[17][1])));
  for (const [a, b] of [[5, 6], [6, 7], [9, 10], [10, 11], [13, 14], [14, 15], [17, 18], [0, 5], [0, 9], [0, 13], [0, 17], [2, 3]]) {
    const x = Math.round((p[a][0] + p[b][0]) / 2) - r, y = Math.round((p[a][1] + p[b][1]) / 2) - r; if (x < 0 || y < 0 || x + 2 * r >= foto.width || y + 2 * r >= foto.height) continue;
    const d = c.getImageData(x, y, 2 * r, 2 * r).data, t = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) t[k] += LIN[d[i + k]];
    t.forEach((v, k) => R[k].push(v * 4 / d.length));
  }
  return R[0].length ? R.map(orta) : null;
}

/** Sarı lamba, loş ya da patlak ışık ağı yanıltmasın diye: ten bilinen renk ve parlaklık aralığına çekilir. Yalnız arama için; müşterinin gördüğü fotoğraf değişmez. */
function isikEsitle(foto, ten) {
  if (!ten) return null;
  // Koyu ten loş ışık sanılmasın: karanlık, tenle birlikte fotoğrafın aydınlık yerleri de koyuysa düzeltilir.
  const kc = document.createElement('canvas'); kc.width = kc.height = 32; const kx = kc.getContext('2d', { willReadFrequently: true }); kx.imageSmoothingQuality = 'high'; kx.drawImage(foto, 0, 0, 32, 32);
  const e = kx.getImageData(0, 0, 32, 32).data, aydin = Array.from({ length: 1024 }, (_, i) => LIN[e[i * 4 + 1]]).sort((a, b) => a - b)[920];
  const [r, g, b] = ten, sin = (v, a, z) => Math.min(z, Math.max(a, v)), kr = sin(r / g, TEN.rg[0], TEN.rg[1]) / (r / g), kb = sin(b / g, TEN.bg[0], TEN.bg[1]) / (b / g), guc = Math.max(1, TEN.g / Math.max(g, .2 * aydin));
  const k = [kr * guc, guc, kb * guc]; if (k.every(v => Math.abs(v - 1) < .02)) return null;
  return k.map(z => Uint8ClampedArray.from(LIN, v => 255 * Math.min(1, v * Math.min(z, 6)) ** (1 / 2.2)));
}
const TEN = { rg: [1.1, 3], bg: [.45, .9], g: .08 };

/* ---------- tırnağın sınırı ---------- */

const ORTA = (CIKIS - 1) / 2, YON = 72; // YON: dış hattın kaç yönde ölçüldüğü
let pc = null;

/** Parmak ucundan kare parça: ortası (x, y), kenarı `alan` tahmini tırnak genişliği, tırnak ucu yukarı. */
export function parcaAl(foto, t, x, y, alan, esle) {
  if (!pc) { const c = document.createElement('canvas'); c.width = c.height = 2 * KENAR; pc = c.getContext('2d', { willReadFrequently: true }); }
  const N = 2 * KENAR, k = N / (alan * 2 * t.en);
  pc.setTransform(1, 0, 0, 1, 0, 0); pc.fillStyle = '#888'; pc.fillRect(0, 0, N, N);
  pc.imageSmoothingQuality = 'high';
  pc.translate(N / 2, N / 2); pc.rotate(-Math.PI / 2 - t.aci); pc.scale(k, k); pc.translate(-x, -y); pc.drawImage(foto, 0, 0);
  const d = pc.getImageData(0, 0, N, N).data, y2 = new Uint8ClampedArray(KENAR * KENAR * 4);
  for (let i = 0; i < KENAR; i++) for (let j = 0; j < KENAR; j++) for (let z = 0; z < 3; z++) { // ikişer ikişer ortala: küçültürken kırıklık olmasın
    const s = (2 * i * N + 2 * j) * 4 + z; const v = (d[s] + d[s + 4] + d[s + 4 * N] + d[s + 4 * N + 4]) / 4; y2[(i * KENAR + j) * 4 + z] = esle ? esle[z][Math.round(v)] : v;
  }
  return y2;
}

/** Puan haritasındaki en büyük tırnak lekesi: ağırlık merkezi, boyutu ve ortalama güveni. */
function leke(o) {
  const el = new Int16Array(o.length); let en = null, no = 0;
  for (let b = 0; b < o.length; b++) if (o[b] > 0 && !el[b]) {
    const yigin = [b], l = { no: ++no, top: 0, n: 0, x: 0, y: 0, p: 0, x0: 99, x1: 0, y0: 99, y1: 0 }; el[b] = no;
    while (yigin.length) {
      const i = yigin.pop(), x = i % CIKIS, y = i / CIKIS | 0;
      l.top += Math.min(4, o[i]); l.n++; l.x += x; l.y += y; l.p += 1 / (1 + Math.exp(-o[i]));
      l.x0 = Math.min(l.x0, x); l.x1 = Math.max(l.x1, x); l.y0 = Math.min(l.y0, y); l.y1 = Math.max(l.y1, y);
      for (const [j, var_] of [[i - 1, x > 0], [i + 1, x < CIKIS - 1], [i - CIKIS, y > 0], [i + CIKIS, y < CIKIS - 1]]) if (var_ && o[j] > 0 && !el[j]) { el[j] = no; yigin.push(j); }
    }
    if (!en || l.top > en.top) en = l;
  }
  return en && { ...en, x: en.x / en.n, y: en.y / en.n, p: en.p / en.n };
}

function ara2(o, x, y) { // haritada iki doğrusal ara değer
  if (x < 0 || y < 0 || x > CIKIS - 1 || y > CIKIS - 1) return -9;
  const i = Math.min(CIKIS - 2, x | 0), j = Math.min(CIKIS - 2, y | 0), a = x - i, b = y - j, k = j * CIKIS + i;
  return (o[k] * (1 - a) + o[k + 1] * a) * (1 - b) + (o[k + CIKIS] * (1 - a) + o[k + CIKIS + 1] * a) * b;
}

function tirnagiCiz(ag, foto, t, esle) {
  const yok = { ...t, kenar: null, guven: 0, net: false };
  // Kaba bakış: geniş parçada tırnağı bul. İnce bakış: tırnağı ortala, yakından çiz.
  let alan = 4, x = t.x, y = t.y, o, l;
  const c = Math.cos(t.aci + Math.PI / 2), s = Math.sin(t.aci + Math.PI / 2);
  for (let tur = 0; tur < 2; tur++) {
    o = agiCalistir(ag, parcaAl(foto, t, x, y, alan, esle)); l = leke(o);
    if (!l || l.n < 12) return yok;
    if (tur) break;
    const b = alan * 2 * t.en / CIKIS, dx = (l.x - ORTA) * b, dy = (l.y - ORTA) * b, boy = Math.max(l.x1 - l.x0, l.y1 - l.y0) / CIKIS * alan;
    x += dx * c - dy * s; y += dx * s + dy * c; alan = Math.min(3.4, Math.max(2.2, 1.75 * boy));
  }
  // Dış hat: merkezden her yöne, puanın sıfırı geçtiği yer
  const r = [];
  for (let i = 0; i < YON; i++) {
    const f = i / YON * 2 * Math.PI, a = Math.cos(f), b = Math.sin(f); let u = 0, once = ara2(o, l.x, l.y), v;
    while ((v = ara2(o, l.x + (u + .25) * a, l.y + (u + .25) * b)) > 0) { u += .25; once = v; }
    r.push(u + .25 * Math.max(0, once) / (Math.max(0, once) - v));
  }
  const kabuk = disbukey(yumusat(r).map((v, i) => [v * Math.cos(i / YON * 2 * Math.PI), v * Math.sin(i / YON * 2 * Math.PI)]));
  const nokta = yaricaplar(kabuk).map((v, i) => [l.x + v * Math.cos(i / YON * 2 * Math.PI) - ORTA, l.y + v * Math.sin(i / YON * 2 * Math.PI) - ORTA]);
  // Tırnağın ekseni: uzun tırnakta kendi ekseni, yuvarlak tırnakta parmağın yönü
  let xx = 0, yy = 0, xy = 0; const mx = nokta.reduce((q, n) => q + n[0], 0) / YON, my = nokta.reduce((q, n) => q + n[1], 0) / YON;
  for (const [a, b] of nokta) { xx += (a - mx) ** 2; yy += (b - my) ** 2; xy += (a - mx) * (b - my); }
  const kok = Math.hypot(xx - yy, 2 * xy), uzunluk = Math.sqrt((xx + yy + kok) / Math.max(1e-6, xx + yy - kok));
  let egim = .5 * Math.atan2(-2 * xy, yy - xx); // yukarı yönden sapma
  egim = Math.max(-.45, Math.min(.45, egim)) * Math.min(1, Math.max(0, (uzunluk - 1.08) / .25));
  // Eksene göre ölçüler: p uca doğru, q sağa doğru
  const eksende = e => nokta.map(([a, b]) => [a * Math.sin(e) - b * Math.cos(e), a * Math.cos(e) + b * Math.sin(e)]);
  // Tırnak kendi eksenine göre bakışımlıdır: iki yanın en çok benzediği eksen seçilir, kalan fark yandan görünmedikçe azaltılır.
  let iyi = null;
  for (let e = -.2; e < .21; e += .025) {
    const n = eksende(egim + e), [k, m] = [0, 1].map(j => { const d = n.map(v => v[j]), a = Math.min(...d), b = Math.max(...d); return [(a + b) / 2, (b - a) / 2]; });
    const r = yaricaplar(n.map(([p, q]) => [(p - k[0]) / k[1], (q - m[0]) / m[1]]));
    const fark = r.reduce((a, v, i) => a + (v - r[(YON - i) % YON]) ** 2, 0) / YON + .012 * e * e;
    if (!iyi || fark < iyi.fark) iyi = { fark, e, r, k, m };
  }
  egim += iyi.e;
  const yanda = Math.min(1, Math.abs(yanaKayma(t, x, y)) / .35), pay = .42 * (1 - .6 * yanda);
  const pq = disbukey(iyi.r.map((v, i) => { const f = i / YON * 2 * Math.PI, z = v + pay * (iyi.r[(YON - i) % YON] - v); return [iyi.k[0] + z * Math.cos(f) * iyi.k[1], iyi.m[0] + z * Math.sin(f) * iyi.m[1]]; }));
  const sinir = k => { const d = pq.map(n => n[k]); return [Math.min(...d), Math.max(...d)]; }, [p0, p1] = sinir(0), [q0, q1] = sinir(1);
  const birim = alan * 2 * t.en / CIKIS, boy = (p1 - p0) / 2, en = (q1 - q0) / 2, pm = (p0 + p1) / 2, qm = (q0 + q1) / 2, aci = t.aci + egim;
  const kenar = yaricaplar(pq.map(([p, q]) => [(p - pm) / boy, (q - qm) / en]));
  const sonuc = { ...t, aci, boy: boy * birim, en: en * birim, kenar, guven: l.p,
    x: x + (pm * Math.cos(aci) - qm * Math.sin(aci)) * birim, y: y + (pm * Math.sin(aci) + qm * Math.cos(aci)) * birim };
  // bek: tırnağın karşıdan beklenen yarı genişliği. parmakAci: uzatılan tırnağın gideceği yön. yan: tırnak parmağın yanına kaymışsa (baş parmak) o kadar dönük demektir, radyan.
  sonuc.bek = t.en; sonuc.parmakAci = t.aci; sonuc.yan = yanaKayma(t, sonuc.x, sonuc.y);
  const oran = sonuc.en / t.en, sapma = Math.hypot(sonuc.x - t.x, sonuc.y - t.y) / t.en;
  sonuc.net = l.p > NET && oran > .4 && oran < 2.2 && sapma < 3 && l.x0 > 0 && l.y0 > 0 && l.x1 < CIKIS - 1 && l.y1 < CIKIS - 1;
  return sonuc;
}
const NET = .9;
const yanaKayma = (t, x, y) => Math.max(-.6, Math.min(.6, (-(x - t.x) * Math.sin(t.aci) + (y - t.y) * Math.cos(t.aci)) / t.en * .8));

// Dış hattın hızlı dalgalarını yavaşça söndürür: köşeler kalır, titreme gider.
function yumusat(r) {
  const n = r.length, y = new Array(n).fill(0);
  for (let d = 0; d <= 12; d++) {
    let a = 0, b = 0; for (let i = 0; i < n; i++) { const f = 2 * Math.PI * d * i / n; a += r[i] * Math.cos(f); b += r[i] * Math.sin(f); }
    const k = (d ? 2 : 1) / n * Math.exp(-((d / 9) ** 4));
    for (let i = 0; i < n; i++) { const f = 2 * Math.PI * d * i / n; y[i] += k * (a * Math.cos(f) + b * Math.sin(f)); }
  }
  return y;
}

// Tırnağın içe çöken kenarı olmaz: hattı saran en dar dışbükey çokgen alınır.
function disbukey(n) {
  const s = [...n].sort((a, b) => a[0] - b[0] || a[1] - b[1]), don = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const yari = d => { const k = []; for (const q of d) { while (k.length > 1 && don(k.at(-2), k.at(-1), q) <= 0) k.pop(); k.push(q); } k.pop(); return k; };
  return [...yari(s), ...yari(s.reverse())];
}
