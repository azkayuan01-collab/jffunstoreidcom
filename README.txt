JFFUNSTORE.id — versi 2.0 (Node.js + Express)

JALANKAN LOKAL:
1. Install Node.js 18 atau lebih baru.
2. Buka terminal pada folder ini.
3. Jalankan: npm install
4. Jalankan: npm start
5. Buka http://localhost:3000

ADMIN:
- Buka /admin.html
- Password default: 2468
- Untuk deployment, atur environment variable ADMIN_PASSWORD=2468.

DEPLOY RAILWAY (lanjutan project sebelumnya):
- Push seluruh isi folder ini ke repo GitHub jffunstore.
- Deploy repo di Railway sebagai Node.js service.
- Variables: ADMIN_PASSWORD=2468.
- Tambahkan persistent volume dan mount ke /app/storage.
- Generate domain publik Railway.

FITUR:
- Paket 50–1.000 Robux, kelipatan 50; 50 R = Rp7.500, nominal mulai 100 R = Rp130/Robux.
- QRIS dinamis dibuat dari payload QRIS DANA JFFUNStore yang diberikan, dengan nominal sesuai pilihan 50–1.000 Robux.
- Validasi username melalui endpoint publik Roblox.
- Upload bukti bayar JPG/PNG/WEBP maksimal 5 MB.
- Kode pesanan, cek status, chat per pesanan, live chat umum.
- Dashboard admin: verifikasi/status pesanan dan balas chat.
- Leaderboard dan riwayat pembelian hanya menghitung pesanan berstatus Selesai.

CATATAN PENTING:
- Pembayaran masih diverifikasi manual oleh admin; aplikasi ini tidak menerima notifikasi pembayaran otomatis dari penyedia QRIS.
- QRIS dibuat berdasarkan payload QRIS merchant yang diberikan dan nominal diisi otomatis sesuai pilihan Robux. Uji scan nominal kecil terlebih dahulu sebelum dibuka ke publik untuk memastikan QR tetap diterima oleh aplikasi pembayaran.
- Paket tersedia dimulai dari 50 Robux; 10 Robux tidak termasuk daftar harga yang diminta.
- Pengiriman Robux tidak otomatis. Admin perlu memproses pesanan setelah pembayaran tervalidasi.
- Data pesanan dan chat disimpan di storage/data.json dan bukti bayar di storage/uploads. Persistent volume Railway wajib agar data tidak hilang saat redeploy.
- Jangan pernah meminta password atau cookie Roblox dari pembeli.
