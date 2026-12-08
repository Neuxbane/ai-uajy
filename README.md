<p align="center">
  <img src="./public/assets/uajy-header-logo.png" alt="Logo Universitas Atma Jaya Yogyakarta" width="320" />
</p>

<h1 align="center">UAJY AI — Asisten Akademik Cerdas</h1>

<p align="center">
  Asisten akademik berbasis AI dan <strong>Model Context Protocol (MCP)</strong> untuk ekosistem Universitas Atma Jaya Yogyakarta (Kuliah Moodle, SIAKAD, dan SIKMA).
</p>

---

## Fitur Utama

- **Integrasi Standar MCP (Streamable HTTP)**: Terhubung langsung ke server MCP standar (`kuliah`, `siakad`, `sikma`) menggunakan protokol JSON-RPC 2.0 (`initialize`, `tools/list`, `tools/call`), serta kompatibel dengan endpoint MCP kustom dari pihak ketiga.
- **Konversi Dokumen Lokal di Browser**: Mengonversi `PDF`, `DOCX`, `PPT`, `PPTX`, dan `XLSX` menjadi LaTeX (`.tex`) maupun NXMD secara lokal di browser tanpa mengirim berkas mentah ke server.
- **Artifacts & File Workspace**: Mengelola materi kuliah, tugas, kuis interaktif, aplikasi HTML/SPA, dan ekspor arsip `.zip` dalam satu sesi kerja.
- **Asisten Suara & Teks (Gemini Live)**: Mendukung interaksi percakapan real-time dengan pemanggilan tool otomatis (`kuliah_*`, `siakad_*`, `sikma_*`).

## Cara Kerja Sistem

```mermaid
flowchart LR
    User["Mahasiswa / Pengguna"] --> UI["Browser UI (React + Vite)"]
    UI --> Gemini["Gemini Live API"]
    UI --> Conv["Konverter Lokal (PDF/DOCX/PPT/PPTX/XLSX -> LaTeX)"]
    UI --> GW["apiGateway.ts (Standard MCP Client)"]

    GW -->|"POST /api/app-proxy (JSON-RPC 2.0 + Mcp-Session-Id)"| Proxy["Vite Proxy (/api/app-proxy)"]

    Proxy -->|"POST /mcp (rmcp Streamable HTTP)"| K["uajy-kuliah-mcp (Rust)"]
    Proxy -->|"POST /mcp (rmcp Streamable HTTP)"| S["uajy-siakad-mcp (Rust)"]
    Proxy -->|"POST /mcp (rmcp Streamable HTTP)"| M["uajy-sikma-mcp (Rust)"]

    K -->|"Cookie + Moodle Ajax/HTML"| PK["kuliah.uajy.ac.id"]
    S -->|"Cookie + ASP.NET/JSON"| PS["siakad.uajy.ac.id"]
    M -->|"Cookie + HTML/Multipart"| PM["sikma.uajy.ac.id"]
```

## Struktur Direktori

```text
ai-uajy/
├── public/
│   ├── assets/
│   │   ├── uajy-header-logo.png
│   │   └── uajy-logo-only.png
│   └── favicon.svg
├── src/
│   ├── components/         # Komponen UI React
│   ├── services/
│   │   ├── apiGateway.ts   # Klien standar MCP Streamable HTTP & manajemen sesi
│   │   ├── converterService.ts
│   │   ├── legacyOfficeParser.ts
│   │   ├── fileStorageService.ts
│   │   └── geminiLiveService.ts
│   └── App.tsx
├── vite.config.ts          # Konfigurasi Vite + proxy lokal /api/app-proxy
├── Dockerfile
└── docker-compose.yml
```

## Memulai Secara Lokal

### Prasyarat

- **Node.js** >= 20 dan **npm**
- Kunci API Gemini pada variabel lingkungan server (`GEMINI_API_KEY` di **Settings > Secrets** atau berkas `.env` server)

### Instalasi & Menjalankan

1. **Kloning repositori**
   ```bash
   git clone <url-repositori>
   cd ai-uajy
   ```

2. **Pasang dependensi**
   ```bash
   npm install
   ```

3. **Konfigurasi variabel lingkungan server (opsional)**
   Atur `GEMINI_API_KEY` dan daftar server MCP agnostik melalui variabel lingkungan `MCP_SERVERS` (format JSON array atau daftar `Nama|URL` dipisahkan koma):
   ```env
   GEMINI_API_KEY=your_gemini_api_key
   MCP_SERVERS=Kuliah|http://127.0.0.1:3001/mcp,SIAKAD|http://127.0.0.1:3002/mcp,SIKMA|http://127.0.0.1:3003/mcp
   ```
   Seluruh endpoint MCP juga dapat ditambah, diubah, diaktifkan, atau dihapus langsung dari panel **Alat MCP** di dalam aplikasi tanpa perlu mengubah kode.

4. **Jalankan mode pengembangan**
   ```bash
   npm run dev
   ```

5. **Build produksi & pemeriksaan tipe**
   ```bash
   npm run build
   npm run lint
   ```

## Panduan Kolaborasi (Berkontribusi)

Kontribusi dari mahasiswa, dosen, maupun pengembang sangat terbuka! Ikuti langkah berikut agar kolaborasi berjalan rapi:

1. **Fork & buat branch baru** dari `main`:
   ```bash
   git checkout -b feat/nama-fitur-anda
   ```
2. **Jaga kebersihan kode**:
   - Pastikan `npm run build` (`tsc -b && vite build`) dan `npm run lint` lolos tanpa error sebelum mengajukan perubahan.
   - Jangan menyertakan kredensial, berkas `.env`, atau data sesi pribadi ke dalam commit.
3. **Commit dengan pesan yang jelas**:
   - Gunakan format deskriptif, misalnya: `feat: tambah pratinjau tabel xlsx` atau `fix: perbaiki parsing sesi mcp`.
4. **Buka Pull Request (PR)**:
   - Jelaskan latar belakang perubahan, cara menguji, dan sertakan tangkapan layar jika mengubah tampilan UI.

Untuk laporan bug atau usulan fitur, silakan buka **Issue** baru dengan langkah reproduksi yang jelas.
