import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const BCRYPT_ROUNDS = 10;

const SAMPLE_CATEGORIES = [
  { name: "SD", slug: "sd", order: 1 },
  { name: "SMP", slug: "smp", order: 2 },
  { name: "SMA", slug: "sma", order: 3 },
  { name: "Kuliah", slug: "kuliah", order: 4 },
];

const SAMPLE_PDF_SPECS = [
  {
    filename: "11111111-1111-4111-8111-111111111101.pdf",
    title: "Modul SD: Operasi Penjumlahan Pecahan",
    subtitle: "Ringkasan materi pecahan dan latihan soal dasar - Kak Raka",
  },
  {
    filename: "11111111-1111-4111-8111-111111111102.pdf",
    title: "Preview Gratis SMA: Konsep Dasar Persamaan Kuadrat",
    subtitle: "Bentuk umum ax^2 + bx + c = 0 dan teknik pemfaktoran - Kak Raka",
  },
  {
    filename: "11111111-1111-4111-8111-111111111103.pdf",
    title: "Modul Lengkap SMA: Diskriminan dan Jenis Akar",
    subtitle: "Materi eksklusif kelas berbayar Persamaan Kuadrat UTBK - Kak Raka",
  },
  {
    filename: "11111111-1111-4111-8111-111111111104.pdf",
    title: "Preview Gratis Kuliah: Pengantar Big-O Notation",
    subtitle: "Analisis kompleksitas waktu dan ruang algoritma - Ms. Dina",
  },
  {
    filename: "11111111-1111-4111-8111-111111111105.pdf",
    title: "Modul Lengkap Kuliah: Stack, Queue dan Linked List",
    subtitle: "Implementasi struktur data linear modern - Ms. Dina",
  },
];

function getUploadRoot() {
  return process.env.UPLOAD_ROOT || path.join(process.cwd(), "uploads");
}

function escapePdfText(text) {
  return String(text)
    .replace(/[^\x20-\x7e]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

/**
 * Builds a minimal, structurally valid PDF 1.4 document buffer with accurate
 * byte offsets in its xref table so real PDF readers and magic-byte validators accept it.
 */
function buildSamplePdfBuffer(title, subtitle) {
  const streamContent = [
    "BT",
    "/F1 16 Tf",
    "50 740 Td",
    `(${escapePdfText(title)}) Tj`,
    "/F1 11 Tf",
    "0 -26 Td",
    `(${escapePdfText(subtitle)}) Tj`,
    "0 -24 Td",
    "(Dokumen modul pembelajaran resmi BelajarYuk - Tahap 1.) Tj",
    "ET",
  ].join("\n");

  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
    `4 0 obj\n<< /Length ${Buffer.byteLength(streamContent, "utf8")} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, "utf8");
}

async function ensureUploadDirectoriesAndSamplePdfs() {
  const uploadRoot = getUploadRoot();
  await Promise.all([
    fs.mkdir(path.join(uploadRoot, "avatars"), { recursive: true }),
    fs.mkdir(path.join(uploadRoot, "thumbnails"), { recursive: true }),
    fs.mkdir(path.join(uploadRoot, "pdfs"), { recursive: true }),
  ]);

  const pdfDir = path.join(uploadRoot, "pdfs");
  for (const spec of SAMPLE_PDF_SPECS) {
    const targetPath = path.join(pdfDir, spec.filename);
    let needsWrite = false;
    try {
      const stat = await fs.stat(targetPath);
      if (stat.size === 0) {
        needsWrite = true;
      }
    } catch {
      needsWrite = true;
    }

    if (needsWrite) {
      const pdfBytes = buildSamplePdfBuffer(spec.title, spec.subtitle);
      await fs.writeFile(targetPath, pdfBytes);
    }
  }
}

/**
 * Idempotently populates initial SiteSetting, default categories, initial Admin,
 * demo teachers/student, 3 published sample courses, and valid sample PDFs on disk.
 */
export async function seedDatabase(db) {
  await ensureUploadDirectoriesAndSamplePdfs();

  await db.siteSetting.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      brandName: "BelajarYuk",
      brandTagline: "Belajar dari SD hingga Kuliah Lebih Terarah",
      whatsappNumber: "6281234567890",
    },
  });

  const categoryBySlug = new Map();
  for (const cat of SAMPLE_CATEGORIES) {
    const savedCat = await db.category.upsert({
      where: { slug: cat.slug },
      update: {},
      create: cat,
    });
    categoryBySlug.set(cat.slug, savedCat);
  }

  const adminEmail = (process.env.SEED_ADMIN_EMAIL || "admin@belajaryuk.local")
    .trim()
    .toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || "Admin123!";
  const adminPasswordHash = await bcrypt.hash(adminPassword, BCRYPT_ROUNDS);

  await db.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      name: "Admin BelajarYuk",
      email: adminEmail,
      passwordHash: adminPasswordHash,
      role: "ADMIN",
      isActive: true,
    },
  });

  const existingCourseCount = await db.course.count();
  if (existingCourseCount > 0) {
    return;
  }

  const teacherPasswordHash = await bcrypt.hash("Pengajar123!", BCRYPT_ROUNDS);
  const studentPasswordHash = await bcrypt.hash("Siswa123!", BCRYPT_ROUNDS);

  const kakRaka = await db.user.upsert({
    where: { email: "raka@belajaryuk.local" },
    update: {},
    create: {
      name: "Kak Raka",
      email: "raka@belajaryuk.local",
      passwordHash: teacherPasswordHash,
      role: "TEACHER",
      teacherTitle: "Pengajar Matematika & Sains",
      teacherBio:
        "Berpengalaman 7 tahun membimbing siswa SD hingga SMA memahami konsep berhitung, aljabar, dan logika secara menyenangkan.",
      isActive: true,
    },
  });

  const msDina = await db.user.upsert({
    where: { email: "dina@belajaryuk.local" },
    update: {},
    create: {
      name: "Ms. Dina",
      email: "dina@belajaryuk.local",
      passwordHash: teacherPasswordHash,
      role: "TEACHER",
      teacherTitle: "Dosen & Mentor Pemrograman Web",
      teacherBio:
        "Praktisi rekayasa perangkat lunak dan pengampu materi struktur data, algoritma, dan pengembangan web untuk mahasiswa.",
      isActive: true,
    },
  });

  await db.user.upsert({
    where: { email: "siswa@belajaryuk.local" },
    update: {},
    create: {
      name: "Andi Pratama",
      email: "siswa@belajaryuk.local",
      passwordHash: studentPasswordHash,
      role: "STUDENT",
      isActive: true,
    },
  });

  const sdCategory = categoryBySlug.get("sd");
  const smaCategory = categoryBySlug.get("sma");
  const kuliahCategory = categoryBySlug.get("kuliah");

  if (!sdCategory || !smaCategory || !kuliahCategory) {
    throw new Error("Kategori bawaan SD/SMA/Kuliah gagal disiapkan saat seed.");
  }

  // 1. Free SD course
  await db.course.create({
    data: {
      title: "Matematika Seru Kelas 6 SD: Pecahan & Bangun Ruang",
      slug: "matematika-seru-sd-pecahan-bangun-ruang",
      summary:
        "Pahami konsep pecahan, desimal, persen, dan luas bangun ruang dengan penjelasan visual yang mudah diikuti siswa SD.",
      description:
        "Kelas gratis pengantar matematika SD yang dirancang agar siswa percaya diri mengerjakan soal pecahan dan geometri dasar.\n\nCocok untuk persiapan ujian sekolah kelas 5 dan 6 SD dengan modul ringkas PDF serta kuis latihan langsung.",
      price: 0,
      status: "PUBLISHED",
      categoryId: sdCategory.id,
      teacherId: kakRaka.id,
      chapters: {
        create: [
          {
            title: "Bab 1: Mengenal Pecahan & Desimal",
            order: 1,
            lessons: {
              create: [
                {
                  title: "Operasi Penjumlahan & Pengurangan Pecahan",
                  type: "MATERIAL",
                  order: 1,
                  isPreview: true,
                  youtubeUrl: "https://www.youtube.com/watch?v=M7lc1UVf-VE",
                  contentText:
                    "# Konsep Dasar Pecahan\n\nPecahan menyatakan bagian dari keseluruhan, ditulis dalam bentuk **pembilang/penyebut**.\n\n- Samakan penyebut terlebih dahulu sebelum menjumlahkan pecahan.\n- Sederhanakan hasil akhir ke bentuk paling kecil.",
                  pdfPath: "11111111-1111-4111-8111-111111111101.pdf",
                  pdfOriginalName: "Modul-Pecahan-SD.pdf",
                },
                {
                  title: "Mengubah Pecahan ke Desimal dan Persen",
                  type: "MATERIAL",
                  order: 2,
                  isPreview: false,
                  youtubeUrl: "https://www.youtube.com/watch?v=M7lc1UVf-VE",
                  contentText:
                    "## Pecahan ke Persen\n\nKalikan pecahan dengan **100%** untuk memperoleh nilai persen. Contoh: `1/4 x 100% = 25%`.",
                },
              ],
            },
          },
          {
            title: "Bab 2: Latihan Evaluasi SD",
            order: 2,
            lessons: {
              create: [
                {
                  title: "Kuis Pecahan & Desimal",
                  type: "QUIZ",
                  order: 1,
                  isPreview: false,
                  questions: {
                    create: [
                      {
                        order: 1,
                        questionText: "Hasil dari 1/2 + 1/4 adalah...",
                        optionsJson: ["2/6", "3/4", "1/8", "2/4"],
                        correctIndex: 1,
                        explanation:
                          "Samakan penyebut menjadi 4: 2/4 + 1/4 = 3/4.",
                      },
                      {
                        order: 2,
                        questionText: "Bentuk persen dari 3/5 adalah...",
                        optionsJson: ["30%", "45%", "60%", "75%"],
                        correctIndex: 2,
                        explanation:
                          "3/5 x 100% = 300% / 5 = 60%.",
                      },
                      {
                        order: 3,
                        questionText: "Bentuk desimal dari 1/4 adalah...",
                        optionsJson: ["0,14", "0,25", "0,4", "0,5"],
                        correctIndex: 1,
                        explanation: "1 dibagi 4 sama dengan 0,25.",
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  });

  // 2. Paid SMA course (Preview Gratis + 15s video lesson + paid PDF + 5-question quiz)
  await db.course.create({
    data: {
      title: "Aljabar & Persamaan Kuadrat SMA: Siap UTBK",
      slug: "aljabar-persamaan-kuadrat-sma-utbk",
      summary:
        "Kuasai pemfaktoran, rumus ABC, diskriminan, dan sifat akar persamaan kuadrat lengkap dengan modul PDF dan kuis 5 soal ber-pembahasan.",
      description:
        "Kelas intensif Matematika SMA untuk memahami persamaan kuadrat dari akar konsep hingga strategi cepat soal UTBK/SNBT.\n\nTersedia materi Preview Gratis (video, bacaan, dan modul PDF), cuplikan video 15 detik pada materi berbayar, serta kuis latihan interaktif.",
      price: 149000,
      status: "PUBLISHED",
      categoryId: smaCategory.id,
      teacherId: kakRaka.id,
      chapters: {
        create: [
          {
            title: "Bab 1: Fondasi Persamaan Kuadrat",
            order: 1,
            lessons: {
              create: [
                {
                  title: "Konsep Dasar & Pemfaktoran (Preview Gratis)",
                  type: "MATERIAL",
                  order: 1,
                  isPreview: true,
                  youtubeUrl: "https://www.youtube.com/watch?v=M7lc1UVf-VE",
                  contentText:
                    "# Bentuk Umum Persamaan Kuadrat\n\nPersamaan kuadrat memiliki bentuk umum **ax^2 + bx + c = 0** dengan `a != 0`.\n\n- Teknik pemfaktoran mencari dua bilangan yang jumlahnya `b` dan hasil kalinya `a x c`.\n- Coba unduh modul PDF gratis di bawah untuk latihan tambahan.",
                  pdfPath: "11111111-1111-4111-8111-111111111102.pdf",
                  pdfOriginalName: "Preview-Persamaan-Kuadrat-SMA.pdf",
                },
                {
                  title: "Diskriminan, Jenis Akar & Jumlah Akar (Materi Inti)",
                  type: "MATERIAL",
                  order: 2,
                  isPreview: false,
                  youtubeUrl: "https://www.youtube.com/watch?v=M7lc1UVf-VE",
                  contentText:
                    "# Analisis Diskriminan (D = b^2 - 4ac)\n\nNilai diskriminan menentukan sifat akar persamaan kuadrat:\n\n- **D > 0**: dua akar real berbeda.\n- **D = 0**: dua akar real kembar.\n- **D < 0**: tidak memiliki akar real (imajiner).\n\nSelain itu berlaku **x1 + x2 = -b/a** dan **x1 * x2 = c/a**.",
                  pdfPath: "11111111-1111-4111-8111-111111111103.pdf",
                  pdfOriginalName: "Modul-Diskriminan-SMA.pdf",
                },
              ],
            },
          },
          {
            title: "Bab 2: Kuis Evaluasi UTBK SMA",
            order: 2,
            lessons: {
              create: [
                {
                  title: "Kuis Persamaan Kuadrat (5 Soal)",
                  type: "QUIZ",
                  order: 1,
                  isPreview: false,
                  questions: {
                    create: [
                      {
                        order: 1,
                        questionText:
                          "Akar-akar dari persamaan kuadrat x^2 - 5x + 6 = 0 adalah...",
                        optionsJson: [
                          "x = 1 atau x = 6",
                          "x = 2 atau x = 3",
                          "x = -2 atau x = -3",
                          "x = -1 atau x = 6",
                        ],
                        correctIndex: 1,
                        explanation:
                          "Pemfaktoran x^2 - 5x + 6 = (x - 2)(x - 3) = 0, sehingga x = 2 atau x = 3.",
                      },
                      {
                        order: 2,
                        questionText:
                          "Nilai diskriminan (D) dari 2x^2 + 4x + 2 = 0 adalah...",
                        optionsJson: ["0", "4", "16", "-16"],
                        correctIndex: 0,
                        explanation:
                          "D = b^2 - 4ac = 4^2 - 4(2)(2) = 16 - 16 = 0 (akar kembar).",
                      },
                      {
                        order: 3,
                        questionText:
                          "Jika x1 dan x2 adalah akar dari x^2 - 7x + 10 = 0, maka nilai x1 + x2 adalah...",
                        optionsJson: ["-7", "7", "10", "-10"],
                        correctIndex: 1,
                        explanation:
                          "Rumus jumlah akar x1 + x2 = -b/a = -(-7)/1 = 7.",
                      },
                      {
                        order: 4,
                        questionText:
                          "Jika x1 dan x2 adalah akar dari 3x^2 - 6x + 9 = 0, maka nilai x1 * x2 adalah...",
                        optionsJson: ["2", "3", "6", "9"],
                        correctIndex: 1,
                        explanation:
                          "Rumus hasil kali akar x1 * x2 = c/a = 9/3 = 3.",
                      },
                      {
                        order: 5,
                        questionText:
                          "Syarat agar persamaan kuadrat memiliki dua akar real yang berbeda adalah...",
                        optionsJson: ["D < 0", "D = 0", "D > 0", "a = 0"],
                        correctIndex: 2,
                        explanation:
                          "Dua akar real berbeda terjadi jika dan hanya jika nilai diskriminan D > 0.",
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  });

  // 3. Paid Kuliah course
  await db.course.create({
    data: {
      title: "Algoritma & Struktur Data Modern untuk Mahasiswa",
      slug: "algoritma-struktur-data-modern-kuliah",
      summary:
        "Pelajari analisis Big-O, Array, Linked List, Stack, Queue, dan Tree dari konsep kuliah hingga kesiapan wawancara teknis.",
      description:
        "Materi kuliah Ilmu Komputer / Teknik Informatika yang disusun sistematis agar mahasiswa memahami kompleksitas algoritma dan struktur data inti.\n\nDilengkapi modul PDF ringkasan, cuplikan video materi berbayar, dan kuis evaluasi 5 soal.",
      price: 249000,
      status: "PUBLISHED",
      categoryId: kuliahCategory.id,
      teacherId: msDina.id,
      chapters: {
        create: [
          {
            title: "Bab 1: Kompleksitas Algoritma & Struktur Linear",
            order: 1,
            lessons: {
              create: [
                {
                  title: "Pengantar Big-O Notation (Preview Gratis)",
                  type: "MATERIAL",
                  order: 1,
                  isPreview: true,
                  youtubeUrl: "https://www.youtube.com/watch?v=M7lc1UVf-VE",
                  contentText:
                    "# Mengapa Big-O Penting?\n\nNotasi **Big-O** mengukur pertumbuhan waktu eksekusi atau memori algoritma seiring bertambahnya ukuran input `n`.\n\n- `O(1)` konstan\n- `O(log n)` binary search\n- `O(n)` iterasi linear\n- `O(n log n)` merge sort / quick sort rata-rata",
                  pdfPath: "11111111-1111-4111-8111-111111111104.pdf",
                  pdfOriginalName: "Preview-Big-O-Kuliah.pdf",
                },
                {
                  title: "Implementasi Stack, Queue & Linked List",
                  type: "MATERIAL",
                  order: 2,
                  isPreview: false,
                  youtubeUrl: "https://www.youtube.com/watch?v=M7lc1UVf-VE",
                  contentText:
                    "## Stack (LIFO) vs Queue (FIFO)\n\n- **Stack**: elemen terakhir masuk keluar pertama (`push`, `pop`).\n- **Queue**: elemen pertama masuk keluar pertama (`enqueue`, `dequeue`).\n- **Linked List**: kumpulan node dengan pointer ke node berikutnya.",
                  pdfPath: "11111111-1111-4111-8111-111111111105.pdf",
                  pdfOriginalName: "Modul-Struktur-Data-Linear.pdf",
                },
              ],
            },
          },
          {
            title: "Bab 2: Kuis Algoritma & Struktur Data",
            order: 2,
            lessons: {
              create: [
                {
                  title: "Kuis Kompleksitas & Struktur Linear (5 Soal)",
                  type: "QUIZ",
                  order: 1,
                  isPreview: false,
                  questions: {
                    create: [
                      {
                        order: 1,
                        questionText:
                          "Kompleksitas waktu algoritma Binary Search pada array terurut berukuran n adalah...",
                        optionsJson: ["O(1)", "O(log n)", "O(n)", "O(n^2)"],
                        correctIndex: 1,
                        explanation:
                          "Binary Search membagi ruang pencarian menjadi dua di setiap langkah sehingga kompleksitasnya O(log n).",
                      },
                      {
                        order: 2,
                        questionText:
                          "Struktur data yang menerapkan prinsip LIFO (Last In, First Out) adalah...",
                        optionsJson: ["Queue", "Stack", "Hash Table", "Graph"],
                        correctIndex: 1,
                        explanation:
                          "Stack mengeluarkan elemen yang terakhir kali dimasukkan (Last In, First Out).",
                      },
                      {
                        order: 3,
                        questionText:
                          "Mengakses elemen berdasarkan indeks pada array statis memiliki kompleksitas waktu...",
                        optionsJson: ["O(1)", "O(log n)", "O(n)", "O(n log n)"],
                        correctIndex: 0,
                        explanation:
                          "Alamat memori elemen array dapat dihitung langsung dari base address + indeks sehingga O(1).",
                      },
                      {
                        order: 4,
                        questionText:
                          "Operasi menyisipkan node baru di awal Singly Linked List (dengan pointer head) membutuhkan waktu...",
                        optionsJson: ["O(1)", "O(log n)", "O(n)", "O(n^2)"],
                        correctIndex: 0,
                        explanation:
                          "Cukup arahkan next node baru ke head lalu perbarui head, sehingga O(1).",
                      },
                      {
                        order: 5,
                        questionText:
                          "Struktur data yang paling tepat untuk mengantre tugas printer secara adil adalah...",
                        optionsJson: ["Stack", "Queue", "Binary Tree", "Set"],
                        correctIndex: 1,
                        explanation:
                          "Queue menggunakan prinsip FIFO (First In, First Out) sehingga tugas yang masuk lebih dulu diproses lebih dulu.",
                      },
                    ],
                  },
                },
              ],
            },
          },
        ],
      },
    },
  });
}

function isExecutedDirectly() {
  if (
    typeof process === "undefined" ||
    !Array.isArray(process.argv) ||
    !process.argv[1]
  ) {
    return false;
  }
  if (typeof import.meta === "undefined" || typeof import.meta.url !== "string") {
    return false;
  }
  try {
    const entryPath = path.resolve(process.argv[1]);
    const selfPath = path.resolve(fileURLToPath(import.meta.url));
    if (process.platform === "win32") {
      return entryPath.toLowerCase() === selfPath.toLowerCase();
    }
    return entryPath === selfPath;
  } catch {
    return false;
  }
}

if (isExecutedDirectly()) {
  const prisma = new PrismaClient();
  seedDatabase(prisma)
    .then(() => {
      console.info("[seed] Database seed selesai dijalankan secara idempoten.");
    })
    .catch((err) => {
      console.error("[seed] Gagal menjalankan seed database:", err);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
