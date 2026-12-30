// Ojeyi tırnağa sürer. Fotoğrafın ışığı, gölgesi, netliği ve kumlanması korunur; tırnak bombeli bir yüzey sayılır ve
// üstüne odanın ışığı (pencere ya da lamba) gerçek ojede olduğu gibi yansıtılır. İstenirse tırnağa şekil ve uzunluk verilir.

export const BITISLER = {
  krem: 'Krem', jel: 'Jel', mat: 'Mat', simli: 'Simli', sedefli: 'Sedefli',
  metalik: 'Metalik', kedi: 'Kedi gözü', french: 'French',
};

export const BICIMLER = { dogal: 'Doğal', oval: 'Oval', kare: 'Kare', badem: 'Badem', balerin: 'Balerin', sivri: 'Sivri' };
export const UZUNLUKLAR = { kisa: 'Kısa', orta: 'Orta', uzun: 'Uzun' };

const LIN = Float32Array.from({ length: 256 }, (_, v) => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
const srgb = v => v <= 0 ? 0 : v >= 1 ? 255 : 255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055);
const sinirla = (v, a, b) => v < a ? a : v > b ? b : v;
const gecis = (a, b, v) => { v = sinirla((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const hexLin = h => [1, 3, 5].map(i => LIN[parseInt(h.slice(i, i + 2), 16)]);
const parlaklik = c => .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
const orta = d => { d.sort((x, y) => x - y); return d[d.length >> 1] ?? 0; };
const kar = (a, b, t) => a + (b - a) * t;
function zar(x, y, t) { // konuma bağlı sabit rastgele sayı, 0–1
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(t, 1274126177);
  h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296;
}

/** Dış hattın f açısındaki uzaklığı; p uca, q yana doğru, tırnağın yarı boyu ve yarı eni 1 sayılır. Ölçülmüş hattı olmayan tırnak (elle eklenen, kartela) yuvarlak köşelidir. */
export function kenarUzakligi(t, f) {
  if (t.kenar) { const n = t.kenar.length, i = (f / (2 * Math.PI) + 1) * n, j = Math.floor(i); return t.kenar[j % n] + (t.kenar[(j + 1) % n] - t.kenar[j % n]) * (i - j); }
  const c = Math.abs(Math.cos(f)), s = Math.abs(Math.sin(f)), u = Math.cos(f) > 0 ? t.uc ?? 2.4 : t.kok ?? 2.3;
  return (c ** u + s ** u) ** (-1 / u);
}

/* ---------- şekil ve uzunluk ---------- */

/** Çokgeni, (0,0)'dan eşit açılarla bakıldığında kenarın uzaklığına çevirir. */
export function yaricaplar(n, kac = 72) {
  return Array.from({ length: kac }, (_, i) => {
    const f = i / kac * 2 * Math.PI, a = Math.cos(f), b = Math.sin(f); let en = 0;
    for (let j = 0; j < n.length; j++) {
      const [x, y] = n[j], [u, v] = n[(j + 1) % n.length], dx = u - x, dy = v - y, k = a * dy - b * dx;
      if (Math.abs(k) < 1e-9) continue;
      const r = (x * dy - y * dx) / k, s = (x * b - y * a) / k;
      if (s >= -1e-6 && s <= 1 + 1e-6 && r > en) en = r;
    }
    return +(en || 1).toFixed(4);
  });
}

// Uca doğru genişlik: u = 0 tırnağın yan duvarı, u = 1 uç
const UCU = {
  oval: u => (1 - u ** 2.5) ** .5,
  kare: u => (1 - .06 * u) * (1 - u ** 11) ** .32,
  badem: u => (1 - u ** 2.05) ** .56,
  balerin: u => (1 - .4 * u ** 1.15) * (1 - u ** 12) ** .32,
  sivri: u => 1 - u ** 1.38,
};
// Tırnağın içe çöken kenarı olmaz: hattı saran en dar dışbükey çokgen alınır.
export function disbukey(n) {
  const s = [...n].sort((a, b) => a[0] - b[0] || a[1] - b[1]), don = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const yari = d => { const k = []; for (const q of d) { while (k.length > 1 && don(k.at(-2), k.at(-1), q) <= 0) k.pop(); k.push(q); } k.pop(); return k; };
  return [...yari(s), ...yari(s.reverse())];
}

const EK = { kisa: .35, orta: .95, uzun: 1.6 }; // doğal uçtan sonra eklenen boy, yarım tırnak genişliği cinsinden

/** Tırnağa istenen şekli verir: dip ve yanlar müşterinin kendi tırnağıdır, yalnız uç değişir ve parmağın yönünde uzar. Doğal tırnak yeni şeklin dışında kalmasın diye gerekirse boy uzatılır. */
export function bicimle(t) {
  const f = UCU[t.bicim]; if (!f) return t;
  const N = 144, n = Array.from({ length: N }, (_, i) => { const a = i / N * 2 * Math.PI, r = kenarUzakligi(t, a); return [r * Math.cos(a) * t.boy, r * Math.sin(a) * t.en]; });
  // Zaten protezli tırnakta boy üst üste binmesin: uzunluk doğal tırnak ucundan sayılır. Eski uç yine de yeni şeklin altında kalır.
  const birim = Math.max(t.en, t.bek ?? 0), dip = Math.min(...n.map(k => k[0])), dogal = Math.min(Math.max(...n.map(k => k[0])) - dip, 3.4 * birim), ps = dip + .7 * dogal;
  const yan = n.filter(k => Math.abs(k[0] - ps) < .08 * t.boy).map(k => k[1]);
  const q0 = Math.min(...yan), q1 = Math.max(...yan), qm = (q0 + q1) / 2, w = (q1 - q0) / 2, parmak = Math.tan((t.parmakAci ?? t.aci) - t.aci), ust = n.filter(k => k[0] > ps);
  const L0 = .3 * dogal + ((EK[t.uzunluk] ?? EK.orta) + (t.bicim === 'sivri' ? .4 : 0)) * birim; // sivri uç boydan yer: aynı uzunlukta görünsün diye biraz daha uzun
  // Eski uç yeni şeklin altında kalmalı. Bir köşe sığmıyorsa önce uç biraz çevrilir, sonra boy uzatılır; ikisi de sınırlıdır, tek köşe yüzünden tırnak upuzun olmaz.
  const uy = t.parmak ? .85 : .35; // baş parmak yandan durur: ucu parmaktan çok tırnağın kendi yönüne uyar
  let L = L0, kay = uy * parmak, enAz = Infinity;
  for (const e of [uy, uy - .3, uy - .6, uy - .9]) {
    const y = e * parmak; let i = 0, tas = 0;
    for (; i < 13; i++) { const l = L0 + .08 * i * birim; tas = Math.max(0, ...ust.map(([a, b]) => Math.abs(b - qm - y * (a - ps)) - w * f(Math.min(1, (a - ps) / l)) - .04 * t.en)); if (!tas) break; }
    const bedel = i + (uy - e) * 5 + 40 * tas / t.en; if (bedel < enAz) { enAz = bedel; kay = y; L = L0 + .08 * Math.min(i, 12) * birim; }
  }
  const k = n.filter(k => k[0] <= ps);
  // dip yarısı müşterinin tırnağı (açı sırası: soldan dibe, sağa), sonra yeni uç. Dışbükey örtü: gövde ile uç tek çizgi olur, birleştiği yerde basamak kalmaz.
  k.sort((a, b) => Math.atan2(a[1], a[0] - ps) - Math.atan2(b[1], b[0] - ps));
  const alt = [...k.filter(z => z[1] >= 0).sort((a, b) => b[0] - a[0]), ...k.filter(z => z[1] < 0).sort((a, b) => a[0] - b[0])], yeni = [];
  for (let i = 0; i <= 40; i++) { const u = 1 - (1 - i / 40) ** 2; yeni.push([ps + L * u, qm + kay * L * u - w * f(u)]); }
  for (let i = 39; i >= 0; i--) { const u = 1 - (1 - i / 40) ** 2; yeni.push([ps + L * u, qm + kay * L * u + w * f(u)]); }
  const hepsi = disbukey([...alt, ...yeni]), P = hepsi.map(z => z[0]), Q = hepsi.map(z => z[1]), p0 = Math.min(...P), p1 = Math.max(...P), a0 = Math.min(...Q), a1 = Math.max(...Q);
  const pm = (p0 + p1) / 2, om = (a0 + a1) / 2, boy = (p1 - p0) / 2, en = (a1 - a0) / 2, c = Math.cos(t.aci), s = Math.sin(t.aci);
  return { ...t, boy, en, x: t.x + pm * c - om * s, y: t.y + pm * s + om * c, kenar: yaricaplar(hepsi.map(([p, q]) => [(p - pm) / boy, (q - om) / en]), 120) };
}

/* ---------- boyama ---------- */

/* Işık, doğal tırnağın renginden ölçülür. Tırnakta eski oje varsa bu yanıltır (siyah ojeli tırnak "karanlık" sanılır);
   o zaman tırnağın ojesiz rengi dibindeki deriden tahmin edilir. Katsayılar 18 elin 72 doğal tırnağından çıkarıldı. */
export function tirnakIsigi(ort, ten, orn = ort) {
  if (!(ten[1] > .002)) return { isik: ort, dogal: 1 };
  const ln = (a, b) => Math.log(Math.max(a, 1e-3) / Math.max(b, 1e-3)), l = ln(parlaklik(ten), 1), rg = ln(ten[0], ten[1]), bg = ln(ten[2], ten[1]);
  const T = [-.503 + .311 * l - .372 * rg - .015 * bg, .083 + .013 * l + .675 * rg - .18 * bg, .191 + .056 * l - .071 * rg + .462 * bg];
  const O = [ln(parlaklik(ort), 1), ln(ort[0], ort[1]), ln(ort[2], ort[1])], N = [ln(parlaklik(orn), 1), ln(orn[0], orn[1]), ln(orn[2], orn[1])], S = [1.25, .75, .6];
  const dogal = Math.exp(-T.reduce((a, v, i) => a + ((N[i] - v) / S[i]) ** 4, 0)), [L, r, b] = T.map((v, i) => kar(v, O[i], dogal)), c = [Math.exp(r), 1, Math.exp(b)], k = Math.exp(L) / parlaklik(c);
  return { isik: c.map(v => v * k), dogal };
}

/** Tırnağın kapladığı pikselleri bir kez çözer; renk değişince yalnız boyaTirnak çalışır. */
// Bir rengin eski oje mi (0), çevre mi (1) olduğunu söyler. Oje parıldar (beyaza karışır), deri ve zemin gölgelenir (koyulaşır); ikisi de kendi tarafında sayılır.
export function ojeAyirici(oje, cevre) {
  const L = c => .3 * c[0] + .6 * c[1] + .1 * c[2], uz = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const S = [...oje].sort((a, b) => L(a) - L(b)), ton = [.08, .3, .55].map(k => S[S.length * k | 0]);
  // türetilen tonlar karşı tarafın gerçek renklerine yaklaşıyorsa kullanılmaz: açık zeminde beyaz ojenin parıltısı zemindir
  const uzakta = (c, A, e = 900) => A.every(a => uz(a, c) > e), taban = cevre.filter(c => uzakta(c, ton));
  const C = taban.concat(taban.flatMap(c => [1.08, .86, .72, .58].map(e => c.map(v => Math.min(255, v * e)))).filter(c => uzakta(c, ton)));
  const O = ton.concat(ton.flatMap(c => [.07, .14, .21, .28].map(e => c.map(v => v + e * (255 - v)))).filter(c => uzakta(c, taban, 400)));
  if (!C.length) return null;
  const en = (c, A) => { let m = 1e9; for (const o of A) { const v = uz(c, o); if (v < m) m = v; } return Math.sqrt(m); };
  return c => { const a = en(c, O), b = en(c, C); return a / (a + b + 1e-6); };
}
// Eski ojenin tırnak hattından taşan ince izi: rengi, dışa doğru rastlanan ilk ojesiz noktadan alınır. Dönüş: piksel başına [r, g, b, ağırlık].
function eskiIz(d, w, h, oje, ten, en, ic, x0, y0) {
  const D = .07 * en + 1.5, cevre = [...ten], N = w * h, renk = i => [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]];
  for (let i = 0, k = 0; i < N; i++) if (ic[i] < -.32 * en && ic[i] > -.42 * en && k++ % 97 === 0) cevre.push(renk(i));
  const ayir = ojeAyirici(oje, cevre); if (!ayir) return null;
  const iz = new Float32Array(N * 4), pay = new Float32Array(N).fill(-1), bak = i => pay[i] < 0 ? pay[i] = ayir(renk(i)) : pay[i];
  for (let i = 0; i < N; i++) {
    if (ic[i] > 2 || ic[i] < -D) continue;
    const g = 1 - gecis(.5, .75, bak(i)); if (g < .02) continue;
    const X = i % w, Y = i / w | 0, ux = X - x0, uy = Y - y0, r = Math.hypot(ux, uy) || 1;
    for (let e = 1; e < 3 * D; e++) {
      const x = Math.round(X + ux / r * e), y = Math.round(Y + uy / r * e); if (x < 0 || y < 0 || x >= w || y >= h) break;
      const j = y * w + x; if (bak(j) < .8) continue;
      for (let k = 0; k < 3; k++) iz[i * 4 + k] = LIN[d[j * 4 + k]];
      iz[i * 4 + 3] = g * gecis(-D, -.8 * D, ic[i]); break;
    }
  }
  // piksel piksel seçilen renkler kenarda tırtık bırakmasın
  const son = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    if (ic[i] > 3 || ic[i] < -D - 1) continue;
    const x = i % w, y = i / w | 0, T = [0, 0, 0]; let A = 0, say = 0;
    for (let b = -2; b < 3; b++) for (let a = -2; a < 3; a++) { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = (Y * w + X) * 4, g = iz[j + 3]; say++; A += g; for (let k = 0; k < 3; k++) T[k] += iz[j + k] * g; }
    if (A > 0) { for (let k = 0; k < 3; k++) son[i * 4 + k] = T[k] / A; son[i * 4 + 3] = Math.max(iz[i * 4 + 3], .9 * A / say); }
  }
  return son;
}
export function hazirla(ctx, t) {
  const y = bicimle(t), ekli = y !== t;
  const R = 1.05 * Math.hypot(y.boy, y.en) + .5 * y.en + 4, W = ctx.canvas.width, H = ctx.canvas.height;
  const x0 = Math.max(0, Math.floor(y.x - R)), y0 = Math.max(0, Math.floor(y.y - R));
  const w = Math.min(W, Math.ceil(y.x + R)) - x0, h = Math.min(H, Math.ceil(y.y + R)) - y0;
  if (w < 2 || h < 2) return null;
  const veri = ctx.getImageData(x0, y0, w, h), d = veri.data, c = Math.cos(t.aci), s = Math.sin(t.aci), n = w * h;
  const diz = () => new Float32Array(n), uzak = diz(), P = diz(), Q = diz(), DP = diz(), DQ = diz(), ic = diz(), L = diz();
  const uzaklik = (k, p, q) => { const r = Math.hypot(p / k.boy, q / k.en) || 1e-6; return (kenarUzakligi(k, Math.atan2(q / k.en, p / k.boy)) / r - 1) * Math.hypot(p, q); }; // kenara uzaklık, içeride artı
  // ışık: parlaklığa düzgün bir yüzey oturt (1, p, q, q²) — ay ve beyaz uç gibi renk farkları gölge sanılmasın
  const M = Array.from({ length: 4 }, () => new Float64Array(5)), top = [0, 0, 0], ten = [[], [], []], govde = [[], [], []], sol = [], sag = []; let say = 0;
  for (let i = 0; i < n; i++) {
    const X = x0 + i % w + .5, Z = y0 + (i / w | 0) + .5, a = (X - t.x) * c + (Z - t.y) * s, b = -(X - t.x) * s + (Z - t.y) * c;
    DP[i] = a / t.boy; DQ[i] = b / t.en; ic[i] = uzaklik(t, a, b);
    if (ekli) { const e = (X - y.x) * c + (Z - y.y) * s, g = -(X - y.x) * s + (Z - y.y) * c; P[i] = e / y.boy; Q[i] = g / y.en; uzak[i] = uzaklik(y, e, g); }
    else { P[i] = DP[i]; Q[i] = DQ[i]; uzak[i] = ic[i]; }
    const R0 = LIN[d[i * 4]], G0 = LIN[d[i * 4 + 1]], B0 = LIN[d[i * 4 + 2]];
    L[i] = .2126 * R0 + .7152 * G0 + .0722 * B0;
    if (DP[i] < -1.2 && DP[i] > -1.65 && Math.abs(DQ[i]) < .75) { ten[0].push(R0); ten[1].push(G0); ten[2].push(B0); if (DQ[i] < -.3) sol.push(G0); else if (DQ[i] > .3) sag.push(G0); } // tırnak dibindeki deri
    if (ic[i] > .12 * t.en) {
      top[0] += R0; top[1] += G0; top[2] += B0; if (say++ % 5 === 0) { govde[0].push(R0); govde[1].push(G0); govde[2].push(B0); }
      const f = [1, DP[i], DQ[i], DQ[i] ** 2], l = Math.min(L[i], .9);
      for (let u = 0; u < 4; u++) { for (let v = 0; v < 4; v++) M[u][v] += f[u] * f[v]; M[u][4] += f[u] * l; }
    }
  }
  if (!say) return null;
  const k = coz(M);
  const ort = top.map(v => v / say), oL = Math.max(.02, parlaklik(ort)), { isik, dogal } = tirnakIsigi(ort, ten.map(orta), govde.map(orta)); // ortanca: ojenin beyaz yansıması rengini saklamasın
  const a = orta(sol), b = orta(sag), tenEgim = a + b > 0 ? 1.5 * (b - a) / (a + b) : 0, egim = sinirla(kar(tenEgim, k[2] / oL, dogal), -.5, .5);
  k[0] = kar(oL, k[0], dogal); k[1] *= dogal; k[2] = egim * oL; k[3] *= dogal; // eski ojenin parıltısı gölge değildir
  k[1] *= .4; // boyuna fark çoğunlukla ay, beyaz uç ya da eski ojedir; gölge gibi taşıma
  const golge = diz();
  for (let i = 0; i < n; i++) { const z = Math.log(Math.max(.05, (k[0] + k[1] * sinirla(DP[i], -1, 1.1) + k[2] * sinirla(DQ[i], -1, 1) + k[3] * Math.min(1, DQ[i] ** 2)) / oL)); golge[i] = Math.exp(.4 * Math.tanh(.75 * z / .4)); } // yumuşak sınır: keskin kesilirse tırnakta basamak görünür
  if (ekli) for (let i = 0; i < n; i++) golge[i] = kar(golge[i], 1, .6 * gecis(.7, 1.8, DP[i])); // uzatılan bölümün kendi gölgesi yok
  const { bulanik, kum } = dokuOlc(d, L, ic, w, h, t.en), iz = dogal < .5 ? eskiIz(d, w, h, govde[0].map((v, i) => [srgb(v), srgb(govde[1][i]), srgb(govde[2][i])]), Array.from({ length: Math.min(14, ten[0].length) }, (_, i, j = ten[0].length * (i + .5) / 14 | 0) => ten.map(L => srgb(L[j]))), t.en, ic, t.x - x0, t.y - y0) : null;
  return { tuval: ctx.canvas, gorunum: y, x0, y0, w, h, veri, uzak, P, Q, DP, DQ, ic, golge, iz, ort, ekli, bulanik, kum, isik, dogal, ten: ten.map(orta), egim: sinirla(egim, -1, 1), c, s, boy: y.boy, en: y.en, yan: t.yan ?? 0, tohum: 1 + t.parmak + 5 * (t.el || 0) };
}

// Fotoğrafın netliği ve kumlanması: oje ondan daha keskin ya da daha temiz durursa yapıştırma gibi görünür.
function dokuOlc(d, L, ic, w, h, en) {
  const e = [], a = [], G = i => d[i * 4 + 1];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    if (ic[i] > .15 * en) a.push(Math.abs(G(i) - (G(i - 1) + G(i + 1) + G(i - w) + G(i + w)) / 4));
    else if (ic[i] > -.6 * en) e.push(Math.hypot(G(i + 1) - G(i - 1), G(i + w) - G(i - w)) / 2);
  }
  e.sort((p, q) => p - q); a.sort((p, q) => p - q);
  const g = []; for (let i = 0; i < d.length; i += 28) g.push(d[i + 1]); g.sort((p, q) => p - q);
  const fark = g[g.length * .97 | 0] - g[g.length * .03 | 0], dik = e[e.length * .995 | 0] || 1;
  return { bulanik: sinirla(.3 * fark / Math.max(1, dik), .5, Math.max(.7, .085 * en)), kum: sinirla(1.3 * (a[a.length >> 1] || 0), 0, 5) };
}

function coz(M) {
  for (let i = 0; i < 4; i++) M[i][i] += 1e-3;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if (j !== i) {
    const f = M[j][i] / M[i][i]; for (let k = i; k < 5; k++) M[j][k] -= f * M[i][k];
  }
  return M.map((r, i) => r[4] / r[i]);
}

const VARSAYILAN = { renk: [1, 1, 1], yon: [-.34, 0] };
// Karenin en parlak yerinin ortalama rengi (lamba gibi noktalar dışında): ışığın gücüne ve tonuna ikinci tanık
function sahneOlc(tuval) {
  const w = 72, h = Math.max(1, Math.round(w * tuval.height / tuval.width)), k = document.createElement('canvas'); k.width = w; k.height = h;
  const c = k.getContext('2d', { willReadFrequently: true }); c.drawImage(tuval, 0, 0, w, h);
  const d = c.getImageData(0, 0, w, h).data, N = Array.from({ length: w * h }, (_, i) => { const v = [LIN[d[i * 4]], LIN[d[i * 4 + 1]], LIN[d[i * 4 + 2]]]; return [parlaklik(v), v]; }).sort((a, b) => a[0] - b[0]);
  const u = N.slice(Math.floor(N.length * .93), Math.max(1, Math.floor(N.length * .98)));
  return [0, 1, 2].map(k => u.reduce((t, v) => t + v[1][k], 0) / u.length + 1e-3);
}
/** Elin ışığı: gücü ve tonu doğal tırnaktan (her tende benzer renktedir) ve karenin en parlak yerinden, yönü tırnakların hangi yanının aydınlık olduğundan. yon: fotoğraf düzleminde ışığa doğru. */
export function isikOlc(hazirlar) {
  const h = hazirlar.filter(Boolean); if (!h.length) return { renk: [.85, .85, .85], yon: VARSAYILAN.yon };
  // Yan ışık: tırnağın enine parlaklık farkı. Belirsizse soldan gelir sayılır.
  let e = orta(h.map(z => z.egim)); if (Math.abs(e) < .03) e = -.03;
  const g = Math.sign(e) * sinirla(.22 + .9 * Math.abs(e), .22, .5), yon = [0, 0]; h.forEach(z => { yon[0] -= z.s * g / h.length; yon[1] += z.c * g / h.length; });
  const ort = [0, 1, 2].map(k => orta(h.map(z => z.isik[k])));
  const REF = [.62, .36, .32], pL = parlaklik(ort) / parlaklik(REF), S = h[0].tuval ? sahneOlc(h[0].tuval) : ort, pS = h[0].tuval ? parlaklik(S) : pL;
  // Hiçbir yüzey üstüne düşen ışıktan parlak olamaz: karenin parlak yeri ışığın alt sınırıdır. Koyu tende tırnak ışığı az gösterir, bu sınır onu düzeltir.
  const E = pS > pL ? Math.min(pS, 1.8 * pL) : pL ** .8 * pS ** .2, guc = sinirla(1.06 * E ** .95, .12, 1.12);
  // Ton: tırnak da parlak yer de aynı yana kayıyorsa ışık renklidir, oje onu neredeyse tam alır; yalnız biri kayıyorsa o tenin ya da zeminin kendi rengidir.
  return { renk: ort.map((v, k) => { const n = Math.log(v / REF[k] / pL), z = Math.log(S[k] / pS), ortak = n * z > 0 ? Math.sign(n) * Math.min(Math.abs(n), Math.abs(z)) : 0; return guc * sinirla(Math.exp(.75 * ortak + .15 * (n - ortak)), .5, 1.45); }), yon };
}

// Yüklenen modelin deseni: (p, q) noktasındaki renk, ışıktan arındırılmış
function desenOku(m, p, q, o) {
  const x = sinirla((q + 1) / 2 * m.U - .5, 0, m.U - 1.001), y = sinirla((p + 1) / 2 * m.V - .5, 0, m.V - 1.001), a = x | 0, b = y | 0, u = x - a, v = y - b, j = (b * m.U + a) * 3, D = m.veri, n = m.U * 3;
  for (let z = 0; z < 3; z++) o[z] = kar(kar(D[j + z], D[j + 3 + z], u), kar(D[j + n + z], D[j + n + 3 + z], u), v) / m.TAM;
}

const DER = Math.PI / 180;
// yumuşak gürültü: yüzey hiçbir zaman kusursuz düz değildir
function dalga(x, y, t) {
  const a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, f = u * u * (3 - 2 * u), g = v * v * (3 - 2 * v);
  return kar(kar(zar(a, b, t), zar(a + 1, b, t), f), kar(zar(a, b + 1, t), zar(a + 1, b + 1, t), f), g) * 2 - 1;
}
// Sim pulu: (x, z) noktasına düşen pulun [örtüsü, parlaklığı]. Her hücrede yeri, boyu ve yatışı rastgele tek pul vardır.
function pul(x, z, bo, t, sik = 1) {
  const cx = Math.floor(x / bo), cy = Math.floor(z / bo); let en = 0, par = 0;
  for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) {
    const X = cx + a, Y = cy + b, r = zar(X, Y, t); if (r > sik) continue;
    const u = x / bo - X - .15 - .7 * zar(X, Y, t + 1), v = z / bo - Y - .15 - .7 * zar(X, Y, t + 2), f = zar(X, Y, t + 3), c = Math.cos(f * 3), s = Math.sin(f * 3);
    const m = Math.max(Math.abs(u * c + v * s), Math.abs(v * c - u * s) * 1.25), o = 1 - gecis(.2 + .24 * f, .32 + .3 * f, m);
    if (o > en) { en = o; par = zar(X, Y, t + 4); }
  }
  return [en, par];
}
const KAPAK = { desen: 0, krem: 1, french: .97, jel: 1, mat: 0, simli: .8, sedefli: .85, metalik: .25, kedi: 1 };
/** @returns {ImageData} boyanmış parça; tırnağın dışı saydam, yalnız ojenin deriye düşen ince gölgesi vardır */
export function boyaTirnak(h, renk, isik = VARSAYILAN) {
  const cikti = new ImageData(h.w, h.h), d = cikti.data, I = isik.renk, tur = renk.bitis;
  const uc = hexLin(renk.uc || '#ffffff'), ham0 = hexLin(renk.renk ?? '#bbbbbb'), aciklik = parlaklik(tur === 'french' ? uc : ham0), kok = Math.sqrt(aciklik);
  // Kat kat sürülen oje, kartelasındaki tek kattan derin ve doygundur; açık renkte bu fark azalır
  const us = 1 + (tur === 'simli' || tur === 'sedefli' || tur === 'metalik' ? 0 : .24 * (1 - .75 * kok)), enCok = Math.max(...ham0, 1e-3), T = ham0.map(v => enCok ** (.5 * (us - 1)) * enCok * (v / enCok) ** us);
  // ışığın tırnağa göre yönü
  const lq = -isik.yon[0] * h.s + isik.yon[1] * h.c, lp = isik.yon[0] * h.c + isik.yon[1] * h.s, yon = lq >= 0 ? 1 : -1;
  // Ojenin üstü odayı yansıtır, altı ışığı emer: ışığa dönük yan ile öbür yan arasındaki fark doğal tırnaktakinden büyüktür. Açık renkte ışık içeride dolaşır, fark azalır.
  const dolas = tur === 'metalik' ? .1 : tur === 'kedi' ? .5 : 1, yanFark = .86 * (1 - .6 * kok) * (1 - .55 * Math.min(1, Math.abs(h.yan))) * dolas, boyFark = .5 * (1 - kok) * dolas, koyu = .2 - .13 * kok, guc = 1 + .2 * aciklik;
  const LB = Math.hypot(lq, lp, 1), ob = Math.max(.5, h.bulanik * .7), kenarPay = .75 * ob + .25, tane = Math.max(1.6, h.en * .078);
  const yq = Math.max(.016, .95 * ob / h.en), yp = Math.max(.02, .5 * ob / h.boy), rim = Math.max(1, .035 * h.en), golgeUz = h.ekli ? .2 * h.en : .05 * h.en, golgeYum = h.ekli ? .22 * h.en : .05 * h.en + ob;
  // parıltının yeri ışığa ve tırnağın dönüklüğüne, boyu ve çatlağı parmağa göre değişir (her tırnak odaya başka açıdan bakar)
  const z1 = zar(h.tohum, 3, 5), z2 = zar(h.tohum, 8, 2), z3 = zar(h.tohum, 5, 9), qc = sinirla(1.02 * lq + .06 * yon * z3 - .6 * h.yan, -.68, .68), bw = (.088 + .04 * z1) * (1 - .45 * qc * qc);
  const pa = -.8 + .16 * z1, pb = .05 + .6 * z2 + .3 * lp, band = (x, a, b, y) => gecis(a - y, a + y, x) * (1 - gecis(b - y, b + y, x)), can = (x, g) => Math.exp(-((x / g) ** 2));
  const o = [0, 0, 0], vL = [0, 0, 0], tenK = tur === 'mat' ? .07 : tur === 'metalik' ? .22 : .12 + .16 * aciklik, cila = KAPAK[tur] ?? 1;
  for (let i = 0; i < h.uzak.length; i++) {
    const u = h.uzak[i], p = h.P[i], q = h.Q[i], a = gecis(-kenarPay, kenarPay, u), sil = h.iz ? h.iz[i * 4 + 3] : 0;
    // ojenin deriye ve zemine düşen gölgesi: ışığın karşı yanına kayar
    let g0 = 0;
    if (a < 1) {
      const kay = u + golgeUz * (q * h.en * lq + p * h.boy * lp) / (Math.hypot(q * h.en, p * h.boy) || 1) * -2.2;
      g0 = u > -3 * golgeYum ? (h.ekli ? .15 * gecis(.1, .7, h.DP[i]) + .06 : .07) * gecis(-1.3 * golgeYum, .8 * golgeYum, kay) : 0;
      if (a <= 0) {
        const A = 1 - (1 - g0) * (1 - sil);
        if (A > .004) { d[i * 4 + 3] = 255 * A; if (sil) for (let k = 0; k < 3; k++) d[i * 4 + k] = srgb(h.iz[i * 4 + k]) * (1 - g0) * sil / A; }
        continue;
      }
    }
    // yüzeyin eğimi: enine bombeli, uca doğru hafif iner; yandan görünen tırnak ekseni etrafında döner
    const aq = Math.min(1, Math.abs(q)), tq = h.yan + 60 * DER * (.62 * q + .38 * q * q * q), tp = (13 * p + 5) * DER;
    const nq = Math.sin(tq) * Math.cos(tp), np = Math.sin(tp), nz = Math.max(.05, Math.cos(tq) * Math.cos(tp));
    const dif = .5 + .5 * Math.max(0, (nq * lq + np * lp + nz) / LB);
    const isiga = q * yon, dal = dalga(1.3 * q + 3, 1.1 * p + 3, h.tohum) + .5 * dalga(3.1 * q + 7, 1.7 * p + 7, h.tohum + 9);
    let g = guc * h.golge[i] * dif * Math.exp(yanFark * (isiga - .1)) * (1 + boyFark * p * p) * (1 + .045 * dal) * (1 - koyu * (.3 + .7 * gecis(.4, -.7, isiga)) * (1 - gecis(0, .16 * h.en, u))), kap = 1, ek = 0, X = p * h.boy, Z = q * h.en;
    // gölgedeki kenarın hemen içinde odanın soluk bir yansıması
    g *= 1 + .16 * can(isiga + .8, .1) * gecis(-.95, -.5, p) * (1 - gecis(.5, .95, p)) * cila;
    o[0] = T[0]; o[1] = T[1]; o[2] = T[2];

    // Parıltı: odanın penceresi bombeli yüzeyde, ışığa yakın kenar boyunca uzanan düz beyaz bir leke olur. Uçları küttür ve eğik kesilir; kimi tırnakta içinden pencerenin çerçevesi geçer, kimisinde yanında ince bir eşi durur
    const kv = 1 - .2 * p * p - .16 * Math.max(0, -p) ** 3, sq = q / kv - qc, yer = (p - pa + (z3 - .5) * 1.6 * sq) / (pb - pa), ic = sinirla(yer, 0, 1), dolgun = Math.max(0, 1 - Math.abs(2 * ic - 1) ** 9) ** .5 * (1 - .4 * ic * z3);
    const sol = -bw * dolgun * (1 + .16 * dalga(2.6 * yer + 2, h.tohum, 4)), sag = bw * dolgun * (1 + .16 * dalga(2.6 * yer + 9, h.tohum, 6));
    const cam = band(yer, 0, 1, .015 + yp / (pb - pa)) * band(sq, sol, sag, yq), cizgiK = Math.max(.007 + .4 * yq, .9 / h.en);
    const cerceve = z2 > .45 ? 1 - gecis(cizgiK * .5, cizgiK * 1.6, Math.abs(sq - bw * (1.5 * z1 - .9 + 2.2 * (z3 - .5) * (yer - .3)))) : 0;
    const es2 = z3 > .55 ? .3 * band(yer, .12, .6 + .3 * z1, .12) * (1 - gecis(.006, Math.max(.012 + yq, 1.3 / h.en), Math.abs(sq + yon * -1.75 * bw))) : 0;
    const pencere = Math.max(cam * (1 - .6 * cerceve) * (.93 + .07 * dalga(3 * yer, h.tohum, 8)), es2);
    const oda = .03 * gecis(.5, .95, isiga) * (1 + .5 * dal), parla = can(sq, .3) * band(p, pa - .1, pb + .1, .3);

    if (tur === 'desen') { // desen kendi parıltısını ve gölgesini fotoğraftan getirir; modelin tırnak hattı müşterininkine gerilir
      const f = Math.atan2(q, p), k = kenarUzakligi(renk.desen, f) / kenarUzakligi(h.gorunum, f); desenOku(renk.desen, p * k, q * k, o); g = 1;
    } else if (tur === 'mat') ek = .012 * can(isiga - .3, .7);
    else if (tur === 'simli') {
      // iri ve ince pullar; ışığı bize çeviren pul az, pencerenin yansıdığı yerde çoktur
      const [e1, r1] = pul(X, Z, tane, h.tohum, .8), [e2, r2] = pul(X, Z, tane * .7, h.tohum + 20), [e3, r3] = pul(X + 3.3, Z + 1.7, tane * .8, h.tohum + 40, .6), es = .87 - .4 * parla;
      const yan1 = e1 * gecis(es - .22, es + .13, r1), yan3 = e3 * gecis(es - .2, es + .1, r3), ince = .5 + .85 * e2 * r2 * r2 + .08 * dal;
      const isil = Math.min(1.4, 1.1 * yan1 + .9 * yan3 + .22 * e1 * r1);
      for (let k = 0; k < 3; k++) o[k] = T[k] * ince * (1 + .5 * parla) + kar(T[k], 1, .62) * isil * (.55 + .9 * parla);
    } else if (tur === 'sedefli') {
      const fz = 2.4 * isiga + .8 * p + .6 * dal, [e, r] = pul(X, Z, tane * .5, h.tohum), [e2, r2] = pul(X, Z, tane * .9, h.tohum + 11, .5); // renk bakış açısıyla pembeden yeşile döner
      for (let k = 0; k < 3; k++) o[k] = T[k] * (.98 + .035 * Math.cos(fz * 1.5 - k * 2.1) + .1 * e * (r - .45)) + (.12 * parla + .3 * e2 * gecis(.86 - .25 * parla, 1, r2)) * kar(T[k], 1, .7);
    } else if (tur === 'metalik') {
      // ayna: eğri yüzey odayı enine sıkıştırır; pencere, duvar ve karanlık köşeler keskin geçişli bantlar olur
      const w = isiga + .07 * dalga(1.6 * p + 4, 2 * q, h.tohum) + .1 * p * p, inceBant = .07 * dalga(4 * w, .6 * p, h.tohum + 3) + .025 * dalga(11 * w, .9 * p, h.tohum + 6), y = Math.max(.035, 1.2 * yq);
      const b = .4 + inceBant + .1 * can(w + .45, .2) - .24 * band(w, -.28 + .1 * z1, -.02 + .08 * z2, .1) - .26 * gecis(.74, .95, w) + .5 * band(w, -.86, -.64, y * 1.6) * gecis(-.9, .1, p) + .95 * band(w, .24 + .08 * p, .58 + .05 * z1, y) * band(p, -.86, .3 + .4 * z2, .14) + .16 * p;
      const v = sinirla(b, .035, 1.25); for (let k = 0; k < 3; k++) o[k] = kar(T[k], 1, .2 + .45 * gecis(.6, 1.1, v)) * v * 1.35;
    } else if (tur === 'kedi') {
      // mıknatıs ışıltıyı bir şeritte toplar: şerit ojenin kendi renginde içten parlar, çevresi neredeyse siyahtır
      const e = isiga * -.75 + p * .5 - .08 * Math.sin(2.4 * p) + .05 * dal, genis2 = can(e, .4), cekirdek = can(e, .15), [t1, r1] = pul(X, Z, tane * .42, h.tohum), [t2, r2] = pul(X, Z, tane * .8, h.tohum + 11, .4);
      const kum2 = .8 + .4 * t1 * r1, m = Math.max(...T, 1e-3);
      for (let k = 0; k < 3; k++) o[k] = T[k] * (.22 + .9 * genis2 * kum2) + (.55 * m ** .55 * (T[k] / m) ** .8 + .035) * cekirdek * kum2 + kar(T[k] / m, 1, .5) * .32 * t2 * gecis(.93, 1, r2) * (.15 + genis2);
    } else if (tur === 'french') { // gülüş çizgisi müşterinin kendi tırnak ucundadır, uzatılan tırnakta da orada kalır
      const b = gecis(-.03, .03, h.DP[i] - (.74 - .52 * h.DQ[i] ** 2));
      for (let k = 0; k < 3; k++) o[k] = kar(o[k], uc[k], b);
      kap = kar(.6, .97, b);
    }

    // oje kalınlığı: yalnız dipte ve ışığa bakan yanda ince parlak çizgi
    const ku = Math.hypot(Z, X) || 1, bak = Math.max(0, (Z * lq - .2 * X) / ku);
    const cizgi = can(u - 1.6 * rim, .4 * rim + .35 * ob) * bak * gecis(.1, -.6, p);
    const par = Math.min(.97, cila * (.96 * pencere + oda + .0012 * parla + .06 * cizgi)) + ek, isi = sinirla(.25 + 1.05 * parlaklik(I), .35, 1);
    const tenVur = tenK * gecis(-.62, -1.02, isiga) * (h.ekli ? 1 - .7 * gecis(.5, .95, h.DP[i]) : 1); // gölgedeki kenara parmağın sıcak rengi vurur
    // Protez doğal tırnağın beyaz ucunu örter. Eski oje işlemden önce silinir: saydam ojenin altında o değil, ojesiz tırnağın tahmini rengi görünür
    const alt = h.dogal * (h.ekli ? gecis(0, .2 * h.en, h.ic[i]) * gecis(.5, -.2, h.DP[i]) : 1), kum = h.kum * (zar(i % h.w, i / h.w, 7) + zar(i % h.w >> 1, i / h.w >> 1, 9) - 1) * 1.3, A = 1 - (1 - a) * (1 - g0) * (1 - sil);
    const enb = Math.max(o[0], o[1], o[2], 1e-3), govde = tur !== 'simli' && tur !== 'metalik' && tur !== 'desen';
    for (let k = 0; k < 3; k++) {
      const ham = Math.min(1.3, Math.max(0, o[k])) * g * (govde ? Math.min(1.15, g) ** (.28 * (1 - o[k] / enb)) : 1) * I[k], m = ham > .62 ? .62 + .3 * (1 - Math.exp((.62 - ham) / .3)) : ham, e = kar(h.isik[k] * g / guc, LIN[h.veri.data[i * 4 + k]], alt);
      // jel saydamdır: ışık iki kez içinden geçer, tırnak rengiyle çarpılır; ortada birikir, kenarda incelir
      vL[k] = tur === 'jel' ? kar(e * Math.min(1, T[k] * 1.12) ** (.72 + .22 * (1 - aq * aq) + .08 * dal), m, .42) : kar(e, m, kap);
    }
    for (let k = 0; k < 3; k++) {
      const v = kar(kar(vL[k], h.ten[k] * .55 * h.golge[i], tenVur), isi * (.6 + .4 * I[k] / parlaklik(I)), par);
      d[i * 4 + k] = ((srgb(v) + kum) * a + (sil ? srgb(h.iz[i * 4 + k]) * (1 - a) * (1 - g0) * sil : 0)) / A;
    }
    d[i * 4 + 3] = 255 * A;
  }
  return cikti;
}

const KARTELA_ISIGI = { renk: [1, 1, 1], yon: [-.3, 0] };
/** Kartela örneği: aynı boya motoruyla, boş bir takma tırnak üstünde. bicim verilirse tırnağın şekli de gösterilir. */
export function kartelaCiz(tuval, renk, bicim, uzunluk) {
  const W = tuval.width, H = tuval.height, c = tuval.getContext('2d', { willReadFrequently: true });
  let t = { x: W / 2, y: H / 2, aci: -Math.PI / 2, boy: H / 2 - 1.5, en: W / 2 - 1.5, kok: 3.2, uc: 2.3, parmak: 1 };
  if (BICIMLER[bicim]) {
    t = { ...t, en: 40, boy: 48, bicim, uzunluk };
    const y = bicimle(t), k = Math.min((W / 2 - 1.5) / y.en, (H / 2 - 1.5) / y.boy); t.en *= k; t.boy *= k; t.y = H / 2 + k * (t.y - y.y);
  }
  c.fillStyle = '#e9cfc6'; c.fillRect(0, 0, W, H);
  const h = hazirla(c, t);
  c.clearRect(0, 0, W, H); yapistir(c, { ...h }, boyaTirnak({ ...h, golge: h.golge.fill(1), bulanik: .6, kum: 0 }, renk, KARTELA_ISIGI));
}

let ara = null;
/** Boyanmış parçayı hedef tuvale yerleştirir */
export function yapistir(ctx, h, veri) {
  ara ??= document.createElement('canvas');
  ara.width = h.w; ara.height = h.h;
  ara.getContext('2d').putImageData(veri, 0, 0);
  ctx.drawImage(ara, h.x0, h.y0);
}
