# LAF Polisi Tidur

Lost and Found web responsif untuk Universitas Cakrawala (Kelompok 4, Sprint 2).
HTML + JavaScript murni, tanpa build step. Database dan penyimpanan foto di Supabase, hosting di Vercel.

## Setup
1. **Supabase**: buat project, buka *SQL Editor*, tempel isi `supabase.sql`, lalu *Run*. Skema, akun demo, data contoh, dan bucket foto `item-photos` ikut dibuat.
2. **config.js**: isi `SUPABASE_URL` dan `SUPABASE_ANON_KEY` dari *Project Settings > API*.
3. **GitHub**: `git init && git add . && git commit -m "LAF Polisi Tidur" && git push` ke repo Anda.
4. **Vercel**: *Add New Project*, import repo, Framework Preset **Other**, tanpa Build Command. Klik Deploy.

## Akun demo
| Peran | Email | Kata sandi |
|---|---|---|
| Mahasiswa | budi.mhs@cakrawala.ac.id | demo123 |
| Petugas keamanan | keamanan@cakrawala.ac.id | admin123 |
| Staf fasilitas | fasilitas@cakrawala.ac.id | staf123 |

## Alur demo (PRD bagian 6)
Lapor Temuan (LAF-6) → Dasbor petugas: konfirmasi + Kode Rak (LAF-8) → Katalog: klaim barang bernilai tinggi (LAF-11) → Dasbor petugas: verifikasi + log serah terima (LAF-12) → Dasbor staf: filter 30/60 hari + Ekspor CSV (LAF-9).

## Catatan keamanan (versi demo praktikum)
- Login memakai tabel `users` bawaan PRD dengan kata sandi teks biasa, hanya untuk demo. Untuk produksi, pakai Supabase Auth dan hash kata sandi.
- Kebijakan RLS membuka akses baca/tulis ke anon key agar demo berjalan tanpa Supabase Auth. Pembatasan peran saat ini hanya di sisi antarmuka.
- `handover_logs` dilindungi trigger di database sehingga tidak bisa diubah atau dihapus, termasuk lewat API.
