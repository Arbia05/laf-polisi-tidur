/* LAF Polisi Tidur: aplikasi web (HTML + JS murni, tanpa build step) */
const { SUPABASE_URL, SUPABASE_ANON_KEY } = window.LAF_CONFIG;
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* Data sekunder & tersier (dummy statis) */
const DUMMY = {
  categories: ['Elektronik', 'Dokumen/Kartu', 'Aksesori', 'Lainnya'],
  locations: ['Pos Keamanan Utama (Gerbang Depan)', 'Pos Keamanan Gedung A', 'Pos Keamanan Parkiran B', 'Pos Keamanan Perpustakaan'],
  stats: [['128', 'Barang kembali ke pemilik'], ['92%', 'Laporan terselesaikan']],
  steps: ['Bawa barang ke pos keamanan terdekat.', 'Sebutkan bahwa Anda sudah mengisi laporan di website ini.', 'Petugas akan mengonfirmasi dan memberi Kode Rak penyimpanan.'],
  faq: [
    ['Bagaimana cara mengklaim barang?', 'Buka Katalog, pilih barang, tekan Klaim Barang, lalu isi ciri khusus yang hanya diketahui pemilik.'],
    ['Mengapa foto barang diburamkan?', 'Barang bernilai tinggi disamarkan agar tidak ada yang mengklaim secara palsu.'],
    ['Berapa lama barang disimpan?', 'Peringatan muncul di 30 hari dan 60 hari. Setelah itu barang bisa didonasikan atau dimusnahkan.']
  ]
};
const ICON = { 'Elektronik': '📱', 'Dokumen/Kartu': '🪪', 'Aksesori': '⌚', 'Lainnya': '🎒' };
const COLS = 'id,item_name,category,found_location,photo_url,rack_code,is_high_value,status,stored_at';
const STATUSES = ['Tersimpan', 'Dalam Proses Verifikasi', 'Telah Diambil'];
let user = null; try { user = JSON.parse(localStorage.getItem('laf_user')); } catch (e) {}
let dashTab = 'q', expTh = 30;

/* Helper */
const days = d => d ? Math.floor((Date.now() - new Date(d).getTime()) / 864e5) : 0;
const today = () => new Date().toISOString().slice(0, 10);
const nowLocal = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
const fmt = d => d ? new Date(d).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '-';
const catOpts = () => DUMMY.categories.map(c => `<option>${c}</option>`).join('');
function badge(s) {
  const c = { 'Tersimpan': 'cyan', 'Dalam Proses Verifikasi': 'lav', 'Telah Diambil': 'lime', 'Ditemukan': 'cyan', 'Ditutup': 'lime', 'Menunggu Verifikasi': 'lav', 'Disetujui': 'cyan', 'Ditolak': 'red' }[s] || 'grey';
  return `<span class="pill ${c}">${esc(s)}</span>`;
}
const expBadge = n => n >= 60 ? '<span class="pill red">Peringatan Merah (≥ 60 Hari)</span>' : n >= 30 ? '<span class="pill or">Peringatan Oranye (≥ 30 Hari)</span>' : '<span class="pill cyan">Aman</span>';
function toast(m, err) { const t = $('#toast'); t.textContent = m; t.className = 'show' + (err ? ' err' : ''); clearTimeout(toast.t); toast.t = setTimeout(() => t.className = '', 3500); }
function bind(sel, fn) {
  document.querySelectorAll(sel).forEach(f => f.addEventListener('submit', async e => {
    e.preventDefault();
    const b = f.querySelector('button[type=submit]'); if (b) b.disabled = true;
    try { await fn(new FormData(f), f, e.submitter); } catch (x) { toast(x.message || 'Terjadi kesalahan, coba lagi.', 1); } finally { if (b) b.disabled = false; }
  }));
}
async function upload(file) {
  if (!file || !file.size) return null;
  const path = Date.now() + '-' + file.name.replace(/[^\w.]/g, '_');
  const { error } = await sb.storage.from('item-photos').upload(path, file);
  if (error) throw error;
  return sb.storage.from('item-photos').getPublicUrl(path).data.publicUrl;
}
const must = r => { if (r.error) throw r.error; return r.data; };

/* Navbar */
function renderNav(p, a) {
  const L = [['#/', 'Katalog', p === ''], ['#/lapor/hilang', 'Lapor Hilang', a === 'hilang'], ['#/lapor/temuan', 'Lapor Temuan', a === 'temuan'], ['#/lapor/status', 'Cek Status', a === 'status']];
  const staff = user && user.role !== 'mahasiswa';
  $('#nav').innerHTML = `<div class="in"><a class="logo" href="#/">LAF Polisi Tidur<span>.</span></a>
  <nav class="menu">${L.map(l => `<a href="${l[0]}" class="${l[2] ? 'on' : ''}">${l[1]}</a>`).join('')}${staff ? `<a href="#/dasbor" class="${p === 'dasbor' ? 'on' : ''}">Dasbor</a>` : ''}</nav>
  ${user ? `<button class="pill-btn" id="out">Keluar (${esc(user.full_name.split(' ')[0])})</button>` : '<a class="pill-btn" href="#/login">Log in</a>'}</div>`;
  const o = $('#out'); if (o) o.onclick = () => { user = null; localStorage.removeItem('laf_user'); location.hash = '#/'; };
}

/* 1. Beranda & Katalog */
function card(i) {
  const hv = i.is_high_value, gone = i.status === 'Telah Diambil';
  return `<article class="card"><div class="thumb">${i.photo_url ? `<img class="${hv ? 'blur' : ''}" src="${esc(i.photo_url)}" alt="">` : `<span class="ico ${hv ? 'blur' : ''}">${ICON[i.category] || '🎒'}</span>`}${hv ? '<span class="lock">🔒 Bernilai tinggi</span>' : ''}</div>
  <div class="cb"><h3>${esc(i.item_name)}</h3><p class="mut sm">📍 ${esc(i.found_location)}</p><p class="mut sm">${esc(i.category)}${i.rack_code ? ' · ' + esc(i.rack_code) : ''}</p>
  <div class="row">${badge(i.status)}<a class="btn" ${gone ? 'aria-disabled="true" style="opacity:.45;pointer-events:none"' : `href="#/barang/${i.id}"`}>Klaim Barang</a></div></div></article>`;
}
async function home() {
  const items = must(await sb.from('found_items').select(COLS).neq('status', 'Menunggu Konfirmasi').order('created_at', { ascending: false })) || [];
  $('#app').innerHTML = `<section class="hero"><div><h1>Barang hilang? <mark>Temukan</mark> kembali di sini.</h1>
  <p>Satu portal untuk melapor, mencari, dan mengklaim barang hilang di Universitas Cakrawala, tanpa grup WhatsApp.</p>
  <button class="cta" id="go">Cari barang</button>
  <div class="stats">${DUMMY.stats.map(s => `<div><b>${s[0]}</b><span>${s[1]}</span></div>`).join('')}</div></div>
  <div class="art" aria-hidden="true"><i>🔎</i><i>🎒</i><i>📱</i></div></section>
  <section class="wrap" id="katalog"><h2 style="margin:24px 0 12px">Katalog barang temuan</h2>
  <div class="filters"><input id="q" placeholder="Cari nama barang atau lokasi"><select id="cat"><option value="">Semua kategori</option>${catOpts()}</select>
  <select id="st"><option value="">Semua status</option>${STATUSES.map(s => `<option>${s}</option>`).join('')}</select></div>
  <div class="grid" id="grid"></div>
  <h2 style="margin:16px 0 12px">Pertanyaan umum</h2>${DUMMY.faq.map(f => `<details><summary>${f[0]}</summary><p class="mut">${f[1]}</p></details>`).join('')}</section>`;
  const paint = () => {
    const q = $('#q').value.toLowerCase(), c = $('#cat').value, s = $('#st').value;
    const r = items.filter(i => (!q || (i.item_name + ' ' + i.found_location).toLowerCase().includes(q)) && (!c || i.category === c) && (!s || i.status === s));
    $('#grid').innerHTML = r.map(card).join('') || '<p class="empty full">Tidak ada barang yang cocok. Ubah kata kunci atau filter.</p>';
  };
  ['#q', '#cat', '#st'].forEach(s => $(s).addEventListener('input', paint)); paint();
  $('#go').onclick = () => $('#katalog').scrollIntoView({ behavior: 'smooth' });
  if (SUPABASE_URL.includes('YOUR-PROJECT')) toast('Isi config.js dengan URL dan anon key Supabase.', 1);
}

/* 2. Detail & Klaim Barang (LAF-11) */
async function detail(id) {
  const { data: i } = await sb.from('found_items').select(COLS).eq('id', id).maybeSingle();
  if (!i || i.status === 'Menunggu Konfirmasi') { $('#app').innerHTML = '<p class="empty">Barang tidak ditemukan. <a href="#/">Kembali ke katalog</a></p>'; return; }
  const hv = i.is_high_value, gone = i.status === 'Telah Diambil';
  const sec = hv ? null : (await sb.from('found_items').select('secret_characteristic').eq('id', id).eq('is_high_value', false).maybeSingle()).data;
  const m = user && user.role === 'mahasiswa' ? user : {};
  $('#app').innerHTML = `<section class="wrap"><a href="#/" class="mut">Kembali ke katalog</a><h1 class="t">${esc(i.item_name)}</h1>
  <div class="two"><div class="card"><div class="thumb" style="height:260px">${i.photo_url ? `<img class="${hv ? 'blur' : ''}" src="${esc(i.photo_url)}" alt="">` : `<span class="ico ${hv ? 'blur' : ''}">${ICON[i.category] || '🎒'}</span>`}${hv ? '<span class="lock">🔒 Bernilai tinggi</span>' : ''}</div>
  <div class="cb"><p>${badge(i.status)}</p><p class="mut">📍 ${esc(i.found_location)}<br>Kategori: ${esc(i.category)}<br>Kode Rak: ${esc(i.rack_code || '-')}</p>
  <p>${hv ? '🔒 Ciri khusus disembunyikan untuk mencegah klaim palsu.' : esc((sec && sec.secret_characteristic) || 'Tidak ada ciri tambahan.')}</p></div></div>
  <form class="box" id="cf"><h3 style="margin-bottom:14px">Ajukan klaim kepemilikan</h3>${gone ? '<p class="empty">Barang ini sudah diambil, klaim dikunci.</p>' : `<div class="fgrid">
  <label>Nama lengkap<input name="n" required value="${esc(m.full_name || '')}"></label><label>NIM<input name="nim" required value="${esc(m.nim_or_nip || '')}"></label>
  <label class="full">Kontak (WhatsApp/email)<input name="k" required></label>
  <label class="full">Ciri khusus${hv ? ' (wajib)' : ''}<textarea name="d" rows="3" ${hv ? 'required' : ''} placeholder="Contoh: wallpaper HP, isi dompet, goresan khusus"></textarea></label>
  <label class="full">Bukti kepemilikan (foto, opsional)<input type="file" name="f" accept="image/*"></label>
  <button class="btn full" type="submit">Kirim klaim</button></div>`}</form></div></section>`;
  bind('#cf', async (d, f) => {
    const proof = await upload(d.get('f'));
    if (hv && !d.get('d').trim() && !proof) throw new Error('Barang bernilai tinggi wajib diisi ciri khusus atau bukti kepemilikan.');
    must(await sb.from('claims').insert({ found_item_id: i.id, claimant_name: d.get('n'), claimant_nim: d.get('nim'), claimant_contact: d.get('k'), characteristic_desc: d.get('d').trim() || '-', proof_file_url: proof }));
    must(await sb.from('found_items').update({ status: 'Dalam Proses Verifikasi' }).eq('id', i.id));
    f.innerHTML = '<div class="ok"><b>Klaim terkirim.</b> Petugas akan memverifikasi ciri khusus Anda. Bawa kartu identitas saat mengambil barang.</div>';
    toast('Klaim terkirim');
  });
}

/* 3. Portal Pelaporan (LAF-5 & LAF-6) */
async function report(tab) {
  tab = ['hilang', 'temuan', 'status'].includes(tab) ? tab : 'hilang';
  const T = [['hilang', 'Lapor Kehilangan'], ['temuan', 'Lapor Penemuan'], ['status', 'Cek Status']];
  const forms = {
    hilang: `<form class="box" id="f"><div class="fgrid"><label>Nama barang<input name="n" required></label><label>Kategori<select name="c">${catOpts()}</select></label>
    <label>Perkiraan lokasi hilang<input name="l" required></label><label>Waktu kejadian<input type="datetime-local" name="t" required value="${nowLocal()}"></label>
    <label class="full">Kontak pelapor (WhatsApp/email)<input name="k" required></label><button class="btn full" type="submit">Kirim laporan kehilangan</button></div><div id="res"></div></form>`,
    temuan: `<form class="box" id="f"><div class="fgrid"><label>Nama barang<input name="n" required></label><label>Kategori<select name="c">${catOpts()}</select></label>
    <label>Lokasi penemuan<input name="l" required></label><label>Kontak penemu (opsional)<input name="k"></label>
    <label>Pos keamanan tujuan<select name="p">${DUMMY.locations.map(l => `<option>${l}</option>`).join('')}</select></label><label>Foto barang<input type="file" name="f" accept="image/*"></label>
    <button class="btn full" type="submit">Kirim laporan penemuan</button></div><div id="res"></div></form>`,
    status: `<form class="box" id="f"><div class="fgrid"><label class="full">Kontak yang Anda pakai saat melapor<input name="k" required></label><button class="btn full" type="submit">Cek status</button></div><div id="res"></div></form>`
  };
  $('#app').innerHTML = `<section class="wrap"><h1 class="t">Portal pelaporan</h1><div class="tabs">${T.map(t => `<a href="#/lapor/${t[0]}" class="${t[0] === tab ? 'on' : ''}">${t[1]}</a>`).join('')}</div>${forms[tab]}</section>`;
  bind('#f', async (d, f) => {
    const res = $('#res');
    if (tab === 'hilang') {
      const r = must(await sb.from('lost_reports').insert({ item_name: d.get('n'), category: d.get('c'), estimated_location: d.get('l'), incident_time: new Date(d.get('t')).toISOString(), reporter_contact: d.get('k') }).select().single());
      res.innerHTML = `<div class="ok"><b>Laporan #${r.id} tersimpan.</b> Status: ${badge(r.status)}<br>Simpan kontak Anda untuk mengecek status laporan.</div>`; f.reset();
    } else if (tab === 'temuan') {
      const photo = await upload(d.get('f'));
      must(await sb.from('found_items').insert({ item_name: d.get('n'), category: d.get('c'), found_location: d.get('l'), finder_contact: d.get('k') || null, photo_url: photo }));
      res.innerHTML = `<div class="ok"><b>Terima kasih! Laporan masuk antrean konfirmasi petugas.</b><ol style="margin:8px 0 0 18px"><li>Serahkan barang ke <b>${esc(d.get('p'))}</b>.</li>${DUMMY.steps.slice(1).map(s => `<li>${s}</li>`).join('')}</ol></div>`; f.reset();
    } else {
      const k = d.get('k').trim();
      const lost = must(await sb.from('lost_reports').select('*').eq('reporter_contact', k).order('created_at', { ascending: false })) || [];
      const found = must(await sb.from('found_items').select('id,item_name,status,rack_code,created_at').eq('finder_contact', k).order('created_at', { ascending: false })) || [];
      const rows = [...lost.map(r => [`Kehilangan #${r.id}`, r.item_name, badge(r.status), fmt(r.created_at)]), ...found.map(r => [`Penemuan #${r.id}`, r.item_name, badge(r.status), fmt(r.created_at)])];
      res.innerHTML = rows.length ? `<div class="tw" style="margin-top:16px"><table><tr><th>Laporan</th><th>Barang</th><th>Status</th><th>Dikirim</th></tr>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</table></div>` : '<p class="empty">Belum ada laporan dengan kontak ini. Pastikan penulisannya sama persis.</p>';
    }
  });
}

/* Login */
function login() {
  $('#app').innerHTML = `<section class="wrap" style="max-width:480px"><h1 class="t">Log in</h1><form class="box" id="f"><div class="fgrid"><label class="full">Email<input type="email" name="e" required></label>
  <label class="full">Kata sandi<input type="password" name="p" required></label><button class="btn full" type="submit">Log in</button></div></form>
  <div class="box sm mut"><b>Akun demo</b><br>Mahasiswa: budi.mhs@cakrawala.ac.id / demo123<br>Petugas: keamanan@cakrawala.ac.id / admin123<br>Staf fasilitas: fasilitas@cakrawala.ac.id / staf123</div></section>`;
  bind('#f', async d => {
    const r = must(await sb.rpc('demo_login', { p_email: d.get('e').trim(), p_password: d.get('p') }));
    if (!r || !r.length) throw new Error('Email atau kata sandi salah.');
    user = r[0]; localStorage.setItem('laf_user', JSON.stringify(user));
    location.hash = user.role === 'mahasiswa' ? '#/' : '#/dasbor';
  });
}

/* 4. Dasbor Internal (LAF-8, LAF-9, LAF-12) */
async function dash() {
  if (!user || user.role === 'mahasiswa') { location.hash = '#/login'; return; }
  const T = user.role === 'staf_fasilitas' ? [['exp', 'Monitoring Kedaluwarsa'], ['log', 'Log Serah Terima']] : [['q', 'Antrean Konfirmasi'], ['inv', 'Inventaris'], ['claim', 'Verifikasi Klaim'], ['log', 'Log Serah Terima']];
  if (!T.some(t => t[0] === dashTab)) dashTab = T[0][0];
  $('#app').innerHTML = `<section class="wrap"><h1 class="t">Dasbor ${user.role === 'staf_fasilitas' ? 'staf fasilitas' : 'petugas keamanan'}</h1><div class="tabs">${T.map(t => `<button data-t="${t[0]}" class="${t[0] === dashTab ? 'on' : ''}">${t[1]}</button>`).join('')}</div><div id="pane"></div></section>`;
  document.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { dashTab = b.dataset.t; dash(); });
  await ({ q: paneQ, inv: paneInv, claim: paneClaim, log: paneLog, exp: paneExp })[dashTab]($('#pane'));
}
async function paneQ(el) {
  const r = must(await sb.from('found_items').select('*').eq('status', 'Menunggu Konfirmasi').order('created_at')) || [];
  el.innerHTML = r.map(i => `<form class="box qf" data-id="${i.id}"><b>${esc(i.item_name)}</b> ${badge(i.status)}<p class="mut sm">${esc(i.category)} · 📍 ${esc(i.found_location)} · Kontak: ${esc(i.finder_contact || '-')}</p>${i.photo_url ? `<img class="mini" src="${esc(i.photo_url)}" alt="">` : ''}
  <div class="fgrid" style="margin-top:12px"><label>Kode Rak<input name="r" placeholder="RAK-A1" required></label><label class="chk"><input type="checkbox" name="hv"> Barang bernilai tinggi</label>
  <label class="full">Ciri khusus tersembunyi<textarea name="s" rows="2" placeholder="Wallpaper, isi dompet, goresan"></textarea></label><button class="btn" type="submit">Konfirmasi dan simpan</button></div></form>`).join('') || '<p class="empty">Tidak ada laporan yang menunggu konfirmasi.</p>';
  bind('.qf', async (d, f) => {
    must(await sb.from('found_items').update({ rack_code: d.get('r').trim().toUpperCase(), is_high_value: !!d.get('hv'), secret_characteristic: d.get('s').trim() || null, status: 'Tersimpan', stored_at: today() }).eq('id', f.dataset.id));
    toast('Barang tersimpan'); dash();
  });
}
async function paneInv(el) {
  const r = must(await sb.from('found_items').select('*').neq('status', 'Menunggu Konfirmasi').order('id')) || [];
  el.innerHTML = `<div class="tw"><table><tr><th>Barang</th><th>Kode Rak</th><th>Bernilai tinggi</th><th>Status</th></tr>${r.map(i => `<tr><td>${esc(i.item_name)}</td><td>${esc(i.rack_code || '-')}</td><td>${i.is_high_value ? 'Ya' : 'Tidak'}</td>
  <td>${i.status === 'Telah Diambil' ? badge(i.status) + ' 🔒' : `<select data-id="${i.id}">${STATUSES.map(s => `<option ${s === i.status ? 'selected' : ''}>${s}</option>`).join('')}</select>`}</td></tr>`).join('')}</table></div>`;
  el.querySelectorAll('select').forEach(s => s.onchange = async () => {
    const e = (await sb.from('found_items').update({ status: s.value }).eq('id', s.dataset.id)).error;
    toast(e ? e.message : 'Status diperbarui: ' + s.value, !!e); if (!e && s.value === 'Telah Diambil') dash();
  });
}
async function paneClaim(el) {
  const r = must(await sb.from('claims').select('*, found_items(item_name,secret_characteristic,rack_code)').eq('claim_status', 'Menunggu Verifikasi').order('created_at')) || [];
  el.innerHTML = r.map(c => `<form class="box cf" data-id="${c.id}" data-item="${c.found_item_id}"><b>${esc(c.found_items.item_name)}</b> ${badge(c.claim_status)} <span class="mut sm">Rak: ${esc(c.found_items.rack_code || '-')}</span>
  <div class="two" style="margin:12px 0"><div><b class="sm">Ciri dari pengklaim</b><p>${esc(c.characteristic_desc)}</p>${c.proof_file_url ? `<a href="${esc(c.proof_file_url)}" target="_blank" rel="noopener">Lihat bukti</a>` : ''}</div><div><b class="sm">Ciri tercatat petugas</b><p>${esc(c.found_items.secret_characteristic || '-')}</p></div></div>
  <div class="fgrid"><label>Nama lengkap pengambil<input name="n" required value="${esc(c.claimant_name)}"></label><label>NIM/Identitas<input name="i" required value="${esc(c.claimant_nim)}"></label>
  <label>Waktu pengambilan<input type="datetime-local" name="t" required value="${nowLocal()}"></label><div style="align-self:end;display:flex;gap:8px"><button class="btn" type="submit" value="ok">Setujui dan catat</button><button class="btn sec" type="submit" value="no" formnovalidate>Tolak</button></div></div></form>`).join('') || '<p class="empty">Tidak ada klaim yang menunggu verifikasi.</p>';
  bind('.cf', async (d, f, sub) => {
    const cid = f.dataset.id, iid = f.dataset.item;
    if (sub && sub.value === 'no') {
      must(await sb.from('claims').update({ claim_status: 'Ditolak' }).eq('id', cid)); must(await sb.from('found_items').update({ status: 'Tersimpan' }).eq('id', iid)); toast('Klaim ditolak'); return dash();
    }
    must(await sb.from('handover_logs').insert({ found_item_id: iid, claim_id: cid, officer_id: user.id, receiver_name: d.get('n'), receiver_identity: d.get('i'), handover_time: new Date(d.get('t')).toISOString() }));
    must(await sb.from('claims').update({ claim_status: 'Disetujui' }).eq('id', cid));
    must(await sb.from('found_items').update({ status: 'Telah Diambil' }).eq('id', iid));
    toast('Serah terima tercatat permanen'); dash();
  });
}
async function paneLog(el) {
  const r = must(await sb.from('handover_logs').select('*, found_items(item_name)').order('created_at', { ascending: false })) || [];
  el.innerHTML = r.length ? `<p class="mut sm" style="margin-bottom:10px">Catatan ini permanen dan tidak bisa diubah atau dihapus.</p><div class="tw"><table><tr><th>Barang</th><th>Pengambil</th><th>NIM/Identitas</th><th>Waktu pengambilan</th></tr>${r.map(l => `<tr><td>${esc(l.found_items.item_name)}</td><td>${esc(l.receiver_name)}</td><td>${esc(l.receiver_identity)}</td><td>${fmt(l.handover_time)}</td></tr>`).join('')}</table></div>` : '<p class="empty">Belum ada serah terima tercatat.</p>';
}
async function paneExp(el) {
  const all = must(await sb.from('found_items').select('*').in('status', ['Tersimpan', 'Dalam Proses Verifikasi']).not('stored_at', 'is', null).order('stored_at')) || [];
  const r = all.map(i => ({ ...i, d: days(i.stored_at) })).filter(i => i.d >= expTh);
  el.innerHTML = `<div class="tabs"><button data-th="30" class="${expTh === 30 ? 'on' : ''}">Batas 30 hari</button><button data-th="60" class="${expTh === 60 ? 'on' : ''}">Batas 60 hari</button><button class="btn" id="csv" style="margin-left:auto">Ekspor CSV</button></div>
  ${r.length ? `<div class="tw"><table><tr><th>Barang</th><th>Kode Rak</th><th>Disimpan</th><th>Lama</th><th>Peringatan</th></tr>${r.map(i => `<tr><td>${esc(i.item_name)}</td><td>${esc(i.rack_code || '-')}</td><td>${esc(i.stored_at)}</td><td>${i.d} hari</td><td>${expBadge(i.d)}</td></tr>`).join('')}</table></div>` : '<p class="empty">Tidak ada barang yang mencapai batas ini.</p>'}`;
  el.querySelectorAll('[data-th]').forEach(b => b.onclick = () => { expTh = +b.dataset.th; dash(); });
  $('#csv').onclick = () => {
    if (!r.length) return toast('Tidak ada data untuk diekspor', 1);
    const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const lines = [['ID', 'Nama Barang', 'Kategori', 'Kode Rak', 'Tanggal Disimpan', 'Hari', 'Peringatan'].map(q).join(','), ...r.map(i => [i.id, i.item_name, i.category, i.rack_code, i.stored_at, i.d, i.d >= 60 ? 'Merah' : 'Oranye'].map(q).join(','))];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv' }));
    a.download = `barang-kedaluwarsa-${expTh}hari-${today()}.csv`; a.click();
  };
}

/* Router */
const routes = { '': home, barang: detail, lapor: report, login, dasbor: dash };
async function route() {
  const [p = '', a] = location.hash.replace('#/', '').replace('#', '').split('/');
  renderNav(p, a);
  $('#app').innerHTML = '<p class="empty">Memuat…</p>';
  try { await (routes[p] || home)(a); } catch (e) { $('#app').innerHTML = `<p class="empty">Gagal memuat data: ${esc(e.message)}<br>Periksa config.js dan pastikan supabase.sql sudah dijalankan.</p>`; }
  window.scrollTo(0, 0);
}
addEventListener('hashchange', route); route();
