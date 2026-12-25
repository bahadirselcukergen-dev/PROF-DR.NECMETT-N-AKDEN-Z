// Sabit çekim: elin duracağı kalıp ve elin kalıba uyup uymadığının denetimi.
// Bütün uzaklıklar "avuç" cinsindendir: işaret ve serçe parmağın dip eklemleri arası = 1.

/** Sol elin üstten görünüşü, 21 eklem noktası (gerçek ellerin ortalaması). Sağ el bunun aynadaki hâli. */
export const KALIP = [[.02, 1.004], [.621, .689], [.942, .219], [1.12, -.285], [1.271, -.638], [.511, -.325], [.57, -1.029], [.592, -1.44], [.603, -1.76], [.126, -.337], [.095, -1.108], [.075, -1.563], [.05, -1.896], [-.195, -.246], [-.307, -.93], [-.373, -1.353], [-.423, -1.662], [-.462, -.097], [-.641, -.609], [-.754, -.917], [-.84, -1.176]];
export const UCLAR = [4, 8, 12, 16, 20];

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
  if (d.duz < .93) return 'Parmaklarını düz uzat';
  if (!d.sirt) return 'Elini çevir, tırnakların görünsün';
  if (d.parmakBoyu < 1.18 || d.parmakBoyu > 2 || d.elBoyu < 1.05 || d.elBoyu > 1.95) return 'Telefonu elinin tam üstünde, yere paralel tut';
  if (d.aralik < .3) return 'Parmaklarını biraz aç';
  return null;
}

/**
 * Canlı görüntüde elin kalıba oturması.
 * hedef: { x, y, avuc } kalıbın ekrandaki yeri ve ölçeği
 * @returns {{ soz: string|null, uclar: boolean[], sol: boolean }}
 */
export function kalibaUyum(p, ad, emin, hedef) {
  const d = durusOlc(p, ad, emin), nokta = kalipNoktalari(hedef, d.sol);
  const uclar = UCLAR.map((u, i) => Math.hypot(p[u][0] - nokta[u][0], p[u][1] - nokta[u][1]) < (i ? .36 : .5) * hedef.avuc);
  const orta = q => [5, 9, 13, 17, 0].reduce((t, i) => [t[0] + q[i][0] / 5, t[1] + q[i][1] / 5], [0, 0]), a = orta(p), b = orta(nokta), oran = d.avuc / hedef.avuc;
  let soz = d.duz < .93 || !d.sirt ? durusSorunu(d) : null;
  if (!soz) {
    if (oran < .8) soz = 'Telefonu biraz yaklaştır';
    else if (oran > 1.28) soz = 'Telefonu biraz uzaklaştır';
    else if (Math.abs(d.aci) > 17) soz = 'Parmak uçların yukarı baksın';
    else if (Math.hypot(a[0] - b[0], a[1] - b[1]) > .45 * hedef.avuc) soz = 'Elini kalıbın ortasına getir';
    else soz = durusSorunu(d) ?? (uclar.slice(1).every(Boolean) ? null : 'Parmak uçlarını kalıptaki tırnaklara getir');
  }
  return { soz, uclar, sol: d.sol };
}

// Baş parmak bir yana uzandığı için avuç ortadan biraz kaydırılır, elin tamamı ekrana sığar.
export const kalipNoktalari = ({ x, y, avuc }, sol) => KALIP.map(([a, b]) => [x + (sol ? a - .2 : .2 - a) * avuc, y + b * avuc]);

/** Kalıbın ekrana sığacağı en büyük ölçek ve yeri. ust/alt: yazı ve düğmelerin kapladığı yükseklik */
export function hedefKur(W, H, ust, alt) {
  const avuc = Math.min(W * .95 / 2.55, (H - ust - alt) / 2.95);
  return { x: W / 2, y: ust + (H - ust - alt) / 2 + .78 * avuc, avuc };
}

const ENLER = [.4, .33, .34, .33, .28]; // parmak kalınlığı
const ZINCIR = [[2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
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
