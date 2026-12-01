# NIGHTMARE: THE ABANDONED

A full 3D multiplayer survival horror web game built with **Three.js**, **Socket.IO**, **Node.js / Express**, **Firebase Authentication & Firestore**, and **Tailwind CSS** — playable on PC/Laptop and Android landscape browsers.

## Features
- **Opening Cinematic**: Rain-soaked abandoned hospital approach with flying crows, lightning flashes, flickering facade neon, and glitch title reveal.
- **Animated 3D Horror Lobby**: Live reception lobby with animated survivor, drifting ground fog, rolling haunted wheelchair, ticking wall clock, self-swinging door, passing shadow figure, and distant Watcher silhouettes.
- **Abandoned Hospital 3D Map**: 9 interconnected zones (Main Reception Lobby, Central Corridor, Operating Theater, Patient Ward B, Sub-Level Morgue, Medical Storage, Generator Basement via walkable staircase, Hospital Courtyard, and Foggy Perimeter Forest) with full wall/door collision.
- **The Watcher AI**: 6-state server-authoritative monster AI (`IDLE`, `PATROL`, `INVESTIGATE`, `CHASE`, `ATTACK`, `SEARCH`) with vision line-of-sight, noise detection, door opening, and dynamic jumpscares.
- **Online Multiplayer (Up to 4 Players)**: Public & private rooms, Room IDs, invite links (`?room=CODE`), Ready & Host systems, reconnect tokens, and automatic Offline Practice Mode fallback.
- **Account System**: Firebase Google Login, Email/Password Register & Login, Guest Login, Level/XP progression, Match Stats, Daily Rewards, and Shop.
- **PC & Android Controls**: WASD + Mouse Look + Pointer Lock on PC; responsive virtual left analog stick + right touch-swipe camera + thumb action buttons on Android landscape.
- **4 Quality Presets**: `LOW`, `MEDIUM`, `HIGH`, `ULTRA` optimized down to 3 GB RAM Android phones.

## Project Structure
```
nightmare-the-abandoned/
├── index.html
├── package.json
├── README.md
├── server.ts                  # Full-stack Express + Vite + Socket.IO server
├── server/
│   ├── rooms.ts               # TypeScript authoritative room & Monster AI manager
│   ├── server.js              # Standalone Node.js ESM Socket.IO server
│   └── rooms.js               # Standalone ESM room & Monster AI manager
└── src/
    ├── App.tsx
    ├── index.css
    ├── components/
    │   ├── OpeningCinematic.tsx
    │   ├── MainLobbyUI.tsx
    │   ├── LobbyModals.tsx
    │   ├── LoadingScreen.tsx
    │   ├── GameHUD.tsx
    │   └── GameOverlays.tsx
    ├── engine/
    │   ├── HospitalScene.ts
    │   ├── models.ts
    │   ├── textures.ts
    │   ├── audio.ts
    │   └── controls.ts
    ├── game/
    │   ├── types.ts
    │   ├── mapData.ts
    │   ├── collision.ts
    │   ├── monsterAI.ts
    │   ├── rules.ts
    │   ├── catalog.ts
    │   └── rules.test.ts
    └── services/
        ├── firebase.ts
        └── multiplayer.ts
```

---

## Panduan Deployment GitHub Pages + Backend Multiplayer

GitHub Pages hanya melayani file statis frontend (`index.html`, JS, CSS), sehingga server Socket.IO multiplayer harus di-host di layanan Node.js yang mendukung WebSocket (seperti **Render**, **Railway**, atau **Fly.io**).

### 1. Membuat Repository GitHub
1. Buat repository baru di GitHub (misalnya `nightmare-the-abandoned`).
2. Di komputer lokal, inisialisasi Git di root folder project:
   ```bash
   git init
   git branch -M main
   git remote add origin https://github.com/<USERNAME>/nightmare-the-abandoned.git
   ```

### 2. Upload Semua File
```bash
git add .
git commit -m "Initial release: NIGHTMARE: THE ABANDONED"
git push -u origin main
```

### 3. Mengaktifkan GitHub Pages (Frontend)
1. Pastikan `vite.config.ts` menggunakan `base: './'` jika repo bukan root domain, lalu build:
   ```bash
   npm install
   npm run build
   ```
2. Push isi folder `dist/` ke branch `gh-pages` atau gunakan GitHub Actions (`actions/deploy-pages`) untuk mempublikasikan `dist/`.
3. Buka **Repository -> Settings -> Pages**, pilih source **GitHub Actions** atau branch **`gh-pages`**, lalu simpan.

### 4. Deploy Backend Multiplayer (Node.js + WebSocket)
1. Daftar/login di **Render.com** atau **Railway.app** dan hubungkan repository GitHub yang sama.
2. Pilih **New Web Service**:
   - **Build Command**: `npm install`
   - **Start Command**: `node server/server.js`
   - **Environment Variables**:
     - `PORT=3001` (atau biarkan platform menyuntikkan `PORT`)
     - `ALLOWED_ORIGINS=https://<USERNAME>.github.io`
3. Deploy dan salin URL publik HTTPS backend Anda (misalnya `https://nightmare-server.onrender.com`).

### 5. Menghubungkan Frontend ke Backend
1. Buka aplikasi GitHub Pages Anda di browser.
2. Masuk ke **LOBBY -> SETTINGS**.
3. Isi kolom **Custom Multiplayer Server URL** dengan URL backend Anda (`https://nightmare-server.onrender.com`) lalu klik **Connect**.
4. Status di tombol **MULTIPLAYER** akan berubah menjadi **ONLINE**.

### 6. Menguji Multiplayer Menggunakan Dua Perangkat
1. **Perangkat 1 (PC / Laptop)**: Klik **CREATE ROOM**, buat Public atau Private Ward, lalu salin **Room ID** atau klik **Invite Friend**.
2. **Perangkat 2 (HP Android Landscape)**: Buka URL game yang sama (atau tempel link undangan), atur Settings jika memakai backend terpisah, lalu klik **JOIN ROOM** dan masukkan **Room ID**.
3. Di Perangkat 2 klik **Ready Up**; di Perangkat 1 (Host) klik **Start Match**.
4. Kedua pemain akan muncul bersamaan di Abandoned Hospital secara real-time bersama **The Watcher**.

---

## Firebase Console Note (Email/Password & Guest Auth)
- **Google Sign-In** sudah siap langsung melalui `signInWithPopup`.
- Untuk mengaktifkan **Email/Password** dan **Anonymous (Guest)** di Firebase project Anda, buka **Firebase Console -> Authentication -> Sign-in method** dan aktifkan provider **Email/Password** serta **Anonymous** (jika belum aktif, mode Guest lokal tetap dapat langsung dimainkan).
