# Desain Sistem Website E-Learning (Tahap 1)

**Tanggal:** 12 Desember 2026  
**Target Rilis Tahap 1:** Senin, 14 Desember 2026  
**Status:** Siap ditinjau & disetujui (*Final Design Spec*)

---

## 1. Tujuan & Latar Belakang (*Intent & Why*)

Membangun website e-learning bergaya **Ruangguru Modern** yang bersih, cepat, dan nyaman dipakai melalui HP maupun laptop, lengkap dengan halaman pengelolaan terpisah untuk **Pengajar** dan **Admin** agar materi dapat dikelola tanpa pengetahuan coding.

Karena klien belum membalas pesan konfirmasi mengenai referensi website pembandingnya, desain awal mengacu pada pola Ruangguru untuk seluruh jenjang (**SD, SMP, SMA, hingga Kuliah**) dengan identitas merek yang mudah diganti (*configurable*) begitu klien memberikan nama/logo resmi.

---

## 2. Tujuan, Bukan-Tujuan, dan Anti-Tujuan

### Tujuan (*Goals* — Tahap 1)
- **Dashboard Terpisah untuk Setiap Peran:** Siswa (`/belajar`), Pengajar (`/pengajar`), dan Admin (`/admin`) masing-masing memiliki dashboard khusus sesuai wewenangnya (otomatis diarahkan ke dashboard perannya setelah login dan mudah diakses dari menu atas).
- **Fitur Kunci & Unlock Kelas Berbayar:** Materi penuh dan kuis pada kelas berbayar berstatus **Terkunci 🔒** sebelum siswa terdaftar aktif (hanya *Preview Gratis* dan cuplikan video 15 detik yang bisa dicoba). Siswa mengajukan **Buka Akses / Unlock Kelas** (daftar kelas + konfirmasi transfer WhatsApp), lalu **Admin melakukan Unlock 🔓** dari Dashboard Admin (1-klik dari antrean maupun *Unlock Manual* per email siswa) agar seluruh materi & kuis kelas tersebut langsung terbuka bagi siswa (serta dapat dikunci kembali bila diperlukan).
- **Pengunjung (*Guest*):** Melihat halaman utama, mencari/menyaring katalog kelas (SD, SMP, SMA, Kuliah, dan kategori lainnya), melihat rincian silabus & profil pengajar, mencoba materi penuh yang berlabel *Preview Gratis* (video, teks, PDF), serta menonton **cuplikan video 15 detik** pada materi video di kelas berbayar.
- **Siswa (*Student* — Dashboard `/belajar`):** Daftar & masuk (Email/Password, Google OAuth, dan Lupa Password), ubah nama & foto profil (`/profil`), memantau kelas yang diikuti dan status kelas yang masih terkunci/menunggu unlock di Dashboard Siswa, daftar kelas gratis (langsung terbuka) maupun berbayar (ajukan unlock via WhatsApp), belajar di ruang kelas (video YouTube *Unlisted*, bacaan teks, unduh PDF), menandai materi selesai + memantau *progress bar*, serta mengerjakan kuis pilihan ganda dengan skor & pembahasan otomatis setelah kelas di-unlock.
- **Pengajar (*Teacher* — Dashboard `/pengajar`):** Bebas **menambah, mengelola, menerbitkan, dan menghapus kelas miliknya sendiri** (mulai jenjang SD, SMP, SMA, hingga Kuliah) beserta bab, materi (YouTube *Unlisted*, teks, upload PDF, centang *Preview Gratis*), dan soal kuis; mengelola profil pengajar publiknya sendiri; serta memantau daftar siswa & progres di kelas miliknya lewat Dashboard Pengajar.
- **Admin (*Admin* — Dashboard `/admin`, fokus pengawasan & pemeliharaan):** Mengawasi dan memelihara keseluruhan sistem lewat Dashboard Admin—memverifikasi permintaan transfer WhatsApp dan melakukan **Unlock / Kunci akses kelas berbayar siswa**, mengelola akun pengguna (Siswa & Pengajar), mengelola daftar kategori/jenjang kelas, mengawasi/mengedit/menghapus kelas mana pun untuk pemeliharaan, serta mengatur informasi situs dasar (nama brand & nomor WhatsApp admin).
- **Operasional Homelab:** Berjalan penuh menggunakan Docker Compose di server homelab milik pengguna tanpa biaya langganan cloud bulanan.

### Bukan-Tujuan (*Non-Goals* — Ditunda ke Tahap 2)
Sesuai Bagian 4 dokumen fitur, fitur berikut **tidak** dibangun di Tahap 1:
- Sertifikat kelulusan PDF otomatis (progres 100%).
- *Flashcards* (kartu hafalan bolak-balik).
- Sistem kupon promo & *payment gateway* otomatis (QRIS / Virtual Account).
- Penugasan (*Assignment*) unggah file oleh siswa & penilaian manual.
- Kolom diskusi kelas, jadwal *Live Class* (Zoom/Meet), poin, dan lencana (*badge*).

### Anti-Tujuan (*Anti-Goals*)
- **Kebocoran wewenang antar peran:** Pengajar tidak boleh mengubah/menghapus kelas milik pengajar lain, melihat/mengubah akun siswa lain, atau menyetujui/mencabut akses kelas berbayar siswa.
- **Kebocoran materi teks & PDF berbayar:** Bacaan teks penuh dan file PDF materi berbayar (yang tidak ditandai *Preview Gratis*) tidak boleh dikirim oleh API atau dapat diunduh melalui URL statis publik tanpa pemeriksaan akses di server.
- **Akses kuis sebelum kelas aktif:** Pengunjung maupun siswa yang belum aktif di kelas berbayar tidak boleh mengakses soal atau mengirim jawaban kuis.
- **Ketergantungan layanan berbayar:** Tidak ada layanan SaaS berbayar wajib di Tahap 1 (video memakai embed YouTube *Unlisted*, file PDF & foto profil disimpan di volume disk homelab).

---

## 3. Batasan & Asumsi (*Constraints*)

1. **Tenggat waktu sangat ketat (2 hari menuju Senin, 14 Des 2026):** Lingkup Tahap 1 dijaga ketat tanpa fitur Tahap 2 atau abstraksi berlebihan.
2. **Lingkungan Homelab Docker:** Backend, frontend, database PostgreSQL, dan penyimpanan file lokal berjalan via `docker compose` di server homelab.
3. **Cloudflare Tunnel ditunda:** Pengguna belum mengaktifkan Cloudflare Tunnel untuk ekspos publik HTTPS; arsitektur menyiapkan URL berbasis environment (`APP_URL`) dan konfigurasi Google OAuth + SMTP yang langsung aktif begitu tunnel/domain dipasang, sementara Login Email/Password langsung bekerja di jaringan lokal maupun publik.
4. **Identitas merek sementara (*rebrandable*):** Nama platform sementara, tagline, dan nomor WhatsApp konfirmasi disimpan di pengaturan situs (dengan nilai bawaan) agar mudah diubah Admin tanpa mengubah kode.
5. **Batas teknis cuplikan video 10–15 detik pada YouTube *Unlisted*:** Karena pemutaran video memakai embed YouTube *Unlisted* (bukan streaming file terpotong dari server homelab), pembatasan durasi 15 detik diterapkan melalui pemutar YouTube IFrame Player API dan *overlay* pelindung pada antarmuka web. Secara visual dan alur pengguna biasa, pemutar otomatis berhenti di detik ke-15 dengan ajakan daftar kelas; namun secara teknis, video tetap berasal dari server YouTube sehingga pengguna yang mahir membongkar *network/source* browser masih bisa menemukan ID video YouTube aslinya.

---

## 4. Pendekatan yang Dipertimbangkan (*Approaches*)

Untuk tenggat 2 hari dengan server homelab Docker dan kebutuhan upload PDF langsung, opsi berat seperti *self-host* Supabase penuh atau memecah banyak *microservice* digugurkan karena terlalu lambat disiapkan dan rawan gangguan. Tiga pendekatan realistis yang dibandingkan:

| Pendekatan | Cara Kerja | Kelebihan | Kekurangan / Trade-off |
|---|---|---|---|
| **1. Monolith Full-Stack di Homelab (Next.js + PostgreSQL + Local Volume via Docker Compose)** *(Dipilih)* | Satu aplikasi Next.js App Router (UI + API + Auth) dengan PostgreSQL dan volume disk lokal untuk PDF/foto, dibungkus Docker Compose. Video di-embed dari YouTube *Unlisted*. | Paling cepat selesai dalam 2 hari (1 bahasa TypeScript, tanpa masalah CORS/cookie lintas domain), proteksi unduhan PDF berbayar terkontrol penuh di server, mudah di-deploy di homelab via 1 perintah `docker compose up -d`. | Seluruh ketersediaan web bergantung pada nyala homelab & koneksi internet rumah (kecuali pemutaran video yang sudah ditangani YouTube). |
| **2. Frontend di Vercel + Backend API Terpisah di Homelab** | Tampilan di-hosting di CDN gratis Vercel; API, DB, dan file di homelab. | Halaman statis/landing tetap cepat dari CDN global dan siap jika nanti ada app mobile terpisah. | Menambah kerumitan CORS, autentikasi lintas domain, dan dua jalur deploy di batas waktu 2 hari; tetap bergantung pada homelab untuk login & data kelas. |
| **3. Frontend Next.js + PocketBase di Homelab** | PocketBase (Go + SQLite + Auth + File Storage) sebagai backend homelab, ditambah frontend kustom. | Sangat hemat RAM/CPU homelab dengan auth & upload bawaan. | Tetap harus membangun UI khusus Pengajar & Admin (panel bawaan PocketBase tidak cocok untuk alur guru non-teknis), serta perlu menulis aturan akses relasional khusus di hook PocketBase. |

**Keputusan Pengguna:** **Pendekatan 1** dipilih karena paling ringkas, minim titik gagal, dan tercepat menuju target rilis Senin, 14 Desember 2026 di homelab Docker.

---

## 5. Rancangan Arsitektur & Perilaku Sistem

### 5.1 Arsitektur Docker & Layanan Homelab
- **Service `web` (Next.js App Router, Node.js, TypeScript, Tailwind CSS):** Menyajikan halaman publik/siswa/pengajar/admin, REST/Route Handler API, autentikasi sesi, serta endpoint streaming file terlindungi.
- **Service `db` (PostgreSQL 16 + Prisma ORM):** Menyimpan data user, kategori, kelas, bab, materi, kuis, soal, pendaftaran kelas, progres belajar, token reset password, dan pengaturan situs. Volume persisten: `pgdata`.
- **Penyimpanan File Lokal (Volume `uploads_data` → `/app/uploads`):**
  - `/app/uploads/avatars` — foto profil siswa & pengajar (maks. 2 MB, jpg/png/webp).
  - `/app/uploads/thumbnails` — gambar sampul kelas (maks. 3 MB, jpg/png/webp).
  - `/app/uploads/pdfs` — modul PDF materi kelas (maks. 15 MB, validasi MIME/magic bytes `application/pdf`).
  - Semua nama file diacak (`UUID`) saat disimpan untuk mencegah tabrakan dan *path traversal*.
  - File PDF **tidak** ditaruh di folder `public/`. Pengunduhan melalui endpoint `/api/files/lessons/[lessonId]/pdf` yang memeriksa di server: pengguna punya akses jika `(lesson.type === 'MATERIAL' && lesson.isPreview === true)` ATAU `user.role === 'ADMIN'` ATAU (`user.role === 'TEACHER'` & `course.teacherId === user.id`) ATAU siswa memiliki pendaftaran berstatus `ACTIVE` pada kelas tersebut.

### 5.2 Peran Pengguna & Matriks Wewenang
1. **`GUEST` (Pengunjung):**
   - Mengakses beranda (`/`), katalog & pencarian kelas (`/kelas`), detail silabus kelas (`/kelas/[slug]`), dan halaman profil pengajar (`/pengajar/[id]`).
   - Membuka materi bertipe `MATERIAL` yang ditandai *Preview Gratis* secara penuh (video penuh, bacaan teks, unduh PDF).
   - Pada materi video kelas berbayar yang **tidak** ditandai *Preview Gratis*, tamu tetap dapat menonton **cuplikan video selama 15 detik pertama** sebagai pemikat minat; bacaan teks dan unduhan PDF tetap dikunci oleh server (tidak dikirim dalam respons API).
   - Materi bertipe `QUIZ` selalu terkunci untuk tamu dan menampilkan ajakan masuk & mendaftar kelas.
2. **`STUDENT` (Siswa — Dashboard `/belajar`):**
   - Semua akses tamu + registrasi/login (Email/Password, Google OAuth, Lupa Password), ubah nama & foto profil + ganti password (`/profil`). Setelah login diarahkan ke **Dashboard Siswa (`/belajar`)** yang menampilkan ringkasan kelas aktif (*progress bar* & tombol *Lanjut Belajar*) serta status permintaan unlock kelas berbayar.
   - Mendaftar & Unlock Kelas:
     - **Kelas Gratis (`price = 0`):** *(Usulan kami)* Klik *Daftar Gratis* langsung membuat/mengaktifkan akses berstatus `ACTIVE` (terbuka) tanpa antre Admin.
     - **Kelas Berbayar (`price > 0`):** Materi non-preview & kuis berstatus **Terkunci 🔒**. Klik **Buka Akses / Unlock Kelas** membuat/memakai pengajuan berstatus `PENDING` di database (atau memperbarui status `REJECTED` kembali ke `PENDING`) sekaligus membuka tautan WhatsApp (`wa.me`) berisi format pesan otomatis (Nama, Email, Nama Kelas, Harga). Siswa melihat status *"Menunggu Unlock Admin"* di `/belajar`. Begitu Admin klik **Unlock Akses**, status menjadi `ACTIVE` (🔓 terbuka penuh). Jika status siswa `REVOKED` (dikunci Admin), tombol daftar ulang diblokir dengan pesan untuk menghubungi Admin.
   - Ruang belajar (`/belajar/[slug]`):
     - Jika status `ACTIVE` (terbuka): menonton video YouTube *Unlisted* penuh, membaca modul teks penuh, mengunduh PDF, klik **Tandai Selesai** untuk memperbarui *progress bar*, serta mengerjakan kuis pilihan ganda dengan nilai & pembahasan otomatis dan bisa diulang (*retake*).
     - Jika belum `ACTIVE` pada kelas berbayar (terkunci): hanya mendapat akses *Preview Gratis* penuh pada materi yang ditandai *Preview Gratis*, serta **cuplikan video 15 detik** pada materi video lainnya; bacaan teks penuh, PDF, dan Kuis tetap **Terkunci 🔒** sampai di-unlock Admin.
3. **`TEACHER` (Pengajar — Dashboard `/pengajar`):**
   - Mengakses **Dashboard Pengajar (`/pengajar`)** yang terpisah dari `/admin` dan `/belajar`, berisi ringkasan kelas yang diampu dan total siswa aktif.
   - Bebas **menambah, mengubah, menerbitkan (`DRAFT`/`PUBLISHED`), dan menghapus kelas miliknya sendiri** (memilih kategori/jenjang seperti **SD, SMP, SMA, Kuliah**, judul, deskripsi, thumbnail, dan harga `0` atau berbayar). *(Usulan kami: saat menghapus kelas yang masih memiliki siswa aktif, tampilkan dialog konfirmasi peringatan jumlah siswa aktif agar tidak terhapus tanpa sengaja.)*
   - Di dalam kelas miliknya (`course.teacherId === user.id`), mengelola:
     - **Bab (*Chapters*):** tambah, ubah judul, atur urutan, hapus.
     - **Materi (*Lessons*):** tipe **Materi** (link video YouTube *Unlisted*, isi bacaan teks/markdown, upload PDF, centang `Preview Gratis`) atau tipe **Kuis** (kelola daftar soal pilihan ganda, opsi A–D, kunci jawaban benar, dan teks pembahasan—tanpa opsi `Preview Gratis`).
   - Melihat daftar siswa yang aktif di kelas miliknya beserta persentase progres masing-masing (hanya baca).
   - Mengubah **Profil Pengajar Publik** miliknya sendiri (nama tampilan, foto, gelar/spesialisasi, bio singkat).
   - **Dilarang di server (API & UI):** melihat/mengubah/menghapus kelas milik pengajar lain, mengelola kategori global atau pengaturan situs, mengelola akun pengguna lain, atau menyetujui/menolak/mencabut akses kelas siswa.
4. **`ADMIN` (Dashboard `/admin` — Fokus Pengawasan & Pemeliharaan):**
   - Mengakses **Dashboard Admin (`/admin`)** dengan ringkasan jumlah permintaan unlock, total kelas, pengajar, dan siswa.
   - **Unlock & Pengawasan Akses Kelas Siswa:** Melihat daftar pengajuan `PENDING`, `ACTIVE`, `REJECTED`, dan `REVOKED` lengkap dengan pencarian. Satu klik **Unlock Akses** (`ACTIVE`), **Tolak** (`REJECTED`), atau **Kunci Kembali / Cabut Akses** (`REVOKED`), plus form **Unlock Manual** (pilih siswa berdasarkan email + kelas) untuk kasus siswa yang langsung chat WhatsApp tanpa menekan tombol di website.
   - **Pengawasan & Pemeliharaan Kelas:** Melihat seluruh kelas dari semua pengajar, mencari/memfilter, serta dapat **membuat, mengedit, menonaktifkan (`DRAFT`), mengganti pengajar pengampu, atau menghapus kelas mana pun** untuk keperluan moderasi & pemeliharaan.
   - **Kelola Kategori/Jenjang (`Category`):** Tambah, ubah nama/urutan, dan hapus kategori (bawaan awal: **SD**, **SMP**, **SMA**, **Kuliah**; penghapusan dicegah jika masih dipakai oleh kelas).
   - **Kelola Pengguna:** Melihat daftar Siswa & Pengajar, membuat akun Pengajar baru (atau mengubah peran user yang sudah ada menjadi Pengajar), mengaktifkan/menonaktifkan akun, dan mengatur ulang password darurat bila diperlukan.
   - **Pengaturan Situs:** Mengubah nama website, tagline singkat, dan nomor WhatsApp konfirmasi Admin melalui formulir sederhana.

### 5.3 Model Data Inti (Prisma / PostgreSQL)
- `User`: `id`, `name`, `email` (unique), `passwordHash` (nullable untuk akun Google-only), `role` (`STUDENT | TEACHER | ADMIN`), `avatarPath`, `teacherTitle` (nullable), `teacherBio` (nullable), `isActive`, `createdAt`.
- `Account` (untuk OAuth Google Auth.js): `provider`, `providerAccountId`, `userId`.
- `PasswordResetToken`: `id`, `userId`, `tokenHash`, `expiresAt`, `usedAt`.
- `Category`: `id`, `name`, `slug` (unique), `order`. (Seed awal: `SD`, `SMP`, `SMA`, `Kuliah`).
- `Course`: `id`, `title`, `slug` (unique), `summary`, `description`, `thumbnailPath`, `price` (integer IDR, `0` = gratis), `status` (`DRAFT | PUBLISHED`), `categoryId`, `teacherId` (FK ke `User`), `createdAt`, `updatedAt`.
- `Chapter`: `id`, `courseId`, `title`, `order`.
- `Lesson`: `id`, `chapterId`, `title`, `type` (`MATERIAL | QUIZ`), `order`, `isPreview` (boolean; hanya relevan untuk `MATERIAL`), `youtubeUrl` (nullable), `contentText` (nullable), `pdfPath` (nullable), `pdfOriginalName` (nullable).
- `QuizQuestion`: `id`, `lessonId`, `order`, `questionText`, `optionsJson` (array 4 opsi), `correctIndex` (0–3), `explanation`.
- `QuizAttempt`: `id`, `userId`, `lessonId`, `answersJson`, `score` (0–100), `createdAt`. *(Usulan kami)* Kuis boleh diulang kapan saja oleh siswa yang memiliki enrollment `ACTIVE`; setiap percobaan disimpan, nilai terbaik & terakhir ditampilkan, dan penyelesaian kuis minimal 1 kali menandai materi kuis selesai (`LessonProgress`).
- `Enrollment`: `id`, `userId`, `courseId`, `status` (`PENDING | ACTIVE | REJECTED | REVOKED`), `approvedById` (nullable), `approvedAt` (nullable), `createdAt`, `updatedAt`. (Unique per `[userId, courseId]`).
- `LessonProgress`: `id`, `userId`, `lessonId`, `completedAt`. (Unique per `[userId, lessonId]`).
- `SiteSetting`: `id` (singleton), `brandName`, `brandTagline`, `whatsappNumber`.

**Rumus Progres Belajar:**  
`persentase = Math.round((jumlah Lesson pada Course yang memiliki LessonProgress milik siswa / total Lesson pada Course) * 100)`. Jika siswa mengklik "Tandai Selesai" lagi pada materi non-kuis, status dapat di-*toggle* (batal selesai / selesai).

### 5.4 Rancangan Antarmuka (*Frontend* — Pilihan Pengguna)
Seluruh tampilan memakai desain responsif **HP (360px+) dan Laptop (1024px+)** berdasarkan pilihan visual yang disetujui:
1. **Gaya Visual A — Ruangguru Modern:**
   - Palet: Biru-Teal utama (`#0284C7` → `#0EA5E9`), aksen Oranye/Kuning hangat (`#F59E0B` / `#FBBF24`) untuk CTA & highlight, Hijau (`#16A34A`) untuk status selesai/gratis/aktif, latar bersih (`#FFFFFF` / `#F8FAFC`), teks gelap kontras tinggi (`#0F172A`).
   - Halaman Depan (`/`): Navbar ringkas (`Brand`, `Kelas`, `Pengajar`, `Masuk` atau tombol `Dashboard` sesuai peran), Hero banner cerah dengan *Search Bar* menonjol, chip filter jenjang/kategori (**SD, SMP, SMA, Kuliah**, *Ada Preview Gratis*), grid kartu kelas unggulan, dan bagian pengajar pilihan.
   - Halaman Katalog (`/kelas`): Pencarian kata kunci (judul/topik/nama pengajar), filter kategori/jenjang & tipe harga (*Semua / Gratis / Berbayar / Preview Gratis*).
   - Halaman Detail Kelas (`/kelas/[slug]`): Ringkasan kelas, profil pengajar pengampu (klik menuju `/pengajar/[id]`), daftar silabus per bab lengkap dengan ikon video/teks/PDF/kuis dan label **Preview Gratis**, **Cuplikan Video 15 Detik**, atau **Terkunci 🔒** (untuk materi/kuis berbayar), serta tombol CTA (*Coba Preview*, *Daftar Gratis*, atau *Buka Akses / Unlock Kelas via WhatsApp*).
2. **Tata Letak Ruang Belajar A — Video/Materi + Sidebar Silabus (`/belajar/[slug]` & Mode Preview/Cuplikan):**
   - **Laptop:** Layout 2 kolom — area utama di kiri (~70%) menampilkan player YouTube *Unlisted* 16:9 (atau tampilan Kuis Interaktif), judul materi, tombol **Unduh Modul PDF** (jika ada dan boleh diakses), tombol **Tandai Selesai** (untuk siswa aktif), tombol Sebelumnya/Berikutnya, serta isi bacaan teks di bawahnya; panel kanan (~30%, bisa dilipat) menampilkan *progress bar* kelas dan daftar Bab & Materi.
   - **HP:** Player video tetap di atas, tepat di bawahnya ada tab **Materi | Daftar Bab** agar navigasi cepat tanpa *scroll* jauh.
   - **Mode Cuplikan 15 Detik (kelas berbayar sebelum aktif):** Memakai YouTube IFrame Player API (`enablejsapi=1`, `start=0`, `controls=0` atau pembatasan seek via polling/state listener, serta *overlay* pelindung pada area tautan judul/watermark YouTube) dengan penghitung waktu mundur kecil (*"Preview 15 detik"*). Begitu mencapai 15 detik, pemutar dihentikan dan diganti kartu ajakan **Daftar Kelas via WhatsApp** (atau tombol *Putar Ulang Preview 15d*).
   - **Kuis Interaktif (khusus siswa `ACTIVE`):** Tampilan soal bernomor dengan indikator jawaban terisi; setelah klik *Kumpulkan Jawaban*, langsung menampilkan skor akhir, ringkasan benar/salah per nomor, **Pembahasan** lengkap untuk setiap soal, dan tombol *Ulangi Kuis*.
3. **Panel Peran A — Dashboard Khusus per Peran (`/belajar`, `/pengajar`, `/admin`):**
   - **Dashboard Siswa (`/belajar`, `/profil`):** Header atas gaya Ruangguru dengan navigasi ke *Dashboard Saya*; menampilkan ringkasan progres, kartu kelas aktif (*Terbuka 🔓*) dengan *progress bar* & tombol *Lanjut Belajar*, kartu kelas berstatus *Menunggu Unlock Admin* / *Ditolak* (dengan tombol ajukan ulang via WhatsApp), serta halaman edit profil & foto.
   - **Dashboard Pengajar (`/pengajar`):** Sidebar kiri (`Ringkasan & Kelas Saya`, `+ Buat Kelas Baru`, `Profil Pengajar`) yang menjadi menu laci (*drawer*) di HP. Menampilkan jumlah kelas & siswa aktif yang diajar, serta form tambah/edit kelas + bab/materi/kuis yang mudah untuk pengajar non-teknis dengan pratinjau link YouTube otomatis.
   - **Dashboard Admin (`/admin`):** Sidebar kiri (`Unlock Akses Kelas`, `Pengawasan Kelas`, `Kategori Jenjang`, `Pengguna`, `Pengaturan Situs`) yang menjadi menu laci di HP. Halaman *Unlock Akses Kelas* menampilkan ringkasan & antrean *Pending* paling atas dengan tombol **Unlock Akses** 1-klik serta form **Unlock Manual**.

### 5.5 Autentikasi, Email Reset & OAuth
- **Session & Password:** Hashing password dengan `bcryptjs`; sesi cookie *HttpOnly* bertanda tangan (`Auth.js` v5 atau JWT/session cookie aman dengan `AUTH_SECRET`).
- **Google OAuth:** Menggunakan Auth.js Google Provider. Jika `GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_SECRET` belum diisi di `.env` (saat masih berjalan lokal sebelum Cloudflare Tunnel aktif), tombol *Masuk dengan Google* disembunyikan/ditandai ramah otomatis sampai kredensial & URL HTTPS siap—tidak menyebabkan crash.
- **Lupa Password:** Mengirim tautan reset berbatas waktu (1 jam, token di-hash di DB) menggunakan `nodemailer` via konfigurasi SMTP di `.env` (mis. Gmail *App Password* atau Resend). Jika SMTP belum diisi saat pengembangan lokal, sistem mencetak tautan reset ke log server dengan aman.

---

## 6. Keputusan Tambahan (*Calls Made*)

Keputusan berikut diisi sebagai standar yang masuk akal agar implementasi berjalan konsisten tanpa menunda jadwal (dapat kamu ubah jika ada yang kurang sesuai):
1. **Status `REJECTED` vs `REVOKED`:** Memisahkan status penolakan transfer (`REJECTED`, siswa masih bisa klik *Daftar Kelas* & kirim konfirmasi WA ulang) dari pencabutan akses (`REVOKED`, diblokir daftar ulang sendiri kecuali dipulihkan Admin).
2. **Durasi cuplikan video berbayar = 15 detik dari video utama:** Memakai video YouTube *Unlisted* yang sama dan dihentikan otomatis di detik ke-15 lewat YouTube IFrame API (dalam rentang 10–15 detik yang diminta), agar pengajar tidak perlu mengunggah 2 video berbeda untuk setiap materi.
3. **Kelas gratis (`Rp 0`) langsung aktif:** Pendaftaran kelas gratis langsung berstatus `ACTIVE` tanpa antrean persetujuan Admin.
4. **Konfirmasi hapus kelas Pengajar:** Karena Pengajar boleh menghapus kelasnya sendiri, sistem mewajibkan dialog konfirmasi yang menampilkan jumlah siswa aktif pada kelas tersebut sebelum penghapusan dijalankan.
5. **Pengulangan kuis:** Kuis dapat diulang (*retake*) kapan saja; percobaan pertama menandai materi kuis selesai pada *progress bar*, sementara nilai terbaik dan terbaru disimpan.
6. **Arah setelah login & mekanisme unlock:** Setelah login, pengguna langsung diarahkan ke dashboard perannya (`/belajar`, `/pengajar`, atau `/admin`). Mekanisme *unlock* kelas berbayar dijalankan melalui tombol *Buka Akses* + konfirmasi WhatsApp dari siswa dan **1-klik Unlock oleh Admin** (maupun *Unlock Manual*), sesuai PDF Tahap 1 (kode kupon/promo otomatis tetap di Tahap 2).

---

## 7. Yang Diserahkan ke Implementer (*What's Left to the Builder*)

- Struktur direktori internal Next.js (`src/app`, `src/lib`, komponen UI, *server actions* vs *route handlers*).
- Konfigurasi `Dockerfile` (multi-stage build Next.js standalone) dan `docker-compose.yml` (`web`, `db`, healthcheck, network, volume `pgdata` dan `uploads_data`), `.env.example`, dan `.gitignore` (mengabaikan `.superpowers/` dan `uploads/`).
- Skrip *seed* awal (1 akun Admin awal, contoh Pengajar, kategori bawaan `SD`, `SMP`, `SMA`, `Kuliah`, dan 2–3 contoh kelas Ruangguru-style lengkap dengan materi *Preview Gratis*, materi berbayar dengan video cuplikan, dan contoh kuis pilihan ganda) agar website langsung siap demo di hari Senin.
- Library render teks/markdown yang aman dari XSS beserta validasi tipe & ukuran file upload.
- Pengujian otomatis (unit/integration tests untuk otorisasi peran Pengajar vs Admin, batas akses preview 15 detik vs PDF berbayar, perhitungan skor kuis, kalkulasi progres, dan alur enrollment gratis/berbayar).
