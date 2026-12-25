// Çekim ekranı: arka kamera + el kalıbı. El kalıba oturunca en net kareyi kendisi çeker.
import { modeliYukle } from './tirnak-bul.js';
import { kalibaUyum, hedefKur, kalipCiz } from './durus.js';

const $ = id => document.getElementById(id);
const DUR = 650; // el bu kadar ms kalıpta sabit kalınca çekilir

/** Kamera açılamazsa hata fırlatır. @returns {Promise<HTMLCanvasElement|null>} çekilen kare; vazgeçilirse null */
export async function kalipliCek() {
  if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('kamera yok', 'NotFoundError');
  const akis = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } } });
  const kutu = $('cekim'), film = $('film'), kalip = $('kalip'), soz = $('cekim-soz');
  const kucuk = document.createElement('canvas'), kc = kucuk.getContext('2d', { willReadFrequently: true });
  let sol = true, hedef, W, H, bitti, son = null, tamam = 0, uclar = [], model = null, acik = true, calisiyor = false;
  const sonuc = new Promise(r => { bitti = r; });

  const yaz = m => { if (soz.textContent !== m) soz.textContent = m; };
  const kur = () => {
    W = kutu.clientWidth; H = kutu.clientHeight; hedef = hedefKur(W, H, $('cekim-ust').offsetHeight + 8, $('cekim-alt').offsetHeight + 8);
    kalip.setAttribute('viewBox', `0 0 ${W} ${H}`); kalip.innerHTML = kalipCiz(W, H, hedef, sol); isaretle();
  };
  const isaretle = () => kalip.querySelectorAll('.yuva').forEach((y, i) => y.classList.toggle('oldu', !!uclar[i]));
  // Ekranda görünen bölüm: görüntü ekranı kaplayacak biçimde kırpılır, çekilen kare de aynı bölümdür.
  const gorunen = () => { const o = Math.max(W / film.videoWidth, H / film.videoHeight); return { o, x: (film.videoWidth - W / o) / 2, y: (film.videoHeight - H / o) / 2, w: W / o, h: H / o }; };
  const kareAl = () => {
    const g = gorunen(), t = document.createElement('canvas'); t.width = Math.round(g.w); t.height = Math.round(g.h);
    t.getContext('2d').drawImage(film, g.x, g.y, g.w, g.h, 0, 0, t.width, t.height); return t;
  };

  const boyut = new ResizeObserver(kur);
  const kapat = async t => {
    if (!acik) return; acik = false; boyut.disconnect(); akis.getTracks().forEach(i => i.stop()); film.srcObject = null;
    kutu.close();
    try { await model?.setOptions({ runningMode: 'IMAGE' }); } finally { bitti(t); }
  };
  // Birkaç kare al, en neti kalsın: el ya da telefon titremiş olabilir.
  const cek = async () => {
    if (!acik || calisiyor || !film.videoWidth) return;
    calisiyor = true; yaz('Çekiliyor'); kutu.classList.add('cekiyor');
    let enIyi = null, puan = -1;
    for (let i = 0; i < 4 && acik; i++) { const t = kareAl(), n = netlik(t); if (n > puan) { puan = n; enIyi = t; } await new Promise(r => setTimeout(r, 70)); }
    kutu.classList.remove('cekiyor'); kapat(enIyi);
  };

  const bak = () => {
    if (!acik || calisiyor) return;
    if (film.videoWidth && model) {
      const g = gorunen(), k = 416 / Math.max(g.w, g.h);
      kucuk.width = Math.round(g.w * k); kucuk.height = Math.round(g.h * k); kc.drawImage(film, g.x, g.y, g.w, g.h, 0, 0, kucuk.width, kucuk.height);
      const r = model.detectForVideo(kucuk, performance.now()), an = performance.now();
      const eller = r.landmarks.map((l, i) => ({ p: l.map(q => [q.x * W, q.y * H]), ad: r.handedness[i][0].categoryName, emin: r.handedness[i][0].score }));
      const el = eller.sort((a, b) => Math.hypot(b.p[5][0] - b.p[17][0], b.p[5][1] - b.p[17][1]) - Math.hypot(a.p[5][0] - a.p[17][0], a.p[5][1] - a.p[17][1]))[0];
      if (!el) { uclar = []; tamam = 0; son = null; yaz(isikSorunu(kc) ?? 'Elini düz bir zemine koy, kalıba yerleştir'); }
      else {
        const u = kalibaUyum(el.p, el.ad, el.emin, hedef); uclar = u.uclar;
        if (u.sol !== sol) { sol = u.sol; kur(); }
        const oynama = son ? Math.max(...[4, 8, 12, 16, 20].map(i => Math.hypot(el.p[i][0] - son[i][0], el.p[i][1] - son[i][1]))) / hedef.avuc : 1;
        const s = u.soz ?? isikSorunu(kc, el.p, kucuk.width / W, kucuk.height / H); son = el.p;
        if (s) { tamam = 0; yaz(s); }
        else if (oynama > .07) { tamam = 0; yaz('Güzel, sabit tut'); }
        else { tamam ||= an; yaz('Güzel, sabit tut'); if (an - tamam > DUR) { isaretle(); return void cek(); } }
      }
      kutu.classList.toggle('hazir', !!tamam); isaretle();
    }
    setTimeout(bak, 60);
  };

  sol = true; kutu.className = ''; yaz('Kamera açılıyor'); kutu.showModal(); kur(); boyut.observe(kutu);
  kutu.oncancel = e => { e.preventDefault(); kapat(null); }; $('cekim-kapat').onclick = () => kapat(null); $('cekim-cek').onclick = cek;
  film.srcObject = akis; await film.play().catch(() => {});
  yaz('Elini düz bir zemine koy, kalıba yerleştir');
  modeliYukle(o => { if (acik && !model) $('cekim-cubuk').value = o; }).then(async m => {
    if (!acik) return; await m.setOptions({ runningMode: 'VIDEO' });
    if (!acik) return void m.setOptions({ runningMode: 'IMAGE' });
    model = m; bak();
  }).catch(() => { if (acik) yaz('Elini kalıba yerleştir ve düğmeye bas'); }).finally(() => { $('cekim-cubuk').hidden = true; });
  $('cekim-cubuk').hidden = false; $('cekim-cubuk').value = 0;
  return sonuc;
}

// Işık. Koyu ten karanlık sanılmasın: elin değil, bütün karenin karanlığına bakılır; el ancak neredeyse simsiyahsa ışık arkadandır.
function isikSorunu(c, p, kx, ky) {
  const { width: w, height: h } = c.canvas, d = c.getImageData(0, 0, w, h).data;
  const L = (x, y) => { const i = (Math.min(h - 1, Math.max(0, y | 0)) * w + Math.min(w - 1, Math.max(0, x | 0))) * 4; return .3 * d[i] + .59 * d[i + 1] + .11 * d[i + 2]; };
  const hepsi = [];
  for (let y = 4; y < h; y += 12) for (let x = 4; x < w; x += 12) hepsi.push(L(x, y));
  const enAcik = hepsi.sort((a, b) => a - b)[hepsi.length * .9 | 0];
  if (enAcik < 75) return 'Işık az, aydınlık bir yere geç';
  if (!p) return null;
  const el = [2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 15, 17, 18, 19].map(i => L(p[i][0] * kx, p[i][1] * ky)).sort((a, b) => a - b);
  if (el[7] < 24) return 'Işık arkadan geliyor, yön değiştir';
  if (el[3] > 246) return 'Işık çok parlak, gölgeye çekil';
  return null;
}

function netlik(t) {
  const k = document.createElement('canvas'); k.width = 480; k.height = Math.round(480 * t.height / t.width);
  const c = k.getContext('2d', { willReadFrequently: true }); c.drawImage(t, 0, 0, k.width, k.height);
  const { data: d, width: w, height: h } = c.getImageData(0, 0, k.width, k.height); let n = 0;
  for (let y = 1; y < h - 1; y += 2) for (let x = 1; x < w - 1; x += 2) { const i = (y * w + x) * 4 + 1; n += (4 * d[i] - d[i - 4] - d[i + 4] - d[i - 4 * w] - d[i + 4 * w]) ** 2; }
  return n;
}
