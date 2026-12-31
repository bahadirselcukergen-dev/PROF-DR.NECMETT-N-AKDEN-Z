// Yüklenen modelde el tanınmazsa: müşteri beğendiği tırnağın üstüne dibinden ucuna parmağını kaydırır, gerisini uygulama bulur.
import { kenarUzakligi } from './boya.js';
import { tirnakCizgide } from './tirnak-bul.js';
import { kenarOturt } from './model.js';

const $ = id => document.getElementById(id), kisa = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/** foto üstünde tırnakları gösterme ekranı. bulunan: uygulamanın kendi bulduğu tırnaklar. Vazgeçilirse null, yoksa parmakları belli tırnaklar döner. */
export function tirnaklariGoster(foto, bulunan = []) {
  const kutu = $('goster'), tuval = $('goster-tuval'), c = tuval.getContext('2d'), soz = $('goster-soz');
  let L = [...bulunan], W, H, gor, cizgi = null, sira = Promise.resolve(), bekleyen = [], acik = true, bitir;
  const sonuc = new Promise(r => { bitir = r; }), nokta = new Map(); let tutus = null;
  const yaz = m => { if (soz.textContent !== m) soz.textContent = m; }, ANLAT = 'Beğendiğin tırnağın dibine bas, parmağını ucuna kadar kaydır.';
  const anlat = () => yaz(L.length ? `${L.length} tırnak seçildi. Yanlış seçileni üstüne dokunarak kaldır.` : ANLAT);

  const sigdir = () => {
    const o = devicePixelRatio || 1, en = tuval.clientWidth, boy = tuval.clientHeight; if (!en || !boy) return;
    tuval.width = Math.round(en * o); tuval.height = Math.round(boy * o); W = en; H = boy; const k = Math.min(W / foto.width, H / foto.height); gor = { k, x: (W - foto.width * k) / 2, y: (H - foto.height * k) / 2, az: k }; ciz();
  };
  const sinirla = g => { const k = Math.min(gor.az * 6, Math.max(gor.az, g.k)), w = foto.width * k, h = foto.height * k; return { az: gor.az, k, x: w < W ? (W - w) / 2 : Math.min(0, Math.max(W - w, g.x)), y: h < H ? (H - h) / 2 : Math.min(0, Math.max(H - h, g.y)) }; };
  const hat = (p, q, renk) => { c.beginPath(); c.moveTo(...p); c.lineTo(...q); c.lineCap = 'round'; for (const [en, r] of [[6, 'rgb(42 10 19/.55)'], [3, renk]]) { c.lineWidth = en / gor.k; c.strokeStyle = r; c.stroke(); } c.beginPath(); c.arc(...p, 6 / gor.k, 0, 7); c.fillStyle = renk; c.fill(); };
  const ciz = () => {
    const o = tuval.width / W; c.setTransform(o, 0, 0, o, 0, 0); c.clearRect(0, 0, W, H); c.translate(gor.x, gor.y); c.scale(gor.k, gor.k); c.imageSmoothingQuality = 'high'; c.drawImage(foto, 0, 0);
    for (const t of L) {
      const C = Math.cos(t.aci), S = Math.sin(t.aci); c.beginPath();
      for (let i = 0; i <= 72; i++) { const f = i / 36 * Math.PI, r = kenarUzakligi(t, f), p = r * Math.cos(f) * t.boy, q = r * Math.sin(f) * t.en; c.lineTo(t.x + p * C - q * S, t.y + p * S + q * C); }
      for (const [en, r] of [[5, 'rgb(42 10 19/.55)'], [2.5, '#fff']]) { c.lineWidth = en / gor.k; c.strokeStyle = r; c.stroke(); }
    }
    for (const b of bekleyen) hat(...b, 'rgb(255 255 255/.6)'); if (cizgi) hat(...cizgi, '#fff');
    $('goster-bitti').disabled = !L.length || !!bekleyen.length; $('goster-geri').disabled = !L.length && !bekleyen.length;
  };
  const yer = e => { const r = tuval.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, foto_ = ([x, y]) => [(x - gor.x) / gor.k, (y - gor.y) / gor.k];
  const icinde = (t, [x, y]) => { const C = Math.cos(t.aci), S = Math.sin(t.aci), a = ((x - t.x) * C + (y - t.y) * S) / t.boy, b = (-(x - t.x) * S + (y - t.y) * C) / t.en; return Math.hypot(a, b) < 1.1; };

  tuval.onpointerdown = e => {
    tuval.setPointerCapture(e.pointerId); nokta.set(e.pointerId, yer(e));
    if (nokta.size === 1) { const p = foto_(yer(e)); cizgi = [p, p]; tutus = null; } else { cizgi = null; const [a, b] = [...nokta.values()]; tutus = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, o: foto_([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]), k: gor.k }; }
    ciz();
  };
  tuval.onpointermove = e => {
    if (!nokta.has(e.pointerId)) return; nokta.set(e.pointerId, yer(e));
    if (tutus && nokta.size > 1) { const [a, b] = [...nokta.values()], k = Math.min(gor.az * 6, Math.max(gor.az, tutus.k * Math.hypot(a[0] - b[0], a[1] - b[1]) / tutus.d)); gor = sinirla({ k, x: (a[0] + b[0]) / 2 - tutus.o[0] * k, y: (a[1] + b[1]) / 2 - tutus.o[1] * k }); }
    else if (cizgi) cizgi[1] = foto_(yer(e));
    ciz();
  };
  tuval.onpointerup = tuval.onpointercancel = e => {
    nokta.delete(e.pointerId); const g = cizgi; cizgi = null; if (!g || e.type === 'pointercancel') return ciz();
    const uzun = Math.hypot(g[1][0] - g[0][0], g[1][1] - g[0][1]);
    if (uzun * gor.k < 14) { // dokunma: seçili tırnağı kaldırır
      const i = L.findIndex(t => icinde(t, g[0])); if (i >= 0) { L.splice(i, 1); anlat(); } else yaz('Dokunma yetmez: tırnağın dibinden ucuna kadar kaydır.'); return ciz();
    }
    bekleyen.push(g); yaz('Tırnağın kenarı bulunuyor'); ciz();
    sira = sira.then(async () => {
      if (!acik || !bekleyen.includes(g)) return;
      const t = kenarOturt(foto, await tirnakCizgide(foto, ...g)); if (!acik || !bekleyen.includes(g)) return;
      bekleyen = bekleyen.filter(b => b !== g); L = [...L.filter(k => Math.hypot(k.x - t.x, k.y - t.y) > .8 * Math.max(k.en, t.en)), t]; anlat(); ciz();
    }).catch(h => { console.error(h); bekleyen = bekleyen.filter(b => b !== g); if (acik) { yaz('Olmadı, bir kez daha kaydır.'); ciz(); } });
  };
  tuval.onwheel = e => { e.preventDefault(); const p = yer(e), o = foto_(p), k = gor.k * Math.exp(-e.deltaY * .002); gor = sinirla({ k, x: p[0] - o[0] * Math.min(gor.az * 6, Math.max(gor.az, k)), y: p[1] - o[1] * Math.min(gor.az * 6, Math.max(gor.az, k)) }); ciz(); };

  const izle = new ResizeObserver(sigdir), kapat = r => { if (!acik) return; acik = false; izle.disconnect(); kutu.close(); bitir(r); };
  $('goster-geri').onclick = () => { if (bekleyen.length) bekleyen.pop(); else L.pop(); anlat(); ciz(); };
  $('goster-bitti').onclick = () => kapat(parmakVer(L)); $('goster-kapat').onclick = () => kapat(null); kutu.oncancel = e => { e.preventDefault(); kapat(null); };
  kutu.showModal(); sigdir(); izle.observe(tuval); anlat();
  return sonuc;
}

/** Gösterilen tırnaklar hangi parmağın? Yan yana duranlar sıralanır, küçük uç serçedir; onlardan ayrı yöne bakan baş parmaktır. */
export function parmakVer(L) {
  const bos = L.filter(t => t.gosterilen), bilinen = L.filter(t => !t.gosterilen); if (!bos.length) return L;
  if (bilinen.filter(t => t.parmak).length > 1) { // elin bilinen tırnaklarına göre sıradaki yeri
    const B = bilinen.filter(t => t.parmak), n = B.length, m = z => B.reduce((a, t) => a + t[z], 0) / n, p = m('parmak'), k = z => B.reduce((a, t) => a + (t.parmak - p) * (t[z] - m(z)), 0) / B.reduce((a, t) => a + (t.parmak - p) ** 2, 0), kx = k('x'), ky = k('y'), dolu = new Set(bilinen.map(t => t.parmak)), adim = Math.hypot(kx, ky) || 1;
    return [...bilinen, ...bos.map(t => { const u = [1, 2, 3, 4].filter(f => !dolu.has(f)).map(f => ({ f, d: Math.hypot(m('x') + (f - p) * kx - t.x, m('y') + (f - p) * ky - t.y) })).sort((a, b) => a.d - b.d)[0], f = u && (u.d < 1.6 * adim || dolu.has(0)) ? u.f : dolu.has(0) ? 2 : 0; dolu.add(f); return { ...t, parmak: f }; })];
  }
  const T = [...L]; if (T.length === 1) return [{ ...T[0], parmak: 2 }];
  const ayri = t => T.reduce((a, k) => a + (k === t ? 0 : Math.abs(kisa(k.aci, t.aci))), 0) / (T.length - 1), enAyri = [...T].sort((a, b) => ayri(b) - ayri(a))[0], bas = T.length > 2 && ayri(enAyri) > .85 ? enAyri : null;
  const S = T.filter(t => t !== bas), yon = Math.atan2(S.reduce((a, t) => a + Math.sin(t.aci), 0), S.reduce((a, t) => a + Math.cos(t.aci), 0)), yeri = t => -t.x * Math.sin(yon) + t.y * Math.cos(yon); S.sort((a, b) => yeri(a) - yeri(b));
  if (bas ? Math.abs(yeri(bas) - yeri(S[0])) > Math.abs(yeri(bas) - yeri(S.at(-1))) : S[0].en < S.at(-1).en) S.reverse();
  const ilk = S.length > 3 ? 1 : S.length === 3 ? (S[2].en < .85 * S[1].en ? 2 : 1) : S.length === 2 ? 2 : 2;
  return [...S.map((t, i) => ({ ...t, parmak: Math.min(4, ilk + i) })), ...bas ? [{ ...bas, parmak: 0 }] : []];
}
