import { kartelaCiz, BITISLER } from './boya.js';

const $ = id => document.getElementById(id);
let veri, duzenlenen = null; // duzenlenen: listedeki renk nesnesi

$('r-bitis').append(...Object.entries(BITISLER).map(([k, v]) => new Option(v, k)));
const yayindaki = async () => { const y = await fetch('renkler.json', { cache: 'no-store' }); if (!y.ok) throw new Error(y.status); return y.json(); };

function sakla(mesaj) {
  try { localStorage.setItem('oje-taslak', JSON.stringify(veri)); $('durum').textContent = mesaj; }
  catch { $('durum').textContent = 'Bu tarayıcı taslağı saklayamıyor. Sayfayı kapatmadan dosyayı indir.'; }
}

function formdaki() {
  const r = { kod: $('r-kod').value.trim(), ad: $('r-ad').value.trim(), renk: $('r-renk').value, bitis: $('r-bitis').value, stokta: duzenlenen?.stokta ?? true };
  if (r.bitis === 'french') r.uc = $('r-uc').value;
  return r;
}
function onizle() { $('uc-alan').hidden = $('r-bitis').value !== 'french'; kartelaCiz($('onizleme'), formdaki()); }

function listele() {
  const v = veri.renkler;
  $('sayi').textContent = `${v.filter(r => r.stokta !== false).length} renk stokta`;
  $('ornek-sil').hidden = !v.some(r => r.ornek);
  $('liste').replaceChildren(...v.map(r => {
    const li = document.createElement('li'), k = document.createElement('canvas'), m = document.createElement('div'), b = document.createElement('b'), s = document.createElement('span');
    k.width = 60; k.height = 94; kartelaCiz(k, r);
    b.textContent = r.ad; s.textContent = `${r.kod} · ${BITISLER[r.bitis]}`; m.append(b, s);
    const l = document.createElement('label'), c = document.createElement('input'); l.className = 'anahtar'; c.type = 'checkbox'; c.checked = r.stokta !== false; l.append(c, 'Stokta');
    c.onchange = () => { r.stokta = c.checked; sakla('Kaydedildi, henüz yayında değil.'); listele(); };
    const d = document.createElement('button'); d.textContent = 'Düzenle'; d.setAttribute('aria-label', r.ad + ' rengini düzenle'); d.onclick = () => duzenle(r);
    if (r.stokta === false) k.className = m.className = 'yok';
    li.append(k, m, l, d); return li;
  }));
}

function duzenle(r) {
  duzenlenen = r; $('hata').textContent = '';
  $('b-renk').textContent = r ? 'Rengi düzenle' : 'Renk ekle';
  $('r-kaydet').textContent = r ? 'Kaydet' : 'Kartelaya ekle';
  $('r-vazgec').hidden = !r; $('r-sil')?.remove();
  $('r-ad').value = r?.ad ?? ''; $('r-kod').value = r?.kod ?? '';
  if (r) {
    $('r-renk').value = r.renk; $('r-bitis').value = r.bitis; $('r-uc').value = r.uc ?? '#ffffff';
    const s = document.createElement('button'); s.type = 'button'; s.id = 'r-sil'; s.className = 'ikinci'; s.textContent = 'Sil';
    s.onclick = () => { veri.renkler = veri.renkler.filter(q => q !== r); sakla(`${r.ad} silindi, henüz yayında değil.`); duzenle(null); listele(); };
    $('r-vazgec').after(s);
    $('b-renk').scrollIntoView({ block: 'start' }); $('r-ad').focus({ preventScroll: true });
  }
  onizle();
}

$('form').addEventListener('input', onizle);
$('form').addEventListener('submit', e => {
  e.preventDefault(); const r = formdaki(), h = m => { $('hata').textContent = m; };
  if (!r.ad) { $('r-ad').focus(); return h('Rengin adını yaz.'); }
  if (!r.kod) { $('r-kod').focus(); return h('Rengin kodunu yaz. Müşteri stüdyoda bu kodu söyler.'); }
  if (veri.renkler.some(q => q !== duzenlenen && q.kod.toLowerCase() === r.kod.toLowerCase())) { $('r-kod').focus(); return h(`${r.kod} kodu başka bir renkte kullanılıyor.`); }
  if (duzenlenen) veri.renkler[veri.renkler.indexOf(duzenlenen)] = r; else veri.renkler.unshift(r);
  sakla(`${r.ad} kaydedildi, henüz yayında değil.`); duzenle(null); listele();
});
$('r-vazgec').onclick = () => duzenle(null);
$('ornekleri-sil').onclick = () => { veri.renkler = veri.renkler.filter(r => !r.ornek); sakla('Örnek renkler silindi, henüz yayında değil.'); duzenle(null); listele(); };
for (const [i, k] of [['s-ad', 'ad'], ['s-wa', 'whatsapp']]) $(i).oninput = () => { veri.studyo[k] = $(i).value.trim(); sakla('Kaydedildi, henüz yayında değil.'); };

/* fotoğraftan renk */
$('r-foto').onclick = () => { $('r-dosya').value = ''; $('r-dosya').click(); };
$('r-dosya').onchange = async e => {
  const url = URL.createObjectURL(e.target.files[0]), i = new Image(), t = $('r-tuval'); i.src = url;
  try { await i.decode(); } catch { $('hata').textContent = 'Bu fotoğraf açılamadı. JPEG ya da PNG seç.'; return; } finally { URL.revokeObjectURL(url); }
  const k = Math.min(1, 900 / Math.max(i.naturalWidth, i.naturalHeight)); t.width = i.naturalWidth * k; t.height = i.naturalHeight * k;
  t.getContext('2d', { willReadFrequently: true }).drawImage(i, 0, 0, t.width, t.height); t.hidden = false; $('hata').textContent = '';
};
$('r-tuval').onclick = e => { // dokunulan yerin çevresindeki 13×13 pikselin ortancası: parlama ve gren rengi bozmasın
  const t = $('r-tuval'), r = t.getBoundingClientRect(), x = (e.clientX - r.left) * t.width / r.width, y = (e.clientY - r.top) * t.height / r.height;
  const d = t.getContext('2d', { willReadFrequently: true }).getImageData(Math.max(0, Math.min(t.width - 13, x - 6)), Math.max(0, Math.min(t.height - 13, y - 6)), 13, 13).data;
  $('r-renk').value = '#' + [0, 1, 2].map(k => { const a = []; for (let i = k; i < d.length; i += 4) a.push(d[i]); return a.sort((p, q) => p - q)[a.length >> 1].toString(16).padStart(2, '0'); }).join('');
  onizle();
};

/* yayın */
$('indir').onclick = () => {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(veri, null, 2) + '\n'], { type: 'application/json' })); a.download = 'renkler.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000); $('durum').textContent = 'Dosya indi. Yayına almak için siteye yükle.';
};
$('dene-ac').onclick = () => sakla('');
$('geri').onclick = async () => {
  if (!$('geri').dataset.emin) { $('geri').dataset.emin = 1; $('geri').textContent = 'Bu cihazdaki değişiklikler silinsin mi? Evet, sil'; return; }
  try { localStorage.removeItem('oje-taslak'); } catch { /* yok */ }
  delete $('geri').dataset.emin; $('geri').textContent = 'Yayındakine dön'; await basla();
};

async function basla() {
  let taslak = null; try { taslak = JSON.parse(localStorage.getItem('oje-taslak')); } catch { /* yok */ }
  veri = taslak ?? await yayindaki();
  $('durum').textContent = taslak ? 'Bu cihazda yayınlanmamış değişiklikler olabilir.' : 'Yayındaki kartela açık.';
  $('s-ad').value = veri.studyo.ad; $('s-wa').value = veri.studyo.whatsapp ?? '';
  duzenle(null); listele();
}
basla().catch(() => { $('durum').textContent = 'Kartela yüklenemedi. Sayfayı yenile.'; });
