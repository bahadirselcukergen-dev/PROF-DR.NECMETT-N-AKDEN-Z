// Çekim ekranı: arka kamera, el kalıbı ve dört ölçer (duruş, uzaklık, ışık, sabitlik).
// Müşteriye seçenek yok: dördü birden tamam olunca uygulama kendisi çeker, tırnaklar net çıkmadıysa kendisi yeniden dener.
import { modeliYukle, tirnaklariBul, EN_UZUN } from './tirnak-bul.js';
import { kalibaUyum, parmakOranlari, hedefKur, kalipCiz, isikDenetle, UCLAR, UZAKLIK, ISIK } from './durus.js';

const $ = id => document.getElementById(id);
const DUR = 900;       // el bu kadar ms kalıpta sabit kalınca çekilir
const KIPIRTI = .055;  // iki bakış arasında izin verilen oynama, avuç cinsinden
const DENEME = 3;      // bu kadar denemeden sonra en iyi kareyle yetinilir, müşteri burada takılıp kalmasın

const uzaklikYeri = oran => Math.min(1, Math.max(0, .5 + Math.log(oran) / 1.4));

/**
 * Kamera açılamazsa hata fırlatır. ornekEl: müşterinin eli değil, örnek alınacak ojeli el çekiliyor.
 * @returns {Promise<{ kare: HTMLCanvasElement, eller: Array, tirnaklar: Array }|null>} vazgeçilirse null
 */
export async function kalipliCek(ornekEl) {
  const YERLES = ornekEl ? 'Modelin elini düz bir zemine koy, kalıba yerleştir' : 'Elini düz bir zemine koy, kalıba yerleştir';
  if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('kamera yok', 'NotFoundError');
  const akis = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 2560 }, height: { ideal: 1440 } } });
  const kutu = $('cekim'), film = $('film'), kalip = $('kalip'), soz = $('cekim-soz');
  const kucuk = document.createElement('canvas'), kc = kucuk.getContext('2d', { willReadFrequently: true });
  let sol = true, hedef, W, H, bitti, son = null, tamam = 0, uclar = [], model = null, acik = true, oturdu = false, sozSonu = 0, boylar = [1, 1, 1, 1, 1], cizilen = boylar, enIyi = null, kacinci = 0;
  const sonuc = new Promise((r, reddet) => { bitti = (t, hata) => hata ? reddet(hata) : r(t); });

  const yaz = (m, enAz = 0) => { // enAz: bu kadar ms ekranda kalsın, ardından gelen söz hemen silmesin
    const an = performance.now(); if (an < sozSonu && !enAz) return;
    sozSonu = an + enAz; if (soz.textContent !== m) soz.textContent = m;
  };
  const olc = (ad, deger, oldu) => { const o = $('olc-' + ad); o.classList.toggle('oldu', !!oldu); o.style.setProperty('--v', (deger ?? 0).toFixed(3)); o.classList.toggle('bos', deger == null); };
  const olcersiz = () => { olc('durus', null); olc('uzaklik', null); olc('sabit', null); };
  const kur = () => {
    W = kutu.clientWidth; H = kutu.clientHeight; hedef = hedefKur(W, H, $('cekim-ust').offsetHeight + 8, $('cekim-alt').offsetHeight + 8); hedef.boylar = cizilen = boylar;
    kalip.setAttribute('viewBox', `0 0 ${W} ${H}`); kalip.innerHTML = kalipCiz(W, H, hedef, sol); isaretle();
  };
  const isaretle = () => kalip.querySelectorAll('.yuva').forEach((y, i) => y.classList.toggle('oldu', !!uclar[i]));
  // Ekranda görünen bölüm: görüntü ekranı kaplayacak biçimde kırpılır, çekilen kare de aynı bölümdür.
  const gorunen = () => { const o = Math.max(W / film.videoWidth, H / film.videoHeight); return { x: (film.videoWidth - W / o) / 2, y: (film.videoHeight - H / o) / 2, w: W / o, h: H / o }; };
  const kareAl = () => {
    const g = gorunen(), k = Math.min(1, EN_UZUN / Math.max(g.w, g.h)), t = document.createElement('canvas'); t.width = Math.round(g.w * k); t.height = Math.round(g.h * k);
    const c = t.getContext('2d', { willReadFrequently: true }); c.imageSmoothingQuality = 'high'; c.drawImage(film, g.x, g.y, g.w, g.h, 0, 0, t.width, t.height); return t;
  };

  const boyut = new ResizeObserver(kur);
  const surdur = () => { if (acik && !document.hidden && film.paused && !kutu.classList.contains('bakiyor')) film.play().catch(() => {}); };
  const kapat = async (t, hata) => {
    if (!acik) return; acik = false; boyut.disconnect(); document.removeEventListener('visibilitychange', surdur); akis.getTracks().forEach(i => i.stop()); film.srcObject = null;
    kutu.close();
    try { await model?.setOptions({ runningMode: 'IMAGE' }); } finally { bitti(t, hata); }
  };

  // Birkaç kare al, en netini seç, tırnakları hemen ara. Net çıkmadıysa söyle ve kaldığın yerden sürdür.
  const cek = async () => {
    navigator.vibrate?.(35); yaz('Çekiliyor', 1); kutu.classList.add('cekiyor');
    let kare = null, puan = -1;
    for (let i = 0; i < 4 && acik; i++) { const t = kareAl(), n = netlik(t); if (n > puan) { puan = n; kare = t; } await new Promise(r => setTimeout(r, 70)); }
    kutu.classList.remove('cekiyor'); if (!acik) return;
    film.pause(); yaz(ornekEl ? 'Tırnaklar bulunuyor' : 'Tırnakların bulunuyor', 1); kutu.classList.add('bakiyor'); await new Promise(r => setTimeout(r, 30));
    await model.setOptions({ runningMode: 'IMAGE' });
    const { eller, tirnaklar } = await tirnaklariBul(kare); if (!acik) return;
    const net = tirnaklar.filter(t => t.parmak > 0 && t.net).length, aday = { kare, eller, tirnaklar, net };
    if (!enIyi || net > enIyi.net) enIyi = aday;
    if (net >= 4 || (++kacinci >= DENEME && enIyi.net)) return void kapat(net >= 4 ? aday : enIyi);
    await model.setOptions({ runningMode: 'VIDEO' }); if (!acik) return;
    kutu.classList.remove('bakiyor'); film.play().catch(() => {}); son = null; tamam = 0;
    yaz('Net çıkmadı. Kamera merceğini sil, ışığı artır', 3200);
    setTimeout(bak, 60);
  };

  const dokunmatik = matchMedia('(pointer: coarse)').matches;
  const bak = () => { try { olcVeSoyle(); } catch (h) { console.error(h); kapat(null, h); } }; // hata olursa ekran donmasın
  const olcVeSoyle = () => {
    if (!acik) return;
    if (dokunmatik && W > H) { uclar = []; tamam = 0; son = null; olc('isik', null); olcersiz(); isaretle(); yaz('Telefonu dik tut'); }
    else if (film.videoWidth && model) {
      const g = gorunen(), k = 416 / Math.max(g.w, g.h);
      kucuk.width = Math.round(g.w * k); kucuk.height = Math.round(g.h * k); kc.drawImage(film, g.x, g.y, g.w, g.h, 0, 0, kucuk.width, kucuk.height);
      const r = model.detectForVideo(kucuk, performance.now()), an = performance.now();
      const eller = r.landmarks.map((l, i) => ({ p: l.map(q => [q.x * W, q.y * H]), ad: r.handedness[i][0].categoryName, emin: r.handedness[i][0].score }));
      const genis = e => Math.hypot(e.p[5][0] - e.p[17][0], e.p[5][1] - e.p[17][1]), el = eller.sort((a, b) => genis(b) - genis(a))[0];
      const i = isikDenetle(kc, el?.p.map(q => [q[0] * kucuk.width / W, q[1] * kucuk.height / H]));
      olc('isik', i.deger, !i.soz);
      if (!el) { uclar = []; tamam = 0; son = null; oturdu = false; olcersiz(); yaz(i.soz ?? YERLES); }
      else {
        // kalıbın parmakları yavaşça müşterinin parmak boyuna uyar
        boylar = parmakOranlari(el.p).map((b, j) => boylar[j] + (b - boylar[j]) * .3);
        const u = kalibaUyum(el.p, el.ad, el.emin, { ...hedef, boylar }, oturdu); uclar = u.uclar;
        if (u.sol !== sol || boylar.some((b, j) => Math.abs(b - cizilen[j]) > .02)) { sol = u.sol; kur(); }
        const oynama = son ? Math.max(...UCLAR.map(j => Math.hypot(el.p[j][0] - son[j][0], el.p[j][1] - son[j][1]))) / hedef.avuc : 1, sabit = oynama < KIPIRTI;
        son = el.p;
        const s = i.soz ?? u.uzaklik ?? u.durus; oturdu = !u.uzaklik && !u.durus;
        if (s || !sabit || an < sozSonu) tamam = 0; else tamam ||= an;
        olc('uzaklik', uzaklikYeri(u.oran), !u.uzaklik); olc('durus', uclar.filter(Boolean).length / 5, !u.durus && !u.uzaklik); olc('sabit', tamam ? Math.min(1, (an - tamam) / DUR) : 0, tamam && an - tamam > DUR);
        yaz(s ?? 'Güzel, kıpırdatma');
        if (tamam && an - tamam > DUR) { isaretle(); return void cek().catch(h => { console.error(h); kapat(enIyi, enIyi ? null : h); }); }
      }
      kutu.classList.toggle('hazir', !!tamam); isaretle();
    }
    setTimeout(bak, 60);
  };

  kutu.className = ''; soz.textContent = ''; yaz('Kamera açılıyor'); olc('isik', null); olcersiz();
  $('olc-uzaklik').style.setProperty('--a', uzaklikYeri(UZAKLIK[0])); $('olc-uzaklik').style.setProperty('--z', uzaklikYeri(UZAKLIK[1]));
  $('olc-isik').style.setProperty('--a', ISIK[0]); $('olc-isik').style.setProperty('--z', ISIK[1]);
  kutu.showModal(); kur(); boyut.observe(kutu);
  kutu.oncancel = e => { e.preventDefault(); kapat(null); }; $('cekim-kapat').onclick = () => kapat(null);
  document.addEventListener('visibilitychange', surdur); akis.getVideoTracks()[0].onended = () => kapat(null);
  film.srcObject = akis; await film.play().catch(() => {});
  yaz(YERLES);
  const indir = () => modeliYukle(o => { if (acik && !model) $('cekim-cubuk').value = o; }).then(async m => {
    if (!acik) return; await m.setOptions({ runningMode: 'VIDEO' });
    if (!acik) return void m.setOptions({ runningMode: 'IMAGE' });
    $('cekim-cubuk').hidden = true; model = m; bak();
  }).catch(() => { if (acik) { yaz('İnternet bağlantısı yok, bekleniyor'); setTimeout(indir, 3000); } });
  $('cekim-cubuk').hidden = false; $('cekim-cubuk').value = 0; indir();
  return sonuc;
}

function netlik(t) {
  const k = document.createElement('canvas'); k.width = 480; k.height = Math.round(480 * t.height / t.width);
  const c = k.getContext('2d', { willReadFrequently: true }); c.drawImage(t, 0, 0, k.width, k.height);
  const { data: d, width: w, height: h } = c.getImageData(0, 0, k.width, k.height); let n = 0;
  for (let y = 1; y < h - 1; y += 2) for (let x = 1; x < w - 1; x += 2) { const i = (y * w + x) * 4 + 1; n += (4 * d[i] - d[i - 4] - d[i + 4] - d[i - 4 * w] - d[i + 4 * w]) ** 2; }
  return n;
}
