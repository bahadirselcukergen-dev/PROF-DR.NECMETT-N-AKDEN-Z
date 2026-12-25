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
  return { gorunum: y, x0, y0, w, h, veri, uzak, P, Q, DP, DQ, ic, golge, iz, ort, ekli, bulanik, kum, isik, dogal, egim: sinirla(egim, -1, 1), c, s, boy: y.boy, en: y.en, yan: t.yan ?? 0, tohum: 1 + t.parmak + 5 * (t.el || 0) };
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
/** Elin ışığı: rengi doğal tırnaktan (her tende benzer renktedir), yönü tırnakların hangi yanının aydınlık olduğundan. yon: fotoğraf düzleminde ışığa doğru. */
export function isikOlc(hazirlar) {
  const h = hazirlar.filter(Boolean); if (!h.length) return { renk: [.85, .85, .85], yon: VARSAYILAN.yon };
  // Yan ışık: tırnağın enine parlaklık farkı. Belirsizse soldan gelir sayılır.
  let e = orta(h.map(z => z.egim)); if (Math.abs(e) < .03) e = -.03;
  const g = Math.sign(e) * sinirla(.22 + .9 * Math.abs(e), .22, .5), yon = [0, 0]; h.forEach(z => { yon[0] -= z.s * g / h.length; yon[1] += z.c * g / h.length; });
  const ort = [0, 1, 2].map(k => orta(h.map(z => z.isik[k])));
  const REF = [.62, .36, .32], pL = parlaklik(ort) / parlaklik(REF), guc = sinirla(pL, .22, 1.4) ** .55, ton = .15 + .25 * orta(h.map(z => z.dogal)); // deriden tahmin edilen renk tonuna daha az güvenilir
  return { renk: ort.map((v, k) => guc * sinirla(v / REF[k] / pL, .7, 1.35) ** ton), yon };
}

const DER = Math.PI / 180;
/** @returns {ImageData} boyanmış parça; tırnağın dışı saydam, yalnız ojenin deriye düşen ince gölgesi vardır */
export function boyaTirnak(h, renk, isik = VARSAYILAN) {
  const cikti = new ImageData(h.w, h.h), d = cikti.data, I = isik.renk;
  const T = hexLin(renk.renk), tur = renk.bitis, uc = hexLin(renk.uc || '#ffffff'), acik = T.map(v => kar(v, 1, .35)), tane = Math.max(1.3, h.en * .05);
  // ışığın tırnağa göre yönü
  const lq = -isik.yon[0] * h.s + isik.yon[1] * h.c, lp = isik.yon[0] * h.c + isik.yon[1] * h.s, yon = lq >= 0 ? 1 : -1, q0 = .4 * yon;
  const koyu = .25 - .09 * parlaklik(tur === 'french' ? uc : T); // kenar koyulaşması; açık renkte ışık içeride dolaşır, az koyulaşır
  const LB = Math.hypot(lq, lp, 1), ob = h.bulanik, kenarPay = .75 * ob + .25;
  const yq = Math.max(.02, 1.3 * ob / h.en), yp = Math.max(.02, .5 * ob / h.boy), rim = Math.max(1, .035 * h.en), golgeUz = h.ekli ? .2 * h.en : .05 * h.en, golgeYum = h.ekli ? .22 * h.en : .05 * h.en + ob;
  // yansıma bandı: yeri ışığa ve tırnağın dönüklüğüne, boyu ve çıtası parmağa göre değişir (her tırnak odaya başka açıdan bakar)
  const qc = sinirla(lq - .75 * h.yan, -.66, .66), bw = .115 * (1 - .5 * qc * qc), z1 = zar(h.tohum, 3, 5), z2 = zar(h.tohum, 8, 2);
  const pa = -.84 + .1 * z1, pb = .1 + .42 * z2 + .3 * lp, bol = (z1 - .5) * 1.1, band = (x, a, b, y) => gecis(a - y, a + y, x) * (1 - gecis(b - y, b + y, x));
  const o = [0, 0, 0];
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
    let g = h.golge[i] * dif * (1 - koyu * (1 - gecis(0, .18 * h.en, u))), kap = 1, cila = .95, ek = 0;
    o[0] = T[0]; o[1] = T[1]; o[2] = T[2];

    if (tur === 'jel') { kap = .8 + .12 * aq * aq; cila = 1; }
    else if (tur === 'mat') { cila = 0; ek = .05 * Math.exp(-(((q - q0) / .5) ** 2)); }
    else if (tur === 'simli') {
      const X = p * h.boy, Z = q * h.en;
      for (let kat = 0; kat < 2; kat++) {
        const bo = tane * (kat ? .7 : 1.25), cx = Math.floor(X / bo), cy = Math.floor(Z / bo), z = zar(cx, cy, h.tohum + kat * 31);
        const ux = X / bo - cx - .5, uy = Z / bo - cy - .5, nokta = 1 - gecis(.3, .55, Math.hypot(ux, uy));
        const pir = z ** (kat ? 5 : 7) * nokta * (.6 + .9 * Math.exp(-(((q - q0) / .5) ** 2)));
        for (let k = 0; k < 3; k++) o[k] = o[k] * (1 + .5 * (z - .5) * nokta) + acik[k] * pir * 1.1;
      }
      cila = .75;
    } else if (tur === 'sedefli') {
      const f = Math.exp(-(((q - q0 * .6) / .55) ** 2)), z = zar(p * h.boy, q * h.en, h.tohum);
      const fz = 2.2 * q * yon + .7 * p; // renk bakış açısıyla pembeden yeşile, maviye döner
      for (let k = 0; k < 3; k++) o[k] = kar(o[k] * (.8 + .06 * Math.cos(fz * 1.6 - k * 2.1)), [1, .95, .98][k], .34 * f) * (.95 + .1 * z);
      cila = .7;
    } else if (tur === 'metalik') {
      const b = .42 + 1.15 * Math.exp(-(((q - q0) / .2) ** 2)) + .55 * Math.exp(-(((q + q0 * 1.5) / .16) ** 2)) + .12 * p, z = zar(p * h.boy * 1.5, q * h.en * 2, h.tohum);
      for (let k = 0; k < 3; k++) o[k] = kar(o[k], 1, .12) * b * (.95 + .1 * z);
      cila = .35;
    } else if (tur === 'kedi') {
      const e = q * .8 + p * .55 * yon + .07 * Math.sin(2.4 * p), z = zar(p * h.boy * 1.2, q * h.en * 1.6, h.tohum), uca = 1 - .35 * p * p;
      const f = Math.exp(-((e / .13) ** 2)) * uca, g2 = Math.exp(-((e / .34) ** 2)) * uca; // mıknatısın topladığı ince parlak çizgi ve çevresindeki ışıltı
      for (let k = 0; k < 3; k++) o[k] = o[k] * (.38 + .75 * g2) + (kar(T[k] ** .75, 1, .38) * 1.05 * f + kar(T[k] ** .8, .8, .12) * .42 * g2) * (.74 + .52 * z);
      cila = .95;
    } else if (tur === 'french') { // gülüş çizgisi müşterinin kendi tırnak ucundadır, uzatılan tırnakta da orada kalır
      const b = gecis(-.03, .03, h.DP[i] - (.74 - .52 * h.DQ[i] ** 2));
      for (let k = 0; k < 3; k++) o[k] = kar(o[k], uc[k], b);
      kap = kar(.6, .97, b);
    }

    // Yansıma: odanın penceresi bombeli yüzeyde ince, uzun bir bant olur; tırnağın yanlarıyla birlikte kavislenir. Kenarları fotoğraf kadar nettir.
    const kv = 1 - .2 * p * p - .14 * Math.max(0, -p) ** 3, sq = q / kv - qc, sp = p + .35 * sq * yon + 2.2 * sq * sq;
    const en = bw * (1 - .35 * gecis(pb - .5, pb, sp)), cam = band(sp, pa, pb, .05 + yp) * band(sq, -en, en, yq), cita = band(sq, bw * bol + .05 * (sp - pa) - .013, bw * bol + .05 * (sp - pa) + .013, yq * .7) * gecis(pb - .1, pa + .3, sp);
    const pencere = cam * (1 - .6 * cita) * (.7 + .3 * gecis(pb, pb - .6, sp)) + .2 * band(sq - yon * (bw + .07), -.014, .014, yq) * band(sp, pa + .15, pb - .1, .15);
    const karsi = Math.exp(-(((q / kv + yon * .8 + .5 * h.yan) / .07) ** 2)) * band(p, -.55, .4, .22), genis = Math.exp(-((sq / .4) ** 2)) * band(p, -.9, .7, .35);
    // oje kalınlığı: yalnız dipte ve ışığa bakan yanda ince parlak çizgi
    const ku = Math.hypot(q * h.en, p * h.boy) || 1, bak = Math.max(0, (q * h.en * lq - .2 * p * h.boy) / ku);
    const cizgi = Math.exp(-(((u - 1.6 * rim) / (.4 * rim + .35 * ob)) ** 2)) * bak * gecis(.1, -.6, p);
    const par = Math.min(.97, cila * (.97 * pencere + .055 * karsi + .007 * genis + .07 * cizgi)) + ek, isi = sinirla(parlaklik(I) * 1.3, .8, 1);
    // uzatılan bölümün altında tırnak yok: saydam oje orada fotoğrafın zeminini değil tırnak rengini gösterir
    // Protez doğal tırnağın beyaz ucunu örter. Eski oje işlemden önce silinir: saydam ojenin altında o değil, ojesiz tırnağın tahmini rengi görünür
    const alt = h.dogal * (h.ekli ? gecis(0, .2 * h.en, h.ic[i]) * gecis(.5, -.2, h.DP[i]) : 1), kum = h.kum * (zar(i % h.w, i / h.w, 7) + zar(i % h.w >> 1, i / h.w >> 1, 9) - 1) * 1.3, A = 1 - (1 - a) * (1 - g0) * (1 - sil);
    for (let k = 0; k < 3; k++) {
      const ham = Math.min(.9, Math.max(0, o[k])) * g * I[k], m = ham > .6 ? .6 + .24 * (1 - Math.exp((.6 - ham) / .24)) : ham, e = kar(h.isik[k] * g, LIN[h.veri.data[i * 4 + k]], alt), v = kar(kar(e, m, kap), isi * (.6 + .4 * I[k] / parlaklik(I)), par);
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
