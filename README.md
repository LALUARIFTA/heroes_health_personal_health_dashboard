# Heroes Health — Personal Health Dashboard

Dibuat oleh [Lalu Arif Trasna Ashari](https://github.com/LALUARIFTA) · [Portofolio](https://porto.laluarif.site/)

Template dashboard kesehatan responsif berbasis HTML, JavaScript, Tailwind CSS, dan Chart.js. Demo bisa dibuka tanpa akun dan tidak memerlukan backend atau API key.

[**Buka demo langsung**](https://laluarifta.github.io/heroes_health_personal_health_dashboard/)

## Preview

![Preview Heroes Health: statistik kesehatan, jadwal obat, tren mingguan, dan kalender kunjungan](docs/images/dashboard-preview.png)

## Fitur

- Ringkasan target kesehatan, program, dan grafik mingguan.
- Jadwal obat serta daftar yang dapat ditambah, diubah, difilter, dan dihapus.
- Kalender kunjungan, direktori spesialis, dan pusat notifikasi.
- Pengaturan profil dan tombol **Reset Demo Data** untuk mengembalikan data contoh.

Demo menggunakan data contoh, bukan rekam medis atau saran medis. Perubahan hanya disimpan di browser yang digunakan, tidak dikirim ke server, dan tidak tersinkron antar perangkat. Jangan masukkan data kesehatan pribadi.

## Menjalankan secara lokal

Gunakan Node.js 24 LTS.

```bash
npm ci
npm run dev
```

Buka URL lokal yang ditampilkan Vite. Untuk mencoba versi produksi:

```bash
npm run build
npm run preview
```

## Struktur proyek

| Lokasi | Isi |
| --- | --- |
| `index.html` | Kerangka dashboard dan titik masuk frontend |
| `src/main.js` | Tampilan, grafik, dan interaksi dashboard |
| `src/data/` | Data contoh dan penyimpanan di browser |
| `src/ui/` | Ikon yang dipakai dashboard |
| `src/styles/` | Gaya dashboard dan Tailwind CSS |
| `public/images/avatars/` | Avatar data contoh |
| `docs/images/` | Screenshot preview README |
| `.github/workflows/` | Build dan publikasi GitHub Pages |

## Menggunakan sebagai template

1. Pilih **Use this template → Create a new repository** di GitHub.
2. Ubah data contoh di `src/data/demo.js` dan sesuaikan tampilan di `src/styles/dashboard.css` serta `tailwind.config.js`.
3. Di repo baru, buka **Settings → Pages** dan pilih **GitHub Actions** sebagai sumber. Jalankan **Deploy to GitHub Pages** dari tab **Actions**, atau push perubahan ke `main`.
4. Salin URL dari **Settings → Pages** dan perbarui tautan demo di README repo baru.

Untuk hosting statis lain, unggah isi `dist/` setelah menjalankan `npm run build`.
