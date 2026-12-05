-- LAF Polisi Tidur: skema PostgreSQL/Supabase. Jalankan di Supabase > SQL Editor.

create table users (
  id bigint generated always as identity primary key,
  full_name varchar(100) not null,
  nim_or_nip varchar(30) not null unique,
  email varchar(100) not null unique,
  password_hash varchar(255) not null,
  role text not null check (role in ('mahasiswa','petugas_keamanan','staf_fasilitas')),
  created_at timestamptz default now()
);
insert into users (full_name, nim_or_nip, email, password_hash, role) values
('Budi Santoso','1242009001','budi.mhs@cakrawala.ac.id','demo123','mahasiswa'),
('Petugas Pos Utama','NIP-SEC-01','keamanan@cakrawala.ac.id','admin123','petugas_keamanan'),
('Staf Pengelola Fasilitas','NIP-FAC-02','fasilitas@cakrawala.ac.id','staf123','staf_fasilitas');

create table lost_reports (
  id bigint generated always as identity primary key,
  item_name varchar(120) not null,
  category varchar(50) not null,
  estimated_location varchar(120) not null,
  incident_time timestamptz not null,
  reporter_contact varchar(80) not null,
  status text default 'Menunggu Pencocokan' check (status in ('Menunggu Pencocokan','Ditemukan','Ditutup')),
  created_at timestamptz default now()
);

create table found_items (
  id bigint generated always as identity primary key,
  item_name varchar(120) not null,
  category varchar(50) not null,
  found_location varchar(120) not null,
  photo_url text,
  finder_contact varchar(80),
  rack_code varchar(20),
  is_high_value boolean default false,
  secret_characteristic text,
  status text default 'Menunggu Konfirmasi' check (status in ('Menunggu Konfirmasi','Tersimpan','Dalam Proses Verifikasi','Telah Diambil')),
  stored_at date,
  created_at timestamptz default now()
);

create table claims (
  id bigint generated always as identity primary key,
  found_item_id bigint not null references found_items(id),
  claimant_name varchar(100) not null,
  claimant_nim varchar(30) not null,
  claimant_contact varchar(80) not null,
  characteristic_desc text not null,
  proof_file_url text,
  claim_status text default 'Menunggu Verifikasi' check (claim_status in ('Menunggu Verifikasi','Disetujui','Ditolak')),
  created_at timestamptz default now()
);

create table handover_logs (
  id bigint generated always as identity primary key,
  found_item_id bigint not null references found_items(id),
  claim_id bigint references claims(id),
  officer_id bigint not null references users(id),
  receiver_name varchar(100) not null,
  receiver_identity varchar(50) not null,
  handover_time timestamptz not null,
  created_at timestamptz default now()
);

-- Log serah terima permanen: tidak bisa diubah atau dihapus (LAF-12)
create function block_handover_mutation() returns trigger language plpgsql as $$
begin raise exception 'handover_logs bersifat permanen dan tidak dapat diubah atau dihapus'; end $$;
create trigger handover_immutable before update or delete on handover_logs
for each row execute function block_handover_mutation();

-- Login demo: tabel users tidak dibuka ke publik, hanya lewat fungsi ini
create function demo_login(p_email text, p_password text)
returns table(id bigint, full_name text, nim_or_nip text, role text)
language sql security definer set search_path = public as $$
  select u.id, u.full_name, u.nim_or_nip, u.role from users u
  where u.email = p_email and u.password_hash = p_password
$$;
grant execute on function demo_login(text, text) to anon;

-- Row Level Security (versi demo praktikum; lihat README untuk catatan)
alter table users enable row level security;
alter table lost_reports enable row level security;
alter table found_items enable row level security;
alter table claims enable row level security;
alter table handover_logs enable row level security;

create policy lr_select on lost_reports for select using (true);
create policy lr_insert on lost_reports for insert with check (true);
create policy fi_select on found_items for select using (true);
create policy fi_insert on found_items for insert with check (true);
create policy fi_update on found_items for update using (true) with check (true);
create policy cl_select on claims for select using (true);
create policy cl_insert on claims for insert with check (true);
create policy cl_update on claims for update using (true) with check (true);
create policy hl_select on handover_logs for select using (true);
create policy hl_insert on handover_logs for insert with check (true);

-- Penyimpanan foto
insert into storage.buckets (id, name, public) values ('item-photos','item-photos',true) on conflict do nothing;
create policy photos_read on storage.objects for select using (bucket_id = 'item-photos');
create policy photos_upload on storage.objects for insert with check (bucket_id = 'item-photos');

-- Data contoh barang (stored_at relatif terhadap hari ini agar peringatan 30/60 hari langsung terlihat)
insert into found_items (item_name, category, found_location, finder_contact, rack_code, is_high_value, secret_characteristic, status, stored_at) values
('Dompet Kulit Hitam','Dokumen/Kartu','Kantin Utama','0811000001','RAK-A1',true,'Wallpaper foto kucing oranye, isi KTP atas nama Rina','Tersimpan', current_date - 65),
('iPhone 13 Biru','Elektronik','Perpustakaan Lt. 2','0811000002','RAK-A2',true,'Wallpaper pantai, casing bening retak di sudut kiri','Tersimpan', current_date - 35),
('Jam Tangan Hitam','Aksesori','Masjid Kampus','0811000003','RAK-B1',false,'Tali karet, ada goresan di kaca','Tersimpan', current_date - 40),
('Botol Minum Tosca','Lainnya','Lapangan Basket','0811000004','RAK-B2',false,'Stiker bintang di tutup','Tersimpan', current_date - 5),
('Kunci Motor Honda','Aksesori','Parkiran B','0811000005',null,false,null,'Menunggu Konfirmasi', null);
