# DOKUMEN SPESIFIKASI SISTEM: SPORT TRACKER & REAL-TIME DASHBOARD

## 1. PROFIL PERANGKAT KORAS (HARDWARE PROFILE)

* **Nama Alat:** Sport Tracker
* **Deskripsi Perangkat:** Sport Tracker adalah sebuah perangkat keras IoT bertipe *wearable* (dapat dikenakan pada tubuh) berbasis mikrokontroler ESP32. Alat ini dirancang khusus untuk memantau performa olahraga, melacak metrik fisiologis, serta menganalisis kualitas gerakan pengguna secara *real-time*. Perangkat ini memanfaatkan teknologi *Bluetooth Low Energy* (BLE) untuk mengirimkan data sensor secara efisien ke perangkat dashboard tanpa memerlukan konsumsi daya yang besar.
* **Fitur Utama Perangkat:**
    * **Real-time Heart Rate Monitoring:** Memantau aktivitas kelistrikan jantung pengguna selama beraktivitas.
    * **Automated Repetition Counter:** Menghitung jumlah repetisi olahraga secara otomatis (misalnya: *Push-up, Squat, Lompat Tali*, dll).
    * **Intelligent Posture Correction:** Mendeteksi kesalahan postur tubuh saat berolahraga dan memberikan peringatan jika kondisi tidak ideal bertahan selama 5 detik.
    * **Low Energy Data Streaming:** Transmisi data nirkabel menggunakan protokol BLE yang efisien dan responsif.

---

## 2. SPESIFIKASI DATA SENSOR & STRUKTUR INFORMASI DASHBOARD

Berikut adalah daftar informasi yang diolah dan ditampilkan pada dashboard, lengkap dengan asal data mentah (*raw data*) dari mikrokontroler serta algoritma pemrosesan di balik layar:

1. **Jumlah Repetisi Olahraga (Repetition Counter)**
   * **Asal Data:** Sensor IMU GY-85 (Data akselerometer `AX, AY, AZ` dan giroskop `GX, GY, GZ`).
   * **Pengolahan Data:** Dashboard menerapkan algoritma *peak detection* dan *thresholding*. Ketika pengguna bergerak, nilai akselerasi pada sumbu vertikal/dominan akan membentuk pola gelombang sinusoidal. Satu gerakan naik-turun penuh yang melewati ambang batas (*threshold*) atas dan bawah dihitung sebagai 1 repetisi fungsional.

2. **Detak Jantung Saat Ini (Current BPM)**
   * **Asal Data:** Sensor AD8232 (Mengirimkan string data analog `ADC_RAW: [int]`).
   * **Pengolahan Data:** Nilai mentah `ADC_RAW` dibersihkan dari *noise* gerakan menggunakan *Moving Average Filter*. Algoritma kemudian mendeteksi puncak gelombang R (puncak tertinggi dalam satu detak jantung). Jarak antar puncak (R-to-R interval) dihitung dalam milidetik, lalu dikonversi menjadi satuan BPM (*Beats Per Minute*) melalui rumus: $BPM = 60000 / \text{Interval R-to-R}$.

3. **Grafik Denyut Jantung Real-Time (EKG Sederhana)**
   * **Asal Data:** Sensor AD8232 (`ADC_RAW`).
   * **Pengolahan Data:** Data analog yang telah terfilter diplot langsung ke dalam grafik garis (*line chart*) secara berurutan berdasarkan waktu (sumbu X). Grafik ini bergerak secara dinamis memberikan representasi visual visualisasi detak jantung aktif pengguna.

4. **Status Postur Tubuh & Peringatan (Posture Status & Alert)**
   * **Asal Data:** Sensor IMU GY-85 (Data akselerometer `AX, AY, AZ`).
   * **Pengolahan Data:** Sistem menghitung sudut kemiringan sensor (*pitch* dan *roll*) menggunakan rumus trigonometri dasar terhadap gaya gravitasi. Jika sudut kemiringan melewati batas toleransi postur ideal dari jenis olahraga yang dipilih, aplikasi mengaktifkan pencatat waktu (*timer*). Jika postur salah tersebut bertahan selama 5 detik berturut-turut, status UI berubah menjadi "Peringatan Postur" dan memicu alarm visual.

5. **Skor Kualitas Postur (Posture Score)**
   * **Asal Data:** Akumulasi log status postur dari pengolahan data IMU GY-85 selama satu sesi.
   * **Pengolahan Data:** Sistem membandingkan durasi waktu pengguna berada dalam posisi ideal dengan total durasi latihan menggunakan rumus: $(\text{Durasi Postur Ideal} / \text{Total Durasi Latihan}) \times 100\%$. Hasil akhir berupa persentase kualitas gerakan yang ditampilkan di akhir sesi.

6. **Zona Intensitas Latihan (Heart Rate Zones)**
   * **Asal Data:** Akumulasi nilai BPM (AD8232) dan input umur pada profil pengguna.
   * **Pengolahan Data:** Sistem menghitung Detak Jantung Maksimal (HR Max) dengan rumus $220 - \text{Umur}$. Total waktu olahraga kemudian diklasifikasikan ke dalam 5 zona intensitas (Warm-up, Fat Burn, Cardio, Training, Peak) berdasarkan persentase HR Max yang dicapai pengguna sepanjang latihan.

7. **Estimasi Kalori Terbakar (Calories Burned)**
   * **Asal Data:** Rata-rata BPM (AD8232), durasi latihan, serta input berat badan & jenis kelamin pengguna.
   * **Pengolahan Data:** Menggunakan formula standar ilmiah pengukur kalori berbasis detak jantung (Keytel's Formula) untuk mengkalkulasi estimasi energi yang terbakar dalam satuan kilokalori (kkal).

8. **Kecepatan Rata-rata Gerakan (Pace/Rhythm)**
   * **Asal Data:** Total jumlah repetisi (IMU GY-85) dan total durasi latihan (*timer* sistem).
   * **Pengolahan Data:** Membagi total durasi waktu latihan dengan jumlah repetisi yang berhasil dilakukan untuk menghasilkan metrik ritme (contoh: "Rata-rata 1.8 detik per repetisi").

9. **Status Koneksi & Kekuatan Sinyal Perangkat (System Health)**
   * **Asal Data:** Metadata koneksi modul Bluetooth/BLE.
   * **Pengolahan Data:** Dashboard membaca nilai RSSI (*Received Signal Strength Indicator*) dari transmisi BLE perangkat, kemudian mengonversinya menjadi indikator bar sinyal visual serta teks status ("Terhubung" / "Terputus").

---

## 3. ARSITEKTUR TEKNOLOGI (TECH-STACK)

Dipilih berdasarkan prinsip **keringanan sistem, performa tinggi (*real-time*), dan hemat penggunaan memori (RAM)** agar proses pengembangan berjalan lancar meskipun menggunakan perangkat komputer berspesifikasi rendah:

* **Lapisan Penerima Data:** **Web Bluetooth API**
    * *Alasan:* Berjalan secara *native* di dalam browser modern. Dashboard dapat langsung menangkap data stream BLE dari ESP32 tanpa membutuhkan server backend atau *gateway* tambahan. Sangat hemat RAM dan memangkas latensi.
* **Lapisan Antarmuka (Frontend Framework):** **Vanilla JavaScript (ES6+)**
    * *Alasan:* Menghindari kompilasi berat dari framework besar seperti React atau Angular. Kode dieksekusi langsung oleh browser, memastikan pemrosesan ribuan data sensor per detik berjalan lancar tanpa *lagging*.
* **Lapisan Desain (Styling):** **Pure CSS3 (Tanpa Framework/Library)**
    * *Alasan:* Memberikan kontrol penuh atas optimalisasi tata letak, menghindari beban *file* pihak ketiga (seperti Tailwind atau Bootstrap), serta menjamin performa rendering animasi UI yang maksimal.
* **Lapisan Visualisasi Data:** **Chart.js (dengan Plugin Streaming)**
    * *Alasan:* Memanfaatkan HTML5 Canvas yang sangat cepat dan ringan untuk merender grafik garis EKG *real-time* berbasis waktu (*time-series*).
* **Lapisan Backend (Opsional - Log Historis):** **Node.js + Express.js**
    * *Alasan:* Arsitektur *asynchronous* yang sangat andal untuk mengalirkan data (*data streaming*) secara lokal dengan jejak memori (*RAM footprint*) yang sangat kecil.
* **Lapisan Komunikasi Backend-Frontend:** **Socket.io (WebSockets)**
    * *Alasan:* Menyediakan pipa komunikasi dua arah berlatensi rendah untuk mendistribusikan data olahan ke dashboard.
* **Lapisan Penyimpanan Data:** **SQLite**
    * *Alasan:* Database relasional berbasis satu file lokal. Tidak memerlukan *background service* yang berjalan terus-menerus (seperti MySQL), sehingga menghemat kapasitas RAM laptop secara signifikan namun tetap cepat dalam menyimpan log sesi olahraga.

---

## 4. DESAIN ANTARMUKA, TEMA, & HIRARKI VISUAL

### A. Tema: *Futuristic Cyber-Athletic (Dark Mode)*
Mengadopsi nuansa mode gelap premium untuk mengurangi kelelahan mata pengguna saat memantau dashboard, dikombinasikan dengan sentuhan efek *Glassmorphism* (kartu semi-transparan) dan aksen *neon glow* pada metrik-metrik krusial agar mudah dibaca dari jarak jauh saat berolahraga.

### B. Palet Warna (Color Palette)

| Komponen UI | Nama Warna | Kode Hex | Implementasi / Fungsi Visual |
| :--- | :--- | :--- | :--- |
| Background Utama | Deep Midnight Blue | `#0B0F19` | Dasar layar, memberikan kontras tinggi bagi elemen neon. |
| Kontainer / Kartu | Dark Slate Gray | `#161F30` (A: 70%) | Wadah informasi individual dengan efek transparan. |
| Angka & Metrik Utama | Electric Cyan | `#00D2FF` | Digunakan untuk teks jumlah repetisi agar terlihat mencolok. |
| Status Aman / Sukses | Bio Neon Green | `#39FF14` | Menandakan status "Postur Baik" atau zona latihan aman. |
| Status Peringatan | Cyber Amber | `#FF9F00` | Indikator peringatan postur salah ketika masuk hitungan 5 detik. |
| Metrik Jantung / BPM | Pulse Crimson Red | `#FF3366` | Digunakan khusus untuk teks angka BPM dan grafik garis EKG. |

### C. Tipografi (Typography)
* **Font Kosakata / Keterangan:** **Inter** atau **Roboto** (Jenis Sans-serif dengan tingkat keterbacaan tinggi untuk label, menu, dan teks penjelasan kecil).
* **Font Metrik / Angka:** **Rajdhani** atau **Orbitron** (Font bergaya semi-futuristik dengan struktur numerik yang tegas, memastikan angka repetisi dan BPM yang terus berubah secara *real-time* tetap terbaca jelas dalam sekali lirik).

### D. Tata Letak (Layout) & Hirarki Visual
* **Pembagian Area Layar (Zonasi):**
    * **Sisi Kiri / Atas (Actionable Data Zone):** Berisi metrik berukuran besar yang membutuhkan tindakan atau pemantauan instan: Kotak Status Postur (Hijau/Jingga) dan Angka Penghitung Repetisi (Ukuran Font besar, minimal `4rem`).
    * **Sisi Kanan / Bawah (Analytical Data Zone):** Berisi visualisasi data perkembangan dan tren: Grafik garis EKG jantung, diagram lingkaran (*pie chart*) Zona Intensitas Latihan, dan ringkasan kalori.
* **Skala Responsif:** Ukuran teks pada metrik utama ditingkatkan sebesar 30% dari standar UI biasa, mengantisipasi perilaku pengguna yang meletakkan perangkat dashboard (HP/Laptop) sejauh 1-2 meter di lantai saat melakukan gerakan olahraga.