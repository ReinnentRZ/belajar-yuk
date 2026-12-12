# Panduan Deploy Homelab (Docker Compose)

Website E-Learning ini dirancang untuk berjalan penuh di server homelab menggunakan Docker Compose (`web` Next.js App Router + `db` PostgreSQL 16 + volume lokal `/app/uploads`).

## 1. Persiapan Environment

1. Salin file contoh konfigurasi environment:
   ```bash
   cp .env.example .env
   ```
2. Edit `.env` dan sesuaikan minimal variabel berikut:
   - `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` (dan pastikan kredensial pada `DATABASE_URL` sesuai, dengan host `@db:5432` di dalam Docker Compose)
   - `AUTH_SECRET`: **WAJIB** diganti dengan string acak 32+ karakter (misalnya `openssl rand -hex 32`) **sebelum** menjalankan `docker compose up -d --build`. Runtime produksi (`NODE_ENV=production`) menolak nilai placeholder `ganti-dengan-secret-acak-minimal-32-karakter` atau nilai kosong dan akan gagal start jika belum diganti.
   - `APP_PORT`: port host Docker Compose (bawaan `3005`, sehingga aplikasi diakses lewat port `3005` tanpa bentrok dengan layanan di port `3000`)
   - `APP_URL`: gunakan `http://<IP-HOMELAB>:3005` untuk akses LAN, atau `https://domain-anda.com` saat Cloudflare Tunnel aktif
   - `SEED_ADMIN_EMAIL` & `SEED_ADMIN_PASSWORD`: akun Admin awal yang dibuat otomatis saat container pertama kali berjalan

### Ringkasan Variabel Environment

| Variabel | Wajib | Keterangan |
|---|---|---|
| `DATABASE_URL` | Ya | URL koneksi PostgreSQL (di `docker-compose.yml` otomatis diarahkan ke service `db`) |
| `AUTH_SECRET` | Ya | Secret penandatanganan session JWT (`HttpOnly` cookie); wajib diganti dengan secret acak 32+ karakter (`openssl rand -hex 32`) sebelum `docker compose up -d --build` karena runtime produksi menolak placeholder |
| `APP_URL` | Ya | URL publik aplikasi untuk tautan reset password & callback Google OAuth |
| `UPLOAD_ROOT` | Ya | Direktori penyimpanan upload lokal (di Docker Compose: `/app/uploads`) |
| `SEED_ADMIN_EMAIL` | Opsional | Email Admin awal saat seed (bawaan: `admin@belajaryuk.local`) |
| `SEED_ADMIN_PASSWORD` | Opsional | Password Admin awal saat seed (bawaan: `Admin123!`) |
| `GOOGLE_CLIENT_ID` | Opsional | Client ID Google OAuth (kosongkan jika belum dipakai) |
| `GOOGLE_CLIENT_SECRET` | Opsional | Client Secret Google OAuth (kosongkan jika belum dipakai) |
| `SMTP_HOST` | Opsional | Host SMTP untuk kirim email reset password (jika kosong, link reset dicetak di log container) |
| `SMTP_PORT` | Opsional | Port SMTP (umumnya `587` atau `465`) |
| `SMTP_USER` | Opsional | Username SMTP |
| `SMTP_PASS` | Opsional | Password / App Password SMTP |
| `SMTP_FROM` | Opsional | Alamat pengirim email (contoh: `BelajarYuk <noreply@domain.com>`) |

## 2. Menjalankan Aplikasi

Jalankan build dan start di background:

```bash
docker compose up -d --build
```

Saat container `web` menyala, `docker-entrypoint.sh` otomatis:
1. Menunggu PostgreSQL (`db`) sehat lewat healthcheck `pg_isready`.
2. Menjalankan `prisma db push --skip-generate` untuk sinkronisasi skema tabel.
3. Menjalankan `node prisma/seed.mjs` secara idempoten (membuat pengaturan situs, jenjang `SD`, `SMP`, `SMA`, `Kuliah`, akun Admin/Pengajar/Siswa contoh, dan kelas demo).
4. Menjalankan server Next.js (`node server.js`) pada port internal `3000` (dipetakan ke port host `APP_PORT`, bawaan `3005`).

Cek status container dan log:

```bash
docker compose ps
docker compose logs -f web
```

## 3. Persistensi Data & Backup

Dua volume Docker dikelola otomatis:
- `pgdata`: menyimpan seluruh data database PostgreSQL.
- `uploads_data`: menyimpan foto profil (`/app/uploads/avatars`), thumbnail kelas (`/app/uploads/thumbnails`), dan modul PDF (`/app/uploads/pdfs`).

## 4. Menghubungkan Cloudflare Tunnel (Nanti Saat Siap)

1. Arahkan Cloudflare Tunnel ke `http://localhost:3005` (atau `http://web:3000` jika `cloudflared` berada di network Docker yang sama).
2. Ubah `APP_URL` di `.env` menjadi `https://domain-anda.com`.
3. Jika mengaktifkan Login Google, tambahkan redirect URI `https://domain-anda.com/api/auth/google/callback` di Google Cloud Console lalu isi `GOOGLE_CLIENT_ID` dan `GOOGLE_CLIENT_SECRET` di `.env`.
4. Terapkan perubahan environment:
   ```bash
   docker compose up -d --force-recreate web
   ```
