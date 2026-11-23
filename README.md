# IoT Worker Safety & OHS Monitoring System

Sistem Internet of Things (IoT) untuk pemantauan kesehatan dan keselamatan kerja (Occupational Health and Safety / OHS) secara *real-time*. Proyek skripsi ini menggunakan arsitektur **Hybrid Cloud-Edge**, di mana proses penerimaan data (ingestion) dan penyimpanan dilakukan secara terpusat di cloud (24/7), sementara visualisasi dan monitoring lokal dilakukan di sisi *edge* (laptop/PC lokal).

---

## 📂 Struktur Repositori

Proyek ini dibagi menjadi 3 komponen utama (folder):

```text
├── database/            # Skema database dan migrasi menggunakan node-pg-migrate
├── ingest-worker/       # Layanan cloud worker untuk menangkap MQTT dan menulis ke PostgreSQL
└── local-monitoring/    # Dashboard Node-RED lokal untuk visualisasi dan pemantauan (Read-Only)
```

## Menjalankan monitoring lokal

Jalankan perintah berikut dari folder `local-monitoring`:

```sh
npm install
npm start
```

Pada penggunaan pertama, `npm start` meminta konfigurasi PostgreSQL, `CHAT_ID` Telegram (opsional), dan port Node-RED. PostgreSQL dapat dikonfigurasi dengan connection URL atau dengan mengisi detail host/port/database/user/password. Konfigurasi disimpan di `.env` dan flow awal disalin ke `nodered-data` hanya jika belum ada, sehingga flow yang kemudian diedit melalui editor tidak tertimpa.

Setelah Node-RED berjalan, editor tersedia di `http://localhost:1880` dan dashboard di `http://localhost:1880/dashboard/main` (port mengikuti konfigurasi). `npm run init` menjalankan alur yang sama.

## Keamanan sebelum push

- Simpan kredensial lokal di file `.env`; jangan commit file tersebut. File `.env.example` hanya berisi placeholder dan boleh dijadikan template.
- Jangan commit log, dump database, backup, atau data operasional. Data lokasi dan kesehatan pekerja bersifat sensitif; jangan masukkan nilainya ke log atau contoh publik.
- Jika kredensial pernah ter-push, segera rotasi kredensial tersebut. Menghapus file pada commit terbaru saja tidak menghapusnya dari riwayat Git.
