// Sabit çekim: elin duracağı kalıp ve elin kalıba uyup uymadığının denetimi.
// Bütün uzaklıklar "avuç" cinsindendir: işaret ve serçe parmağın dip eklemleri arası = 1.

/** Sol elin üstten görünüşü, 21 eklem noktası (gerçek ellerin ortalaması). Sağ el bunun aynadaki hâli. */
export const KALIP = [[.02, 1.004], [.621, .689], [.942, .219], [1.093, -.294], [1.226, -.654], [.511, -.325], [.527, -1.031], [.524, -1.443], [.515, -1.763], [.126, -.337], [.095, -1.108], [.075, -1.563], [.05, -1.896], [-.195, -.246], [-.271, -.935], [-.315, -1.361], [-.349, -1.672], [-.462, -.097], [-.587, -.625], [-.667, -.943], [-.725, -1.21]];
export const UCLAR = [4, 8, 12, 16, 20];
const ZINCIR = [[2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];

const ara = (p, i, j) => Math.hypot(p[i][0] - p[j][0], p[i][1] - p[j][1]);
const zincir = (p, i) => ara(p, i, i + 1) + ara(p, i + 1, i + 2) + ara(p, i + 2, i + 3);

/** p: 21 nokta (piksel), ad: modelin verdiği el adı ("Left" | "Right"), emin: o adın güveni (0–1) */
export function durusOlc(p, ad, emin = 1) {
  const avuc = ara(p, 5, 17), yon = Math.sign((p[5][0] - p[0][0]) * (p[17][1] - p[0][1]) - (p[5][1] - p[0][1]) * (p[17][0] - p[0][0]));
  return {
    sol: ad === 'Left', avuc,
    sirt: emin < .9 || (yon > 0) !== (ad === 'Left'), // kararsızsa müşteriyi boşuna uğraştırma
    duz: Math.min(...[5, 9, 13, 17].map(i => ara(p, i, i + 3) / zincir(p, i))),
    parmakBoyu: zincir(p, 9) / avuc, elBoyu: ara(p, 0, 9) / avuc,
    aralik: Math.min(...[[8, 12], [12, 16], [16, 20]].map(([i, j]) => ara(p, i, j) / avuc)),
    aci: Math.atan2(p[9][0] - p[0][0], p[0][1] - p[9][1]) * 180 / Math.PI,
  };
}

/** Tırnakların iyi görünmesi için elin duruşu. Uygunsa null, değilse müşteriye söylenecek söz. */
export function durusSorunu(d) {
  if (d.duz < .95) return 'Parmaklarını düz uzat';
  if (!d.sirt) return 'Elini çevir, tırnakların görünsün';
  if (d.parmakBoyu < 1.15 || d.parmakBoyu > 2 || d.elBoyu < 1.05 || d.elBoyu > 1.95) return 'Telefonu elinin tam üstünde, yere paralel tut';
  if (d.aralik < .32) return 'Parmaklarını biraz daha aç';
  return null;
}

export const UZAKLIK = [.88, 1.14]; // avuç kalıptakinin kaç katı olabilir

const boyu = p => ZINCIR.map((z, i) => i ? zincir(p, z[0]) : ara(p, 2, 3) + ara(p, 3, 4));
let kalipBoyu = null;
/** Müşterinin parmakları kalıptakinin kaç katı uzun: kalıp ona göre uzar, duruş değişmez. */
export const parmakOranlari = p => {
  kalipBoyu ??= boyu(KALIP); const a = ara(p, 5, 17);
  return boyu(p).map((b, i) => Math.min(1.3, Math.max(.7, b / a / kalipBoyu[i])));
};

/**
 * Canlı görüntüde elin kalıba oturması.
 * hedef: { x, y, avuc, boylar } kalıbın ekrandaki yeri, ölçeği ve parmak oranları
 * oturdu: el az önce kalıptaydı; sınırda bir girip bir çıkmasın diye sınırlar biraz genişler
 * @returns {{ oran: number, uzaklik: string|null, durus: string|null, uclar: boolean[], sol: boolean }} oran 1 = tam uzaklık; sözler sorun yoksa null
 */
export function kalibaUyum(p, ad, emin, hedef, oturdu) {
  const pay = oturdu ? .05 : 0, d = durusOlc(p, ad, emin), nokta = kalipNoktalari(hedef, d.sol);
  const uclar = UCLAR.map((u, i) => Math.hypot(p[u][0] - nokta[u][0], p[u][1] - nokta[u][1]) < ((i ? .25 : .45) + pay) * hedef.avuc);
  const orta = q => [5, 9, 13, 17].reduce((t, i) => [t[0] + q[i][0] / 4, t[1] + q[i][1] / 4], [0, 0]), a = orta(p), b = orta(nokta), oran = d.avuc / hedef.avuc;
  const uzaklik = oran < UZAKLIK[0] - pay ? 'Telefonu yaklaştır' : oran > UZAKLIK[1] + pay ? 'Telefonu uzaklaştır' : null;
  let durus = d.duz < .95 || !d.sirt ? durusSorunu(d) : null;
  if (!durus) {
    if (Math.abs(d.aci) > (oturdu ? 17 : 14)) durus = 'Parmak uçların yukarı baksın';
    else if (Math.hypot(a[0] - b[0], a[1] - b[1]) > (.25 + pay) * hedef.avuc) durus = 'Elini kalıbın ortasına getir';
    else durus = durusSorunu(d) ?? (!uclar.slice(1).every(Boolean) ? 'Parmak uçlarını kalıptaki tırnaklara getir' : uclar[0] ? null : 'Baş parmağını da kalıba getir');
  }
  return { oran, uzaklik, durus, uclar: uzaklik ? [] : uclar, sol: d.sol };
}

export const ISIK = [.36, .94];

/**
 * Işık yeterli mi? c: el fotoğrafının küçük kopyası, p: el noktaları (o kopyanın pikseli cinsinden; el yoksa boş).
 * Koyu ten karanlık sanılmasın: elin değil bütün karenin aydınlığına bakılır, el ancak simsiyahsa ışık arkadandır.
 * @returns {{ deger: number, soz: string|null }} deger 0–1, ISIK aralığı yeterli demektir
 */
export function isikDenetle(c, p) {
  const { width: w, height: h } = c.canvas, d = c.getImageData(0, 0, w, h).data;
  const L = (x, y) => { const i = (Math.min(h - 1, Math.max(0, y | 0)) * w + Math.min(w - 1, Math.max(0, x | 0))) * 4; return .3 * d[i] + .59 * d[i + 1] + .11 * d[i + 2]; };
  const hepsi = [];
  for (let y = 4; y < h; y += 12) for (let x = 4; x < w; x += 12) hepsi.push(L(x, y));
  const deger = Math.min(.9, hepsi.sort((a, b) => a - b)[hepsi.length * .9 | 0] / 255);
  if (deger < ISIK[0]) return { deger, soz: 'Işık yetmiyor, aydınlık bir yere geç' };
  if (!p) return { deger, soz: null };
  const el = [2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15, 17, 18, 19].map(i => [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].reduce((t, [a, b]) => t + L(p[i][0] + a, p[i][1] + b) / 5, 0)).sort((a, b) => a - b);
  if (el[10] < 14) return { deger: .2, soz: 'Işık arkadan geliyor, yön değiştir' };
  if (el[3] > 244) return { deger: .98, soz: 'Işık çok parlak, gölgeye çekil' };
  if ((el[10] / el[3]) ** 2.2 > 5.5) return { deger: .3, soz: 'Elinin yarısı gölgede, ışığı eşitle' };
  return { deger, soz: null };
}

// Baş parmak bir yana uzandığı için avuç ortadan biraz kaydırılır, elin tamamı ekrana sığar.
export const kalipNoktalari = ({ x, y, avuc, boylar }, sol) => {
  const n = KALIP.map(q => [...q]);
  if (boylar) ZINCIR.forEach((z, i) => z.slice(1).forEach((j, m) => [0, 1].forEach(k => { n[j][k] = n[z[m]][k] + (KALIP[j][k] - KALIP[z[m]][k]) * boylar[i]; })));
  return n.map(([a, b]) => [x + (sol ? a - .2 : .2 - a) * avuc, y + b * avuc]);
};

/** Kalıbın ekrana sığacağı en büyük ölçek ve yeri. ust/alt: yazı ve düğmelerin kapladığı yükseklik */
export function hedefKur(W, H, ust, alt) {
  const avuc = Math.min(W * .95 / 2.55, (H - ust - alt) / 2.95);
  return { x: W / 2, y: ust + (H - ust - alt) / 2 + .78 * avuc, avuc };
}

const ENLER = [.4, .33, .34, .33, .28]; // parmak kalınlığı
const TIRNAK = [[.075, .125], [.08, .108], [.086, .112], [.08, .108], [.062, .096]]; // yarı en, yarı boy

/** Kalıbın SVG içeriği: el biçiminde açık alan, çevresinde karartma ve beş tırnak yuvası */
export function kalipCiz(W, H, hedef, sol) {
  const n = kalipNoktalari(hedef, sol), A = hedef.avuc, y = (sol ? 1 : -1) * A;
  const s = q => q.map(a => (Array.isArray(a) ? a : n[a]).map(v => v.toFixed(1)).join(' ')).join('L');
  const alt = H + 40, bilek = [[n[0][0] + .36 * y, n[0][1] + .1 * A], [n[0][0] + .33 * y, alt], [n[0][0] - .33 * y, alt], [n[0][0] - .36 * y, n[0][1] + .1 * A]];
  const el = ek => ZINCIR.map((z, i) => `<path d="M${s(z)}" stroke-width="${ENLER[i] * A + ek}"/>`).join('')
    + `<path d="M${s([1, 2, 5, 9, 13, 17, [n[17][0] + .06 * y, n[17][1] + .62 * A], ...bilek.reverse()])}Z" stroke-width="${.2 * A + ek}" class="dolu"/>`;
  const yuva = UCLAR.map((u, i) => {
    const aci = Math.atan2(n[u][1] - n[u - 1][1], n[u][0] - n[u - 1][0]) * 180 / Math.PI + 90, [e, b] = TIRNAK[i];
    return `<rect class="yuva" data-parmak="${i}" x="${-e * A}" y="${-b * A}" width="${2 * e * A}" height="${2 * b * A}" rx="${e * .85 * A}" transform="translate(${n[u][0].toFixed(1)} ${n[u][1].toFixed(1)}) rotate(${aci.toFixed(1)})"/>`;
  }).join('');
  return `<defs><mask id="k-dis" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#fff"/><g class="kalip" style="--k:#000">${el(0)}</g></mask></defs>`
    + `<g mask="url(#k-dis)"><rect width="${W}" height="${H}" class="karart"/><g class="kalip" style="--k:var(--hat,#fff)">${el(5)}</g></g>${yuva}`;
}
