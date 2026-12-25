// Ojeyi tırnağa sürer: fotoğraftaki ışık ve gölge korunur, üstüne seçilen rengin bitişi (krem, jel, simli…) eklenir.

export const BITISLER = {
  krem: 'Krem', jel: 'Jel', mat: 'Mat', simli: 'Simli', sedefli: 'Sedefli',
  metalik: 'Metalik', kedi: 'Kedi gözü', french: 'French',
};

const LIN = Float32Array.from({ length: 256 }, (_, v) => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
const srgb = v => v <= 0 ? 0 : v >= 1 ? 255 : 255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055);
const sinirla = (v, a, b) => v < a ? a : v > b ? b : v;
const gecis = (a, b, v) => { v = sinirla((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const hexLin = h => [1, 3, 5].map(i => LIN[parseInt(h.slice(i, i + 2), 16)]);
const parlaklik = c => .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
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

/** Tırnağın kapladığı pikselleri bir kez çözer; renk değişince yalnız boyaTirnak çalışır. */
export function hazirla(ctx, t) {
  const R = 1.05 * Math.hypot(t.boy, t.en) + 4, W = ctx.canvas.width, H = ctx.canvas.height;
  const x0 = Math.max(0, Math.floor(t.x - R)), y0 = Math.max(0, Math.floor(t.y - R));
  const w = Math.min(W, Math.ceil(t.x + R)) - x0, h = Math.min(H, Math.ceil(t.y + R)) - y0;
  if (w < 2 || h < 2) return null;
  const veri = ctx.getImageData(x0, y0, w, h), d = veri.data, c = Math.cos(t.aci), s = Math.sin(t.aci);
  const n = w * h, alfa = new Float32Array(n), P = new Float32Array(n), Q = new Float32Array(n), L = new Float32Array(n);
  const yum = Math.max(.8, t.en * .035);
  // ışık: parlaklığa düzgün bir yüzey oturt (1, p, q, q²) — ay ve beyaz uç gibi renk farkları gölge sanılmasın
  const M = Array.from({ length: 4 }, () => new Float64Array(5)), top = [0, 0, 0]; let say = 0;
  for (let i = 0; i < n; i++) {
    const X = x0 + i % w + .5 - t.x, Z = y0 + (i / w | 0) + .5 - t.y;
    const p = (X * c + Z * s) / t.boy, q = (-X * s + Z * c) / t.en, r = Math.hypot(p, q) / kenarUzakligi(t, Math.atan2(q, p)) || 1e-6;
    P[i] = p; Q[i] = q;
    alfa[i] = sinirla(.5 + (1 - r) * Math.hypot(X, Z) / r / yum, 0, 1);
    const R0 = LIN[d[i * 4]], G0 = LIN[d[i * 4 + 1]], B0 = LIN[d[i * 4 + 2]];
    L[i] = .2126 * R0 + .7152 * G0 + .0722 * B0;
    if (r < .86) {
      top[0] += R0; top[1] += G0; top[2] += B0; say++;
      const f = [1, p, q, q * q], l = Math.min(L[i], .9);
      for (let a = 0; a < 4; a++) { for (let b = 0; b < 4; b++) M[a][b] += f[a] * f[b]; M[a][4] += f[a] * l; }
    }
  }
  if (!say) return null;
  const k = coz(M);
  k[1] *= .4; // boyuna fark çoğunlukla ay, beyaz uç ya da eski ojedir; gölge gibi taşıma
  const ort = top.map(v => v / say), oL = Math.max(.02, parlaklik(ort));
  const golge = new Float32Array(n), parlak = new Float32Array(n);
  for (let i = 0; i < n; i++) if (alfa[i] > 0) {
    const y = k[0] + k[1] * P[i] + k[2] * Q[i] + k[3] * Q[i] * Q[i];
    golge[i] = sinirla(y / oL, .45, 1.6) ** .75;
    // gerçek ışık parlaması; tırnağın beyaz ucu ve ayı parlama sayılmasın
    parlak[i] = Math.max(0, L[i] - y * 1.15 - .03) * gecis(-.8, -.5, P[i]) * (1 - gecis(.2, .5, P[i])) * (1 - gecis(.6, .9, Math.abs(Q[i])));
  }
  return { x0, y0, w, h, veri, alfa, P, Q, golge, parlak, ort, yon: k[2] >= 0 ? 1 : -1, en: t.en, tohum: 1 + t.parmak + 5 * (t.el || 0) };
}

function coz(M) {
  for (let i = 0; i < 4; i++) M[i][i] += 1e-3;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if (j !== i) {
    const f = M[j][i] / M[i][i]; for (let k = i; k < 5; k++) M[j][k] -= f * M[i][k];
  }
  return M.map((r, i) => r[4] / r[i]);
}

/** Elin ışığı: doğal tırnak her tende benzer renktedir, bu yüzden "gri kart" yerine o kullanılır. */
export function isikOlc(hazirlar) {
  // Eski ojeli tırnak ışığı ölçmek için kullanılamaz: doğal tırnakta kırmızı/yeşil oranı dar bir aralıktadır.
  const h = hazirlar.filter(z => z && z.ort[0] / z.ort[1] > 1.02 && z.ort[0] / z.ort[1] < 3 && z.ort[2] / z.ort[1] < 1.5);
  if (!h.length) return [.85, .85, .85];
  const ort = [0, 1, 2].map(k => { const a = h.map(z => z.ort[k]).sort((x, y) => x - y); return a[a.length >> 1]; });
  const REF = [.62, .36, .32], pL = parlaklik(ort) / parlaklik(REF), guc = sinirla(pL, .22, 1.4) ** .55;
  return ort.map((v, k) => guc * sinirla(v / REF[k] / pL, .7, 1.35) ** .45);
}

/** @returns {ImageData} boyanmış parça; tırnak dışı saydam, böylece yan yana tırnaklar birbirini silmez */
export function boyaTirnak(h, renk, isik = [1, 1, 1]) {
  const cikti = new ImageData(h.w, h.h), d = cikti.data;
  const T = hexLin(renk.renk), tL = parlaklik(T), tur = renk.bitis, uc = hexLin(renk.uc || '#ffffff');
  const acik = T.map(v => kar(v, 1, .35)), tane = Math.max(1.3, h.en * .05), q0 = .4 * h.yon;
  const o = [0, 0, 0];
  for (let i = 0; i < h.alfa.length; i++) {
    let a = h.alfa[i]; if (a <= 0) continue;
    const p = h.P[i], q = h.Q[i], aq = Math.abs(q);
    // tırnağın bombesi: kenarlara doğru koyulaşır, dipte ince bir oje kalınlığı
    let g = h.golge[i] * (1.04 - .3 * aq ** 3.5 - .1 * gecis(.55, 1, -p)), kap = 1, cila = .62, dogal = .8, ek = 0;
    o[0] = T[0]; o[1] = T[1]; o[2] = T[2];

    if (tur === 'jel') { kap = .62 + .16 * aq * aq; cila = .8; }
    else if (tur === 'mat') { cila = 0; dogal = .12; ek = .035 * (1 - aq); }
    else if (tur === 'simli') {
      const X = p * h.en * 1.3, Z = q * h.en;
      for (let kat = 0; kat < 2; kat++) {
        const bo = tane * (kat ? .7 : 1.25), cx = Math.floor(X / bo), cy = Math.floor(Z / bo), z = zar(cx, cy, h.tohum + kat * 31);
        const ux = X / bo - cx - .5, uy = Z / bo - cy - .5, nokta = 1 - gecis(.3, .55, Math.hypot(ux, uy));
        const pir = z ** (kat ? 5 : 7) * nokta * (.6 + .9 * Math.exp(-(((q - q0) / .5) ** 2)));
        for (let k = 0; k < 3; k++) o[k] = o[k] * (1 + .5 * (z - .5) * nokta) + acik[k] * pir * 1.1;
      }
      cila = .5;
    } else if (tur === 'sedefli') {
      const f = Math.exp(-(((q - q0 * .6) / .55) ** 2)), z = zar(p * h.en * 1.4, q * h.en * 1.4, h.tohum);
      o[0] = kar(o[0], 1, .3 * f) * (.94 + .12 * z); o[1] = kar(o[1], .95, .27 * f) * (.94 + .12 * z); o[2] = kar(o[2], .98, .29 * f + .03 * aq) * (.94 + .12 * z);
      cila = .45;
    } else if (tur === 'metalik') {
      const b = .42 + 1.15 * Math.exp(-(((q - q0) / .2) ** 2)) + .55 * Math.exp(-(((q + q0 * 1.5) / .16) ** 2)) + .12 * p, z = zar(p * h.en * 2, q * h.en * 2, h.tohum);
      for (let k = 0; k < 3; k++) o[k] = kar(o[k], 1, .12) * b * (.95 + .1 * z);
      cila = .25;
    } else if (tur === 'kedi') {
      const e = q * .8 + p * .55 * h.yon, f = Math.exp(-((e / .2) ** 2)), z = zar(p * h.en * 1.6, q * h.en * 1.6, h.tohum);
      const par = kar(.45, 1, .5 * z + .5 * f);
      for (let k = 0; k < 3; k++) o[k] = o[k] * (.42 + .3 * Math.exp(-((e / .6) ** 2))) + kar(T[k], .85, .4) * f * .85 * par;
      cila = .75;
    } else if (tur === 'french') {
      const b = gecis(-.035, .035, p - (.6 - .42 * q * q));
      for (let k = 0; k < 3; k++) o[k] = kar(o[k], uc[k], b);
      kap = kar(.5, .97, b); cila = .7;
    }

    // Cila: ışığın geldiği yanda uzun, karşı yanda silik bir yansıma + fotoğrafın kendi parlaması
    const boyuna = gecis(-.78, -.45, p) * (1 - gecis(.35, .78, p)), egri = q - q0 * (1 - .12 * p * p);
    const yans = cila * (.5 * Math.exp(-((egri / .1) ** 2)) * boyuna + .1 * Math.exp(-(((q + q0 * 1.35) / .16) ** 2)) * boyuna) * kar(.75, 1, 1 - tL);
    const par = Math.min(.85, yans * Math.min(1.1, h.golge[i]) + dogal * h.parlak[i] * 1.3 + ek);
    for (let k = 0; k < 3; k++) {
      const m = Math.max(0, o[k] * g * isik[k]), v = m + par * Math.min(1, isik[k] * 1.05) * (1 - m * .7), e = LIN[h.veri.data[i * 4 + k]];
      d[i * 4 + k] = srgb(kar(e, v, kap));
    }
    d[i * 4 + 3] = 255 * a;
  }
  return cikti;
}

/** Kartela örneği: aynı boya motoruyla, boş bir takma tırnak üstünde. */
export function kartelaCiz(tuval, renk) {
  const W = tuval.width, H = tuval.height, c = tuval.getContext('2d', { willReadFrequently: true });
  c.clearRect(0, 0, W, H);
  const t = { x: W / 2, y: H / 2, aci: -Math.PI / 2, boy: H / 2 - 1.5, en: W / 2 - 1.5, kok: 3.2, uc: 2.3, parmak: 1 };
  c.fillStyle = '#e9cfc6'; c.fillRect(0, 0, W, H);
  const h = hazirla(c, t);
  c.clearRect(0, 0, W, H); c.putImageData(boyaTirnak({ ...h, yon: -1 }, renk), h.x0, h.y0);
}

let ara = null;
/** Boyanmış parçayı hedef tuvale yerleştirir */
export function yapistir(ctx, h, veri) {
  ara ??= document.createElement('canvas');
  ara.width = h.w; ara.height = h.h;
  ara.getContext('2d').putImageData(veri, 0, 0);
  ctx.drawImage(ara, h.x0, h.y0);
}
