// Tırnağın sınırını çizen küçük yapay sinir ağı. Parmak ucunun 96×96 parçasını alır, her noktanın tırnak olma olasılığını verir.
// Bu uygulama için eğitildi (modeller/tirnak-2.js, iki ağ, ~850 KB); bağımlılığı yoktur, düz JavaScript ile müşterinin cihazında çalışır.
// modeller/ içindekiler cihazda kalıcı saklanır: ağ yeniden eğitilirse dosya yeni numarayla eklenmeli (tirnak-3.js).

export const KENAR = 96, CIKIS = 48;
// [ad, çekirdek, giren kanal, çıkan kanal, adım] — ağırlık dosyasındaki sıra
const KATMAN = [
  ['e1a', 3, 3, 16, 2], ['e1b', 3, 16, 16, 1], ['e2a', 3, 16, 24, 2], ['e2b', 3, 24, 24, 1], ['e3a', 3, 24, 40, 2], ['e3b', 3, 40, 40, 1],
  ['e4a', 3, 40, 64, 2], ['e4b', 3, 64, 64, 1], ['e4c', 3, 64, 64, 1], ['u3', 1, 64, 40, 1], ['d3', 3, 40, 40, 1], ['u2', 1, 40, 24, 1],
  ['d2', 3, 24, 24, 1], ['u1', 1, 24, 16, 1], ['d1', 3, 16, 16, 1], ['d0', 3, 16, 16, 1], ['son', 1, 16, 1, 1],
];
let ag = null, deneme = 0;

export function agiYukle() {
  // Bazı tarayıcılar yarım kalan modülü aynı adresten bir daha istemez; yeniden denemede adres değişir.
  ag ??= import('./modeller/tirnak-2.js' + (deneme++ ? '?' + deneme : '')).then(m => agiCoz(Uint8Array.from(atob(m.default), h => h.charCodeAt(0)).buffer)).catch(h => { ag = null; throw h; });
  return ag;
}

/** Ağırlıklar 16 bitlik kayan sayı olarak saklanır: her katmanda önce çekirdek [k, k, giren, çıkan], sonra sapma [çıkan]. Dosyada art arda birkaç ağ olabilir, puanlarının ortalaması alınır. */
export function agiCoz(tampon) {
  const h = new Uint16Array(tampon), aglar = []; let o = 0;
  const al = n => { const d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = yarim(h[o++]); return d; };
  while (o < h.length) aglar.push(Object.fromEntries(KATMAN.map(([ad, k, g, c, adim]) => [ad, { k, g, c, adim, w: al(k * k * g * c), b: al(c) }])));
  if (o !== h.length) throw new Error('Tırnak modelinin boyutu tutmuyor');
  return aglar;
}
function yarim(h) {
  const s = h >> 15 ? -1 : 1, e = h >> 10 & 31, m = h & 1023;
  return s * (e ? 2 ** (e - 15) * (1 + m / 1024) : m * 2 ** -24);
}

function evrisim(x, n, { k, g, c, adim, w, b }, relu = true) {
  const N = (n + adim - 1) / adim | 0, y = new Float32Array(N * N * c), r = k >> 1, t = new Float32Array(c);
  for (let i = 0, o = 0; i < N; i++) for (let j = 0; j < N; j++, o += c) {
    t.set(b);
    for (let p = 0; p < k; p++) {
      const Y = i * adim + p - r; if (Y < 0 || Y >= n) continue;
      for (let q = 0; q < k; q++) {
        const X = j * adim + q - r; if (X < 0 || X >= n) continue;
        let u = (p * k + q) * g * c, s = (Y * n + X) * g;
        for (let e = 0; e < g; e++, u += c) { const v = x[s++]; if (v !== 0) for (let z = 0; z < c; z++) t[z] += v * w[u + z]; }
      }
    }
    for (let z = 0; z < c; z++) y[o + z] = relu && t[z] < 0 ? 0 : t[z];
  }
  return y;
}
function buyutTopla(x, n, c, ek) { // iki kat büyüt (en yakın komşu), aynı boydaki önceki katmanı ekle
  const N = 2 * n, y = Float32Array.from(ek);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const s = ((i >> 1) * n + (j >> 1)) * c, o = (i * N + j) * c; for (let z = 0; z < c; z++) y[o + z] += x[s + z]; }
  return y;
}

/** @param {Uint8ClampedArray} rgba 96×96 parça @returns {Float32Array} 48×48 ham puan; 0 = sınır, artı = tırnak */
export function agiCalistir(aglar, rgba) {
  const x = new Float32Array(KENAR * KENAR * 3);
  for (let i = 0, j = 0; i < rgba.length; i += 4) { x[j++] = rgba[i] / 255 - .5; x[j++] = rgba[i + 1] / 255 - .5; x[j++] = rgba[i + 2] / 255 - .5; }
  const y = tekAg(aglar[0], x);
  for (const a of aglar.slice(1)) tekAg(a, x).forEach((v, i) => { y[i] += v; });
  return y.map(v => v / aglar.length);
}
function tekAg(a, x) {
  const e1 = evrisim(evrisim(x, 96, a.e1a), 48, a.e1b), e2 = evrisim(evrisim(e1, 48, a.e2a), 24, a.e2b), e3 = evrisim(evrisim(e2, 24, a.e3a), 12, a.e3b);
  const e4 = evrisim(evrisim(evrisim(e3, 12, a.e4a), 6, a.e4b), 6, a.e4c);
  const d3 = evrisim(buyutTopla(evrisim(e4, 6, a.u3), 6, 40, e3), 12, a.d3), d2 = evrisim(buyutTopla(evrisim(d3, 12, a.u2), 12, 24, e2), 24, a.d2);
  return evrisim(evrisim(evrisim(buyutTopla(evrisim(d2, 24, a.u1), 24, 16, e1), 48, a.d1), 48, a.d0), 48, a.son, false);
}
