// Fotoğraftaki tırnakları bulur. Her şey müşterinin cihazında çalışır, fotoğraf hiçbir yere gönderilmez.
// 1) MediaPipe el modeli parmak uçlarını verir. 2) Her uçta, tırnak biçimli bir şablon gerçek tırnak kenarına oturtulur.

export const PARMAKLAR = ['Baş', 'İşaret', 'Orta', 'Yüzük', 'Serçe'];

// Avuç genişliğine göre ortalama tırnak: [genişlik, boy / genişlik]
const OLCU = [[.142, 1.75], [.153, 1.35], [.166, 1.3], [.15, 1.35], [.112, 1.6]];
const UC = [4, 8, 12, 16, 20];

let model = null, ilerleme = () => {};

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
      import('./vendor/mediapipe/vision_bundle.mjs'),
      indir('vendor/mediapipe/wasm/vision_wasm_internal.wasm', 0),
      indir('modeller/hand_landmarker.task', 1),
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
 * @returns {Promise<{eller: Array, tirnaklar: Array}>} eller: { p: 21 nokta, ad, emin }; tırnaklar fotoğraf pikseli cinsinden: x, y, aci, boy, en (yarı ölçüler), kok, uc, guven
 */
export async function tirnaklariBul(foto) {
  const m = await modeliYukle();
  await nefes();
  let sonuc = m.detect(foto);
  // El kadraja çok yakınsa model onu kaçırabiliyor: kenarlara boşluk ekleyip bir kez daha dene.
  let kayma = 0, W = foto.width, H = foto.height;
  if (!sonuc.landmarks.length) {
    kayma = Math.round(Math.max(W, H) * .25);
    const t = document.createElement('canvas');
    t.width = W + 2 * kayma; t.height = H + 2 * kayma;
    const c = t.getContext('2d');
    c.fillStyle = '#888'; c.fillRect(0, 0, t.width, t.height);
    c.drawImage(foto, kayma, kayma);
    sonuc = m.detect(t);
    W = t.width; H = t.height;
  }
  const eller = sonuc.landmarks.map((lm, i) => ({ p: lm.map(q => [q.x * W - kayma, q.y * H - kayma]), ad: sonuc.handedness[i][0].categoryName, emin: sonuc.handedness[i][0].score })), tirnaklar = [];
  for (const [i, e] of eller.entries()) tirnaklar.push(...await elinTirnaklari(foto, e.p, i));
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
      en: OLCU[i][0] * avuc / 2, boy: OLCU[i][0] * OLCU[i][1] * avuc / 2, kok: 2.3, uc: 2.4,
    };
  }).filter(t => t.x > 0 && t.y > 0 && t.x < foto.width && t.y < foto.height && t.en > 3);
}

async function elinTirnaklari(foto, el, elNo) {
  const adaylar = adaylariCikar(foto, el, elNo), ilk = [];
  for (const a of adaylar) { ilk.push(sablonOturt(parcaAl(foto, a), a.boy * BIRIM / (2 * a.en), a.parmak, { deneme: 2 })); await nefes(); }
  // İkinci tur: aynı elin tırnakları oranca birbirine benzer, şüpheli olan ötekilerden ipucu alır.
  const orta = k => { const s = ilk.filter((_, i) => adaylar[i].parmak > 0).map(r => r.v[k]).sort((x, y) => x - y); return s[s.length >> 1]; };
  const ortak = adaylar.length > 3 ? [orta(3), orta(4)] : null, sonuc = [];
  for (const [i, a] of adaylar.entries()) {
    const k = BIRIM / (2 * a.en);
    const r = ortak && a.parmak > 0 ? sablonOturt(ilk[i].lab, a.boy * k, a.parmak, { ortak, basla: [ilk[i].v], deneme: 2 }) : ilk[i];
    const [dx, dy, da, la, lb, uc] = r.v, c = Math.cos(a.aci + Math.PI / 2), s = Math.sin(a.aci + Math.PI / 2);
    sonuc.push({ ...a, x: a.x + (dx * c - dy * s) / k, y: a.y + (dx * s + dy * c) / k, aci: a.aci + da, boy: a.boy * Math.exp(la), en: a.en * Math.exp(lb), uc, guven: r.guven });
    await nefes();
  }
  return sonuc;
}

/* ---------- şablon oturtma ---------- */

const G = 120, Y = 150, BIRIM = 40; // kırpılan parça; beklenen tırnak genişliği 40 piksel

const parcaTuval = () => {
  const t = document.createElement('canvas'); t.width = G; t.height = Y;
  return t.getContext('2d', { willReadFrequently: true });
};
let pc = null;

export function parcaAl(foto, t) {
  pc ??= parcaTuval();
  const k = BIRIM / (2 * t.en);
  pc.setTransform(1, 0, 0, 1, 0, 0);
  pc.fillStyle = '#888'; pc.fillRect(0, 0, G, Y);
  pc.imageSmoothingQuality = 'high';
  pc.translate(G / 2, Y / 2); pc.rotate(-Math.PI / 2 - t.aci); pc.scale(k, k); pc.translate(-t.x, -t.y); // tırnak ucu yukarı baksın
  pc.drawImage(foto, 0, 0);
  return pc.getImageData(0, 0, G, Y).data;
}

// Aşağıdaki sayılar elle işaretlenmiş tırnak fotoğraflarına göre ayarlandı.
export const AYAR = {ortak: 1, dx: [8.2, 6.56, 15, 7.18, 35.6], dy: 8.98, aci: [0.0734, 0.0817], boy: 0.175, en: [0.312, 0.213], ceza: 0.00995, uzun: 0.0243, ucAgir: 2.34, ucK: 5.55, dipAgir: 0.89, sari: 12.2, ic: 0.0394, tenA: 5, tenL: 109, ayir: 23, yabanci: 69.7};

/**
 * Parça içinde en iyi şablonu arar. v = [dx, dy, açı, ln boy, ln en, uç köşeliliği]
 * ortak: aynı elin öbür tırnaklarından öğrenilen [ln boy, ln en]; verilirse tırnaklar birbirine benzemeye zorlanır.
 */
export function sablonOturt(rgba, a0, parmak, { ortak = null, basla = [], deneme = 3 } = {}) {
  const lab = rgba instanceof Float32Array ? rgba : labaCevir(rgba), b0 = BIRIM / 2, bas = parmak === 0;
  const sap = [AYAR.dx[parmak], AYAR.dy, AYAR.aci[bas ? 0 : 1], AYAR.boy, AYAR.en[bas ? 0 : 1]];
  const ten = tenRengi(lab, a0), cekirdek = ortanca(lab, G / 2 - 5, G / 2 + 5, Y / 2 - 6, Y / 2 + 6);
  const enerji = v => {
    let ceza = 0;
    for (let i = 0; i < 5; i++) ceza += (v[i] / sap[i]) ** 2;
    if (ortak) ceza += AYAR.ortak * (((v[3] - ortak[0]) / .16) ** 2 + ((v[4] - ortak[1]) / .12) ** 2);
    return kenarPuani(lab, G / 2 + v[0], Y / 2 + v[1], v[2], a0 * Math.exp(v[3]), b0 * Math.exp(v[4]), 2.3, v[5], ten, cekirdek) + AYAR.uzun * v[3] - AYAR.ceza * ceza;
  };
  const ilkler = [...basla];
  while (ilkler.length < deneme) ilkler.push([0, 0, 0, ortak?.[0] ?? 0, ortak?.[1] ?? 0, 2.4]);
  let enIyi = null, enPuan = -1e9;
  ilkler.forEach((ilk, no) => {
    const rast = rastgele(7 + parmak + 13 * no);
    let iyi = ilk, puan = enerji(iyi);
    for (let tur = 0; tur < 9; tur++) {
      const dar = (no < basla.length ? .5 : 1.3) * .68 ** tur, merkez = iyi;
      for (let n = 0; n < 230; n++) {
        const v = merkez.map((m, i) => i < 5 ? m + sap[i] * dar * normal(rast) : Math.min(4, Math.max(1.9, m + dar * .7 * normal(rast))));
        const e = enerji(v);
        if (e > puan) { puan = e; iyi = v; }
      }
    }
    if (puan > enPuan) { enPuan = puan; enIyi = iyi; }
  });
  return { v: enIyi, puan: enPuan, guven: kenarKaniti(lab, enIyi, a0, b0, ten), lab };
}

// Bulunan çerçeve gerçekten tırnak mı? Yanlarda ve dipte içerisi ile dışarısı arasındaki ortalama renk farkı.
function kenarKaniti(lab, v, a0, b0, ten) {
  const cx = G / 2 + v[0], cy = Y / 2 + v[1], c = Math.cos(v[2]), s = Math.sin(v[2]), a = a0 * Math.exp(v[3]), b = b0 * Math.exp(v[4]);
  const fark = [];
  for (const [cf, sf] of ACI) if (sf > -.5) {
    const f = [0, 0, 0];
    for (const [m, yon] of [[.8, 1], [.7, 1], [1.12, -1], [1.2, -1]]) for (let k = 0; k < 3; k++)
      f[k] += yon / 2 * ornekle(lab, cx + m * (c * cf * b - s * sf * a), cy + m * (s * cf * b + c * sf * a), k);
    fark.push(Math.hypot(.4 * f[0], f[1], f[2]));
  }
  fark.sort((x, y) => x - y);
  return fark[fark.length * .4 | 0];
}

// Parmağın, tırnak dibinin hemen altındaki bölümünden ten rengi (ortanca)
const tenRengi = (lab, a0) => ortanca(lab, G / 2 - 12, G / 2 + 12, Math.round(Y / 2 + a0 * 1.35), Math.min(Y - 4, Math.round(Y / 2 + a0 * 2.6)));
function ortanca(lab, x0, x1, y0, y1) {
  const k = [[], [], []];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) for (let j = 0; j < 3; j++) k[j].push(lab[(y * G + x) * 3 + j]);
  return k.map(a => a.sort((p, q) => p - q)[a.length >> 1]);
}

// Şablonun gerçek tırnağa ne kadar oturduğu. Üç işarete bakar:
//  - Yanlarda ve dipte: dışarısı ten, içerisi tenden daha az sarı (Lab b*). Her ten renginde geçerli en temiz işaret bu.
//  - Eski oje varsa sarılık işe yaramaz, o zaman büyük renk farkı kenar sayılır.
//  - Uçta: dışarısı ten de olabilir arka plan da, yalnız kenarın gücüne bakılır.
const ADIM = 44, ACI = Array.from({ length: ADIM }, (_, i) => { const f = (i + .5) / ADIM * 2 * Math.PI; return [Math.cos(f), Math.sin(f)]; });
const sinirla = (v, a, b) => v < a ? a : v > b ? b : v;
function kenarPuani(lab, cx, cy, da, a, b, nk, nu, ten, cek) {
  const c = Math.cos(da), s = Math.sin(da);
  let top = 0, agir = 0;
  const ic = [0, 0, 0], dis = [0, 0, 0];
  for (const [cf, sf] of ACI) {
    const n = sf < 0 ? nu : nk; // y negatif = uç
    const ux = Math.sign(cf) * Math.abs(cf) ** (2 / n), uy = Math.sign(sf) * Math.abs(sf) ** (2 / n);
    let gx = Math.sign(ux) * Math.abs(ux) ** (n - 1) / b, gy = Math.sign(uy) * Math.abs(uy) ** (n - 1) / a;
    const g = Math.hypot(gx, gy) || 1; gx /= g; gy /= g;
    const px = ux * b, py = uy * a;
    ic.fill(0); dis.fill(0);
    for (const m of [1.4, 3]) for (let k = 0; k < 3; k++) {
      ic[k] += .5 * ornekle(lab, cx + c * (px - m * gx) - s * (py - m * gy), cy + s * (px - m * gx) + c * (py - m * gy), k);
      dis[k] += .5 * ornekle(lab, cx + c * (px + m * gx) - s * (py + m * gy), cy + s * (px + m * gx) + c * (py + m * gy), k);
    }
    const fark = Math.sqrt((.6 * (ic[0] - dis[0])) ** 2 + (ic[1] - dis[1]) ** 2 + (ic[2] - dis[2]) ** 2);
    if (sf < -.6) { top += AYAR.ucAgir * fark / (fark + AYAR.ucK); agir += AYAR.ucAgir; continue; }
    const tenGibi = Math.exp(-.5 * (((dis[0] - ten[0]) / AYAR.tenL) ** 2 + ((dis[1] - ten[1]) / AYAR.tenA) ** 2 + (Math.min(0, dis[2] - ten[2] + 2) / 5) ** 2));
    const sari = sinirla((dis[2] - ic[2]) / AYAR.sari, -.6, 1), oje = sinirla((fark - 14) / 16, 0, 1);
    const w = sf > .35 ? AYAR.dipAgir : 1;
    top += w * (.1 + .9 * tenGibi) * Math.max(sari, oje); agir += w;
  }
  // İçerisi baştan sona "tırnak" mı?
  let dolu = 0, say = 0;
  for (let j = -3; j <= 4; j++) for (let i = -3; i <= 3; i++) {
    const x = i / 4 * b, y = j / 5 * a;
    if ((x / b) ** 2 + (y / a) ** 2 > .85) continue;
    const X = cx + c * x - s * y, Z = cy + s * x + c * y;
    const L = ornekle(lab, X, Z, 0), A = ornekle(lab, X, Z, 1), B = ornekle(lab, X, Z, 2);
    const dT = Math.hypot(.3 * (L - ten[0]), A - ten[1], 1.4 * (B - ten[2])), dC = Math.hypot(.3 * (L - cek[0]), A - cek[1], 1.4 * (B - cek[2]));
    say++;
    if (Math.min(dT, dC) > AYAR.yabanci) dolu += y < -.45 * a ? .4 : -.8; // ne ten ne tırnak: uçta beyaz kısım olabilir, başka yerde arka plandır
    else dolu += sinirla((dT - dC) / AYAR.ayir, -1, 1);
  }
  return top / agir + AYAR.ic * dolu / say;
}

function ornekle(lab, x, y, k) {
  const X = Math.min(G - 1, Math.max(0, x + .5 | 0)), Z = Math.min(Y - 1, Math.max(0, y + .5 | 0));
  return lab[(Z * G + X) * 3 + k];
}

function labaCevir(d) {
  const n = G * Y, ham = new Float32Array(n * 3), out = new Float32Array(n * 3);
  const l = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
  const f = v => v > .008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116;
  for (let i = 0; i < n; i++) {
    const r = l(d[i * 4]), g = l(d[i * 4 + 1]), b = l(d[i * 4 + 2]);
    const x = f((.4124 * r + .3576 * g + .1805 * b) / .9505), y = f(.2126 * r + .7152 * g + .0722 * b), z = f((.0193 * r + .1192 * g + .9505 * b) / 1.089);
    ham[i * 3] = 116 * y - 16; ham[i * 3 + 1] = 500 * (x - y); ham[i * 3 + 2] = 200 * (y - z);
  }
  // 3×3 yumuşatma: deri dokusu ve gren kenar sanılmasın
  for (let y = 0; y < Y; y++) for (let x = 0; x < G; x++) for (let k = 0; k < 3; k++) {
    let t = 0, c = 0;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const X = x + i, Z = y + j;
      if (X >= 0 && X < G && Z >= 0 && Z < Y) { t += ham[(Z * G + X) * 3 + k]; c++; }
    }
    out[(y * G + x) * 3 + k] = t / c;
  }
  return out;
}

export function rastgele(tohum) {
  let a = tohum * 0x9E3779B9 >>> 0;
  return () => { a = a + 0x6D2B79F5 >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const normal = r => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(2 * Math.PI * r());
