# PROGNOVA — Dashboard Analisis Kesintasan Pasien Kanker

Prototipe dashboard interaktif, luaran riset *Pemodelan Time-to-Event Waktu Ketahanan Hidup Pasien Kanker melalui Pendekatan Statistical and Machine Learning Survival Analysis berbasis SHAP* (Illona Anindya, Laboratorium Analisis Big Data, FMIPA UNESA, 2026).

**PROGNOVA** = *prognosis* + *nova*. *Nova* (Latin) berarti "baru", dan dalam astronomi adalah bintang yang tiba-tiba bersinar terang: cara baru membaca prognosis pasien kanker dengan menggabungkan model statistik, machine learning, dan penjelasan SHAP. Logonya kurva kesintasan bertingkat yang berujung pada sebuah bintang.

**Demo online:** https://prognova-unesa.netlify.app (data tersimpan di browser masing-masing pengguna).

## Dua cara membuka

| Cara | Untuk apa | Penyimpanan data |
|---|---|---|
| **File HTML** — `PROGNOVA-Dashboard.html` | Dibuka langsung dengan klik dua kali, tanpa instalasi, bisa offline | Di peramban yang dipakai saja |
| **Localhost** — `http://localhost:4321` | Dipakai bersama (misalnya di jaringan RS), data pengguna/riwayat/dataset terpusat | Folder `data/` di komputer server |

### Menjalankan localhost

Butuh [Node.js](https://nodejs.org) versi 18 atau lebih baru. Tidak perlu `npm install` untuk sekadar menjalankan.

- Windows: klik dua kali **`Jalankan-PROGNOVA.bat`**, lalu buka `http://localhost:4321`.
- Atau dari terminal di folder ini:

```bash
node server.mjs
```

Opsi: `node server.mjs --port 8080` untuk port lain, `node server.mjs --lan` agar bisa diakses komputer lain di jaringan yang sama (alamat LAN ditampilkan di terminal).

## Login

| Peran | Cara masuk |
|---|---|
| Tenaga medis | Nama dan kata sandi bebas. Nama baru otomatis menjadi akun baru; saat masuk lagi kata sandinya harus sama. |
| Pasien | Sama seperti tenaga medis. Pasien hanya bisa membuka Prediksi pasien dan Riwayat prediksinya sendiri. |
| Admin rumah sakit | Hanya akun yang sudah terdaftar (`admin` / `prognova-admin`). Akun admin tidak bisa dibuat dari halaman login. |

Admin dapat menonaktifkan akun dan mengganti kata sandi di **Panel admin → Pengguna**.

> Autentikasi ini untuk prototipe: kata sandi disimpan sebagai hash SHA-256 bergaram, tetapi pemeriksaan dilakukan di browser. Untuk pemakaian dengan data pasien sungguhan, pindahkan autentikasi ke server, gunakan HTTPS, dan verifikasi identitas pasien (misalnya No. RM + tanggal lahir) sebelum akun pasien aktif.

## Isi dashboard

| Halaman | Isi | Kaitan dengan proposal |
|---|---|---|
| Ringkasan | KPI kohort, kurva Kaplan-Meier + IK 95%, capaian indikator Bagian 3.6, profil 33 jenis kanker, alur riset | Tujuan a–c, indikator capaian |
| Kurva kesintasan | Kaplan-Meier per stadium/jenis kelamin/usia/ras/jenis kanker, uji log-rank, tabel at-risk, median | EDA (Kaplan-Meier, log-rank) |
| Faktor risiko | Forest plot Cox PH bertingkat, uji Schoenfeld & VIF, Extended Cox, competing risks (CIF, cause-specific vs Fine-Gray) | Pemodelan statistik |
| Kinerja model | C-index + IK bootstrap, IBS, Brier(t), AUC(t), kalibrasi, CV 5-fold, uji berpasangan, stratifikasi risiko | Evaluasi C-index & IBS |
| Interpretasi SHAP | Kepentingan global, konsistensi 5 ukuran, arah pengaruh, permutation importance, efek usia, SurvSHAP(t) | Interpretasi SHAP |
| **Prediksi pasien** | Input kovariat → kurva S(t), probabilitas 1/3/5 tahun, median, persentil risiko, SHAP lokal, SurvSHAP(t), cetak/simpan | **Luaran dashboard: menerima kovariat & menampilkan probabilitas kesintasan** |
| Riwayat prediksi | Daftar prediksi tersimpan, buka ulang, ekspor CSV | Dukungan keputusan klinis |
| Analisis dataset | Unggah CSV/TSV/XLSX/JSON dataset kanker lain → pemetaan kolom otomatis → KM, log-rank, Cox PH, validasi eksternal 3 model, unduh prediksi | Pengembangan lanjutan ke data RS riil |
| Panel admin | Registri model, pengguna, tinjauan dataset, log audit, pengaturan (nama institusi, model bawaan, ambang kategori risiko) | Peran admin RS |
| Tentang riset | Latar belakang, rumusan masalah, metode, tim, luaran | — |

Bahasa: Indonesia, English, 中文 (pojok kanan atas). Tema: terang, gelap, atau mengikuti sistem.

## Model yang berjalan di dashboard

Ketiga model dijalankan langsung di peramban dari bobot hasil pelatihan; tidak ada data pasien yang dikirim ke internet.

- **Cox PH (Model B)** — 44 kovariat, ridge 0,01
- **Soft Survival Trees** — 64 pohon, kedalaman 3, 1.151 epoch
- **DeepSurv** — lapisan (64, 32), weight decay 1e-3, 110 epoch

Preprocessing Section 1, 2, dan 4 notebook diputar ulang dari `TCGA-CDR-SupplementalTableS1.xlsx` (split 80/20, seed 42). Hasilnya cocok dengan notebook:

| Model | C-index uji notebook | C-index uji dashboard | IBS dashboard |
|---|---|---|---|
| Cox PH | 0,7895 | 0,7895 | 0,1287 |
| Soft Survival Trees | 0,7858 | 0,7858 | 0,1299 |
| DeepSurv | 0,7796 | 0,7796 | 0,1315 |

SHAP lokal di halaman Prediksi adalah nilai Shapley eksak untuk 5 variabel klinis (usia, jenis kelamin, stadium, jenis kanker, ras) terhadap 80 pasien latih sebagai latar, pada skala log-risiko; SurvSHAP(t) memakai cara yang sama pada S(t).

Data contoh di halaman Analisis dataset (`src/data/demo-rs-sintetis.csv`, 640 pasien) adalah **data sintetis** yang disimulasikan dari model Cox, bukan data pasien sungguhan.

## Mengembangkan / membangun ulang

```bash
npm install
```

```bash
npm run dev
```

```bash
npm run build:all
```

`npm run build` menghasilkan `dist/` (dipakai `server.mjs`), `npm run build:single` menghasilkan `dist-single/index.html` (satu file HTML mandiri).

Untuk menghitung ulang data & bobot model (`src/data/*.json`) dari dataset TCGA, gunakan Python dengan `torch`, `lifelines`, `pandas`, `scikit-learn`, `openpyxl`:

```bash
python scripts/export_data.py "path/ke/TCGA-CDR-SupplementalTableS1.xlsx" src/data
```

Teknologi: React, Tailwind CSS, [shadcn/ui charts](https://ui.shadcn.com/charts) (Recharts), [Motion](https://motion.dev), [anime.js](https://animejs.com), Phosphor Icons, Papa Parse, SheetJS.

## Catatan

Prototipe riset untuk mendukung, bukan menggantikan, penilaian klinis. Model dilatih pada data publik TCGA dan belum divalidasi pada data rumah sakit di Indonesia.
