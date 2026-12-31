// Müşterinin yüklediği model fotoğrafı: tırnaklar bulunur, her tırnağın deseni ve şekli alınır. Hepsi telefonda olur, fotoğraf hiçbir yere gönderilmez.
import { hazirla, isikOlc, kenarUzakligi, yaricaplar, disbukey, bicimle, ojeAyirici, BICIMLER, UZUNLUKLAR } from './boya.js';
import { tirnaklariBul, yumusat } from './tirnak-bul.js';

const U = 128, V = 192, TAM = 20000; // desenin eni ve boyu; ışığı düzeltilmiş değer 16 bitte saklanır
const LIN = Float32Array.from({ length: 256 }, (_, v) => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
const sinirla = (v, a, b) => v < a ? a : v > b ? b : v, kar = (a, b, t) => a + (b - a) * t;
const orta = d => [...d].sort((a, b) => a - b)[d.length >> 1];

/** Fotoğraftaki modelin tırnakları, kenarlarına oturtulmuş. El tanınmazsa boş döner; o zaman müşteri tırnakları kendi gösterir (goster.js). */
export async function modelBul(foto) {
  const { tirnaklar } = await tirnaklariBul(foto, false), el = new Map();
  // Bükülü elde saklı baş parmak komşusunun tırnağına oturabilir: aynı tırnak iki kez sayılmaz, parmağınki kalır.
  for (const t of [...tirnaklar].sort((a, b) => !a.parmak - !b.parmak || b.guven - a.guven)) if (t.net && !(el.get(t.el) ?? []).some(k => Math.hypot(k.x - t.x, k.y - t.y) < .9 * Math.max(k.en, t.en))) el.set(t.el, [...el.get(t.el) ?? [], t]);
  // iki el varsa tırnakları daha çok ve daha büyük görünen alınır
  const puan = g => g.length + g.reduce((a, t) => a + t.en, 0) / g.length / 1e4, g = [...el.values()].sort((a, b) => puan(b) - puan(a))[0];
  return g ? boyuTamamla(g).map(t => kenarOturt(foto, t)) : [];
}
/** Bulunan tırnaklardan model: her tırnağın deseni ve ortak şekil. kucuk: tırnaklar fotoğrafta çok az piksel kaplıyor, desen bulanık çıkar. */
export function modelYap(foto, t) {
  const c = foto.getContext('2d', { willReadFrequently: true }), isik = isikOlc(t.map(t => hazirla(c, t)));
  return { ...sekilBul(t), desenler: t.map(t => ({ parmak: t.parmak, ...desenAl(c, t, isik) })), kutu: kutula(t, foto), kucuk: orta(t.map(t => t.en)) < 17 };
}

/** Müşterinin parmağına düşen desen: aynı parmak, o görünmüyorsa en yakın komşusu. Baş parmak ancak başka seçenek yoksa örnek alınır. */
export const parmaginDeseni = (m, parmak) => m.desenler.reduce((iyi, d) => { const u = Math.abs(d.parmak - parmak) + (d.parmak ? 0 : .5); return d.parmak === parmak ? { u: -1, d } : u < iyi.u ? { u, d } : iyi; }, { u: 9 }).d;

// Desenli tırnakta bulucu bazen çiçeğin kenarını tırnağın dibi sanır: öbür parmaklara göre kısa kalan tırnak dibe doğru uzatılır.
function boyuTamamla(g) {
  const p = g.filter(t => t.parmak), o = p.length > 2 ? orta(p.map(t => t.boy / t.en)) : 0;
  return g.map(t => {
    if (!t.parmak || t.boy / t.en > .75 * o) return t;
    const boy = .97 * o * t.en, d = boy - t.boy; return { ...t, boy, x: t.x - d * Math.cos(t.aci), y: t.y - d * Math.sin(t.aci) };
  });
}

/* Tırnağın kenarını renk geçişine oturtur: her yönde kenar adayları denenir, komşu yönlerle uyumlu en ucuz kapalı yol seçilir.
   Müşterinin tırnağında kenar ojenin altında kalır; burada ise bir piksellik zemin bile desenle birlikte taşınır ve iz gibi görünür. */
export function kenarOturt(foto, t) {
  const ctx = foto.getContext('2d', { willReadFrequently: true }), N = 120, K = 45, W = foto.width, H = foto.height, c = Math.cos(t.aci), s = Math.sin(t.aci), R = Math.ceil(1.5 * Math.hypot(t.boy, t.en)) + 6;
  const x0 = Math.max(0, Math.floor(t.x - R)), y0 = Math.max(0, Math.floor(t.y - R)), w = Math.min(W, Math.ceil(t.x + R)) - x0, h = Math.min(H, Math.ceil(t.y + R)) - y0, d = ctx.getImageData(x0, y0, w, h).data;
  const nokta = (r, f) => { const p = r * Math.cos(f) * t.boy, q = r * Math.sin(f) * t.en, X = Math.round(t.x + p * c - q * s - x0 - .5), Y = Math.round(t.y + p * s + q * c - y0 - .5), j = (sinirla(Y, 0, h - 1) * w + sinirla(X, 0, w - 1)) * 4; return [d[j], d[j + 1], d[j + 2]]; };
  const log = v => { const l = v.map(k => Math.log(LIN[k] + .02)); return [(l[0] + l[1] + l[2]) / 3, (l[0] - l[1]) * 1.6, (l[2] - l[1]) * 1.6]; };
  const aci = i => i / N * 2 * Math.PI, r0 = Array.from({ length: N }, (_, i) => kenarUzakligi(t, aci(i))), oran = k => .68 + .48 * k / (K - 1), bed = [];
  // tırnağın içindeki ve çevresindeki renkler ayrılabiliyorsa bu da kenarı gösterir
  const icR = [], disR = [];
  for (let i = 0; i < N; i += 3) { for (const r of [.1, .3, .5, .62]) icR.push(nokta(r0[i] * r, aci(i))); for (const r of [1.22, 1.32, 1.42]) disR.push(nokta(r0[i] * r, aci(i))); }
  const ayir = ojeAyirici(icR, disR);
  for (let i = 0; i < N; i++) {
    const f = aci(i), P = [], C = [];
    for (let k = -5; k < K + 5; k++) { const o = [0, 0, 0]; for (const e of [-.05, 0, .05]) { const v = log(nokta(r0[i] * oran(k), f + e)); for (let z = 0; z < 3; z++) o[z] += v[z] / 3; } P.push(o); C.push(ayir ? ayir(nokta(r0[i] * oran(k), f)) : .5); }
    const G = []; for (let k = 0; k < K; k++) { let g = 0; for (let z = 0; z < 3; z++) { let a = 0, b = 0; for (let e = 1; e <= 4; e++) { a += P[k + 5 - e][z]; b += P[k + 5 + e][z]; } g += ((a - b) / 4) ** 2; } const ic = C[k + 2] + C[k + 3] + C[k + 4], dis = C[k + 6] + C[k + 7] + C[k + 8]; G.push(Math.sqrt(g) * (ayir ? .25 + .75 * sinirla((dis - ic) / 2, 0, 1) : 1)); } // çiçeğin kenarı da keskindir ama dışında yine oje vardır
    const m = Math.max(...G, .15), dip = Math.cos(f) < .1; let yan = 0; const Y = C.map(v => yan += v - .5); // içeride kalan çevre rengi ceza, içeride kalan oje rengi ödüldür
    bed.push(G.map((g, k) => -g / m + .12 * Y[k + 4] + ((oran(k) - (dip ? 1 : .97)) / (dip ? .08 : .16)) ** 2 * .6));
  }
  const M = 2 * N, D = [bed[0]], iz = [new Array(K).fill(0)]; // halka: iki tur dolaşılır, ortası alınır
  for (let i = 1; i < M; i++) {
    const o = D[i - 1], y = [], g = [];
    for (let k = 0; k < K; k++) { let e = 1e9, b = 0; for (let j = -3; j <= 3; j++) { const v = k + j; if (v < 0 || v >= K) continue; const q = o[v] + .1 * Math.abs(j) + .03 * j * j; if (q < e) { e = q; b = v; } } y.push(e + bed[i % N][k]); g.push(b); }
    D.push(y); iz.push(g);
  }
  let k = D[M - 1].indexOf(Math.min(...D[M - 1])); const yol = new Array(N); for (let i = M - 1; i > 0; i--) { if (i >= N / 2 && i < N * 1.5) yol[i % N] = k; k = iz[i][k]; }
  const n = r0.map((r, i) => { const u = r * (oran(yol[(i + N - 1) % N]) + 2 * oran(yol[i]) + oran(yol[(i + 1) % N])) / 4; return [u * Math.cos(aci(i)) * t.boy, u * Math.sin(aci(i)) * t.en]; });
  // Tırnak parmağa göre hafif eğri durabilir: ekseni, iki yanının tam ortasından geçen doğrudur.
  const orta2 = []; for (let e = -.6; e <= .71; e += .1) { let a = 0, b = 0; n.forEach(([p, q], i) => { const [u, v] = n[(i + 1) % N], P = e * t.boy; if ((p - P) * (u - P) > 0 || p === u) return; const z = kar(q, v, (P - p) / (u - p)); a = Math.min(a, z); b = Math.max(b, z); }); orta2.push([e * t.boy, (a + b) / 2]); }
  const [mp, mq] = [0, 1].map(z => orta2.reduce((a, v) => a + v[z], 0) / orta2.length), eg = sinirla(Math.atan(orta2.reduce((a, [p, q]) => a + (p - mp) * (q - mq), 0) / orta2.reduce((a, [p]) => a + (p - mp) ** 2, 0)), -.3, .3), ce = Math.cos(eg), se = Math.sin(eg);
  n.forEach((v, i) => { n[i] = [v[0] * ce + v[1] * se, v[1] * ce - v[0] * se]; }); const c2 = Math.cos(t.aci + eg), s2 = Math.sin(t.aci + eg);
  // Tırnağın yanındaki deri kıvrımı ondan daha belirgin bir kenar verir ve hat ortada dışarı taşar; uçta deri olmadığından orada doğrudur. Tırnağın yanı düzdür: uçtaki kenardan dibe aynı renk farkını taşıyan doğru aranır.
  const genis = Math.max(...n.map(v => v[1])) - Math.min(...n.map(v => v[1])); // şeklin boy oranı, yanlar içeri alınmadan önceki enden okunur
  for (const yan of [-1, 1]) {
    const renk = (p, q) => { const X = Math.round(t.x + p * c2 - q * yan * s2 - x0 - .5), Y = Math.round(t.y + p * s2 + q * yan * c2 - y0 - .5), j = (sinirla(Y, 0, h - 1) * w + sinirla(X, 0, w - 1)) * 4; return log([d[j], d[j + 1], d[j + 2]]); };
    const eni = u => { let e = 0; n.forEach(([p, q], i) => { const [v, z] = n[(i + 1) % N], P = u * t.boy; if ((p - P) * (v - P) <= 0 && p !== v) e = Math.max(e, yan * kar(q, z, (P - p) / (v - p))); }); return e; };
    const uc = eni(.6), dis = eni(0); let sec = { g: 0 };
    const fark = cizgi => { const T = [0, 0, 0]; for (let u = -.5; u <= .701; u += .05) for (const v of [.05, .1]) { const q = cizgi(u), A = renk(u * t.boy, q - v * dis), B = renk(u * t.boy, q + v * dis); for (let z = 0; z < 3; z++) T[z] += (A[z] - B[z]) / 50; } return Math.hypot(...T); };
    for (let a = .9; a <= 1.041; a += .02) for (let b = -.06; b <= .181; b += .02) { // a: uçtaki yeri, b: dibe doğru genişlemesi
      const cizgi = u => uc * a + dis * b * (.6 - u), ice = 1 - cizgi(0) / dis; if (cizgi(-.5) > 1.05 * dis || ice > .18) continue;
      const g = fark(cizgi); if (g > sec.g) sec = { g, cizgi };
    }

    if (sec.g > Math.max(.3, 1.15 * fark(eni))) n.forEach(v => { const u = 1.02 * sec.cizgi(sinirla(v[0] / t.boy, -.7, .8)); if (v[1] * yan > u) v[1] = u * yan; });
  }
  const [p0, p1, q0, q1] = [0, 0, 1, 1].map((z, i) => Math[i % 2 ? 'max' : 'min'](...n.map(v => v[z]))), pm = (p0 + p1) / 2, qm = (q0 + q1) / 2, boy = (p1 - p0) / 2, en = (q1 - q0) / 2;
  // Karşıdan bakılan tırnağın iki yanı benzer: bir yanı taşmışsa (zemin ojeye benziyordur) öbür yana bakılarak içeri alınır. Dalga da söner, yoksa parıltı eğri büğrü çıkar.
  const r = yumusat(yaricaplar(n.map(([p, q]) => [(p - pm) / boy, (q - qm) / en]), N)), kenar = yumusat(r.map((v, i) => v - .9 * Math.max(0, v - r[(N - i) % N] - .05)));
  return { ...t, aci: t.aci + eg, boy, en, x: t.x + pm * c2 - qm * s2, y: t.y + pm * s2 + qm * c2, kenar, uzunca: boy / (genis / 2) };
}

// Tırnağın görünüşünü düz bir resme açar; fotoğrafın ışığı ve tonu çıkarılır ki müşterinin ışığına uydurulabilsin.
function desenAl(ctx, t, isik) {
  const W = ctx.canvas.width, H = ctx.canvas.height, R = Math.ceil(1.1 * Math.hypot(t.boy, t.en)) + 3, x0 = Math.max(0, Math.floor(t.x - R)), y0 = Math.max(0, Math.floor(t.y - R)), w = Math.min(W, Math.ceil(t.x + R)) - x0, h = Math.min(H, Math.ceil(t.y + R)) - y0;
  const d = ctx.getImageData(x0, y0, w, h).data, c = Math.cos(t.aci), s = Math.sin(t.aci), veri = new Uint16Array(U * V * 3), k = Math.max(1, Math.round(Math.max(2 * t.boy / V, 2 * t.en / U))), pay = sinirla(1.6 / t.en, .045, .09);
  const oku = (x, y, z) => { x = sinirla(x - x0 - .5, 0, w - 1.001); y = sinirla(y - y0 - .5, 0, h - 1.001); const a = x | 0, b = y | 0, u = x - a, j = (b * w + a) * 4 + z; return kar(kar(LIN[d[j]], LIN[d[j + 4]], u), kar(LIN[d[j + w * 4]], LIN[d[j + w * 4 + 4]], u), y - b); };
  for (let i = 0; i < V; i++) for (let j = 0; j < U; j++) {
    const top = [0, 0, 0];
    for (let e = 0; e < k * k; e++) {
      let p = (i + (e % k + .5) / k) / V * 2 - 1, q = (j + ((e / k | 0) + .5) / k) / U * 2 - 1; const r = Math.hypot(p, q), en = kenarUzakligi(t, Math.atan2(q, p)) - pay; if (r > en) { p *= en / r; q *= en / r; }
      const a = p * t.boy, b = q * t.en, X = t.x + a * c - b * s, Y = t.y + a * s + b * c; for (let z = 0; z < 3; z++) top[z] += oku(X, Y, z);
    }
    for (let z = 0; z < 3; z++) veri[(i * U + j) * 3 + z] = Math.min(65535, top[z] / (k * k) / isik.renk[z] * TAM);
  }
  return { U, V, TAM, veri, kenar: t.kenar };
}

/* Modelin şekli: uca doğru genişliğin nasıl azaldığı ve boyun ene oranı, elimizdeki şekillerin hepsiyle karşılaştırılır; parmaklar birlikte karar verir. */
function sekilBul(g) {
  const ucu = t => {
    const n = Array.from({ length: 120 }, (_, i) => { const f = i / 60 * Math.PI, r = kenarUzakligi(t, f); return [r * Math.cos(f), r * Math.sin(f)]; });
    const en = P => { let a = 0, b = 0; for (let i = 0; i < 120; i++) { const [p, q] = n[i], [u, v] = n[(i + 1) % 120]; if ((p - P) * (u - P) > 0 || p === u) continue; const z = kar(q, v, (P - p) / (u - p)); a = Math.min(a, z); b = Math.max(b, z); } return b - a; };
    return [.4, .56, .7, .82, .9, .95].map(o => en(o) / 2);
  };
  const p = g.filter(t => t.parmak), secenek = [], ornek = { x: 0, y: 0, aci: -Math.PI / 2, kok: 3, uc: 2.3, parmak: 1, en: 40, boy: 48 };
  const kul = p.length ? p : g, uclar = kul.map(ucu), oran = orta(kul.map(t => t.uzunca));
  for (const bicim in BICIMLER) for (const uzunluk in UZUNLUKLAR) {
    if (bicim === 'dogal') continue;
    const y = bicimle({ ...ornek, bicim, uzunluk }), e = ucu(y), fark = orta(uclar.map(u => u.reduce((a, v, i) => a + Math.abs(v - e[i]), 0) / e.length));
    secenek.push({ bicim, uzunluk, bedel: fark + .22 * Math.abs(Math.log(y.boy / y.en / oran)) });
  }
  const { bicim, uzunluk } = secenek.sort((a, b) => a.bedel - b.bedel)[0];
  return { bicim, uzunluk };
}

// Küçük resimde ve hazırlık kartında gösterilecek kare: tırnakların hepsi, çevresinde biraz pay
function kutula(g, foto) {
  const r = 1.3 * Math.max(...g.map(t => t.boy)), x = g.map(t => t.x), y = g.map(t => t.y), a = Math.min(...x) - r, b = Math.min(...y) - r, en = Math.min(foto.width, foto.height, Math.max(Math.max(...x) + r - a, Math.max(...y) + r - b));
  return [sinirla((Math.min(...x) + Math.max(...x) - en) / 2, 0, foto.width - en), sinirla((Math.min(...y) + Math.max(...y) - en) / 2, 0, foto.height - en), en];
}

/* ---------- telefonda saklama ---------- */

const EN_COK = 12;
const ac = () => new Promise((tamam, hata) => { const i = indexedDB.open('oje-modeller', 1); i.onupgradeneeded = () => i.result.createObjectStore('model', { keyPath: 'no' }); i.onsuccess = () => tamam(i.result); i.onerror = () => hata(i.error); });
const is = async (tur, f) => { const v = await ac(); try { return await new Promise((tamam, hata) => { const t = v.transaction('model', tur), s = f(t.objectStore('model')); t.oncomplete = () => tamam(s?.result); t.onerror = t.onabort = () => hata(t.error); }); } finally { v.close(); } };
/** Saklanan modeller, yeniden eskiye. Saklama kapalıysa (gizli sekme) boş liste döner; modeller o oturumda yine çalışır. */
export const modelleriOku = () => is('readonly', d => d.getAll()).then(l => l.reverse()).catch(() => []);
export const modelSil = no => is('readwrite', d => d.delete(no)).catch(() => {});
export const modelSakla = m => is('readwrite', d => { d.put(m); const k = d.getAllKeys(); k.onsuccess = () => k.result.slice(0, -EN_COK).forEach(n => d.delete(n)); }).catch(() => {});
