# ApplyTrack 🚀

<div align="center">

  <img src="WebApp/public/app_icon.png" alt="ApplyTrack Logo" width="100" height="100" />

  <h3>Modern, Offline-First Job Application &amp; Career Tracker</h3>
  <p>Track your opportunities effortlessly across native Android and modern Web companion with real-time cloud synchronization.</p>

  [![CI](https://github.com/mudasirunar/ApplyTrack/actions/workflows/ci.yml/badge.svg)](https://github.com/mudasirunar/ApplyTrack/actions/workflows/ci.yml)
  [![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](LICENSE)
  [![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg?style=flat-square)](CONTRIBUTING.md)
  <br />
  [![Kotlin](https://img.shields.io/badge/Kotlin-2.0+-7F52FF.svg?style=flat-square&logo=kotlin&logoColor=white)](https://kotlinlang.org/)
  [![Jetpack Compose](https://img.shields.io/badge/Compose-Material%203-4285F4.svg?style=flat-square&logo=android&logoColor=white)](https://developer.android.com/jetpack/compose)
  [![Room](https://img.shields.io/badge/Room-SQLite%20Database-3DDC84.svg?style=flat-square&logo=android&logoColor=white)](https://developer.android.com/jetpack/androidx/releases/room)
  [![React](https://img.shields.io/badge/React-19-61DAFB.svg?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
  [![Vite](https://img.shields.io/badge/Vite-8-646CFF.svg?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)
  [![Firebase](https://img.shields.io/badge/Firebase-Auth%20%26%20Firestore-FFCA28.svg?style=flat-square&logo=firebase&logoColor=black)](https://firebase.google.com/)
  [![Supabase](https://img.shields.io/badge/Supabase-Storage-3ECF8E.svg?style=flat-square&logo=supabase&logoColor=white)](https://supabase.com/)

</div>

---

## 📖 Overview

**ApplyTrack** is an open-source, privacy-first career management platform engineered for job seekers who want a lightning-fast, zero-friction way to record and track applications. 

Unlike traditional spreadsheet trackers or ad-heavy platforms, ApplyTrack adopts a **local-first philosophy**:
* **Immediate Responsiveness:** Capture jobs with zero latency, even completely offline.
* **Import from URL (Hybrid Auto-Fill):** Paste any job link on Web or Android to automatically extract the role, company, platform, and clean job description using deterministic structured-data parsing first, with optional Google Gemini AI fallback when pages lack structured metadata.
* **Dual-Client Synchronization:** Seamlessly sync your pipeline between your **Android device** on the go and your **Web browser** on your desktop.
* **Dual-Cloud Architecture:** Structured job metadata is synchronized via **Cloud Firestore**, while physical binary attachments (resumes, cover letters, and offer PDFs) are preserved in **Supabase Storage**.
* **Zero Lock-in:** 100% data ownership with instant one-click ZIP/JSON export and full in-app data deletion.

---

## 📸 Visual Showcase

| Web Companion (Desktop & Tablet) | Android App (Jetpack Compose) |
| :---: | :---: |
| <img src="docs/screenshots/web-dashboard.png" alt="Web Dashboard" width="480" onerror="this.src='WebApp/public/og-preview.png'" /> | <img src="docs/screenshots/android-dashboard.png" alt="Android Dashboard" width="240" onerror="this.src='WebApp/public/app_icon.png'" /> |
| *Desktop Kanban &amp; Application Manager* | *Native Android Material 3 Interface* |

> *Tip: Additional high-resolution preview shots and demo captures are available in [`docs/screenshots/`](docs/screenshots/).*

---

## ✨ Features at a Glance

| Capability | Android App | Web Companion | Notes |
| :--- | :---: | :---: | :--- |
| **Offline-First Storage** | ✅ (Room SQLite) | ✅ (Browser Cache) | Instant UI responsiveness with background sync |
| **Import from URL** | ✅ | ✅ | Hybrid JSON-LD + Gemini AI auto-fill with 2-layer caching |
| **Status Pipeline** | ✅ | ✅ | Saved, Applied, Interview, Offer, Rejected + `Include past` history filter |
| **Timeline & History** | ✅ | ✅ | Track status changes and interview milestones |
| **Attachment Handling** | ✅ | ✅ | Resumes, Cover Letters, Portfolios &amp; Screenshots |
| **Document Preview** | ✅ (Native PDF/Image) | ✅ (In-browser viewer) | View attached PDFs directly inside the app |
| **Career Analytics** | ✅ | ✅ | Activity heatmap, funnel &amp; interview rates, platform &amp; resume performance |
| **Keyboard Shortcuts** | — | ✅ | Quick search (`/` or `⌘K`), tab navigation, `Esc` dismissal &amp; `?` cheat-sheet |
| **Google Authentication** | ✅ | ✅ | Secure, credential-free Google sign-in |
| **Guest / Anonymous Mode**| ✅ | ✅ | Try the app instantly without an account |
| **Full Data Export (ZIP)** | ✅ | ✅ | Export full JSON database + original binary documents |

---

## 🏗️ Architecture & Data Flow

ApplyTrack splits metadata, binary assets, and optional URL extraction to keep sync fast, lightweight, and secure:

```mermaid
graph TD
    subgraph Clients["ApplyTrack Clients"]
        Android["Android App<br/>(Compose + Room SQLite)"]
        Web["Web Companion<br/>(React 19 + Vite)"]
    end

    subgraph SyncEngine["Synchronization & API Layer"]
        WorkManager["WorkManager<br/>(Android Background Sync)"]
        WebSync["Web Sync Engine<br/>(Firestore Listeners)"]
        ExtractApi["Vercel Serverless API<br/>(/api/extract-job)"]
    end

    subgraph Cloud["Cloud Infrastructure"]
        Auth["Firebase Auth<br/>(Google & Anonymous)"]
        Firestore["Cloud Firestore<br/>(Partitioned /users/{userId}/job_applications)"]
        Supabase["Supabase Storage<br/>(Isolated /users/{userId}/{type}/*)"]
        Gemini["Google Gemini API<br/>(Optional Fallback Parser)"]
    end

    Android <--> WorkManager
    Web <--> WebSync
    Android <--> ExtractApi
    Web <--> ExtractApi

    WorkManager <--> Auth
    WorkManager <--> Firestore
    WorkManager <--> Supabase

    WebSync <--> Auth
    WebSync <--> Firestore
    WebSync <--> Supabase

    ExtractApi <--> Auth
    ExtractApi -.-> Gemini
```

### How Import from URL Works (Deterministic First, AI Fallback)

When a user pastes a job URL and clicks **Fetch**, `/api/extract-job` runs a strict multi-stage pipeline so AI is only invoked when genuinely needed:

1. **Auth, Rate Limit & SSRF Guard:** Verifies the caller's Firebase RS256 ID token (supports signed-in and anonymous Guest users), enforces a per-user sliding-window rate limit (**12 requests/min**), caps URLs at 2,048 characters, and blocks private/loopback/internal IPs.
2. **2-Layer Caching:** Checks the client cache first (Web `sessionStorage` + RAM or Android LRU RAM, 30 min / 50 entries) and then the server RAM TTL/LRU cache (30 min / 200 entries). Only complete extractions are cached — partial, blocked, or error results are never cached.
3. **Deterministic Extraction (0 AI Calls):** Fetches the public job page (including automatic normalization for LinkedIn `currentJobId` URLs and guest-endpoint retry if LinkedIn returns an authwall) and parses standard `schema.org/JobPosting` JSON-LD metadata and hostname-based platform rules. If role, company, and job description are complete, the result is returned immediately with **zero AI calls**.
4. **Pre-AI Guardrails:** Pure client-side JavaScript shells (pages returning empty HTML with no readable text) and non-job pages (checked via `hasJobPostingSignals()`) return gracefully without calling AI.
5. **AI Fallback (Clean Extraction):** If structured metadata is missing or incomplete on a real job page, navigation, footer, and application `<form>` blocks are stripped and the cleaned page text is sent to **Google Gemini** (`gemini-4-hydrogen` primary, with automatic fallback to `gemini-3.5-flash-lite`) using a strict JSON schema to extract `role`, `companyName`, `platform`, and a clean `jobDescription` without buttons or form fields. If `GEMINI_API_KEY` is unset or the AI call fails, ApplyTrack falls back cleanly to deterministic partial results.

---

## 📂 Repository Structure

```
ApplyTrack/
├── AndroidApp/
│   └── ApplyTrack/             # Native Android project (Kotlin, Compose, Room, Gradle)
├── WebApp/                     # Web companion application (React 19, Vite, Vanilla CSS)
│   ├── api/                    # Vercel Serverless Functions (/api/extract-job & _lib helpers)
│   └── src/                    # React UI, Sync Engine, and unit tests
├── docs/
│   └── screenshots/            # App screenshots, graphics, and architectural assets
├── .github/
│   ├── ISSUE_TEMPLATE/         # Bug report & feature request forms
│   ├── PULL_REQUEST_TEMPLATE.md# Pre-merge checklist for contributors
│   └── workflows/ci.yml        # Path-filtered automated Continuous Integration
├── CONTRIBUTING.md             # Developer onboarding and contributing guidelines
├── CODE_OF_CONDUCT.md         # Contributor Covenant Code of Conduct
├── SECURITY.md                 # Responsible vulnerability disclosure policy
└── LICENSE                     # MIT Open Source License
```

---

## 🚀 Quickstart & Setup Guide

### 1. Web App Setup

1. **Navigate to the web directory:**
   ```bash
   cd WebApp
   ```
2. **Install dependencies:**
   ```bash
   npm install
   ```
3. **Configure environment variables:**
   ```bash
   cp .env.example .env.local
   ```
   *Fill in your Firebase and Supabase credentials in `.env.local`. To enable AI fallback for Import from URL locally, also set `GEMINI_API_KEY` (server-side only; never exposed to the browser bundle).*
4. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:5173](http://localhost:5173) in your browser. Vite automatically serves `/api/extract-job` locally during development.

---

### 2. Android App Setup

1. **Open project in Android Studio:**
   Select **Open** and choose `ApplyTrack/AndroidApp/ApplyTrack`.
2. **Configure local properties:**
   ```bash
   cd AndroidApp/ApplyTrack
   cp local.properties.example local.properties
   ```
   *(Optional for debug builds: set `job.extractor.url` in `local.properties` to point at a staging or local dev server; release builds always use the production endpoint).*
3. **Set up Firebase configuration:**
   ```bash
   cp app/google-services.json.example app/google-services.json
   ```
   *(For full authentication testing, download your project's `google-services.json` from the Firebase Console).*
4. **Build and Run:**
   - Launch via Android Studio or run unit tests from the terminal:
   ```bash
   ./gradlew testDebugUnitTest
   ```

---

### 3. Cloud Backend Setup (Optional for Local Offline Testing)

The app works immediately in **offline/guest mode** with the provided example files. If you wish to connect your own cloud accounts for multi-device sync or deploy the URL extractor:
1. **Firebase Authentication:** In your Firebase Console under **Build ➔ Authentication ➔ Sign-in method**, enable both **Google** and **Anonymous** providers.
2. **Cloud Firestore Rules:** Apply the security rules from [`firestore.rules`](firestore.rules) in your Firebase Console under **Firestore Database ➔ Rules**.
3. **Supabase Storage Bucket & Policies:** Open your Supabase project's **SQL Editor** and run the SQL migration script in [`supabase/storage_rules.sql`](supabase/storage_rules.sql) to automatically provision the `ApplyTrack` storage bucket and user-scoped permissions.
4. **Vercel Serverless API (Optional AI Fallback):** Deploy `WebApp/` on Vercel and set `GEMINI_API_KEY` as a server-side environment secret (optionally override `GEMINI_MODEL` / `GEMINI_FALLBACK_MODEL`).

---

## 🧪 Automated Testing & CI

Continuous Integration is powered by **GitHub Actions** (`.github/workflows/ci.yml`). Pull Requests trigger path-specific validation:
* **Web changes (`WebApp/**`):** Runs `npm run lint`, `npm test` (Vitest, including URL extractor and API tests), and `npm run build`.
* **Android changes (`AndroidApp/**`):** Executes `./gradlew testDebugUnitTest` and `./gradlew lintDebug`.

Run tests locally before submitting your contribution:
```bash
# Test Web
cd WebApp && npm run lint && npm test && npm run build

# Test Android
cd AndroidApp/ApplyTrack && ./gradlew testDebugUnitTest && ./gradlew lintDebug
```

---

## 🔒 Privacy & Security

ApplyTrack is designed with privacy as a foundational principle:
* **100% Free & Open Source:** No ads, no commercial trackers, and no selling of user resumes or application history.
* **Per-User Isolation:** Firestore security rules enforce strict per-user account partitioning, and Supabase attachments are isolated under user-scoped UUID paths (`users/{userId}/*`).
* **Hardened URL Extraction:** `/api/extract-job` requires valid Firebase JWT authentication, enforces SSRF/private-IP blocking and per-user rate limits, sends only public job page text to Gemini when fallback parsing is needed, and never sends personal user records or resumes to AI.
* **Zero Lock-In:** Export all your data anytime (ZIP/JSON) or delete your stored data directly from the in-app Settings screen.
* Read the complete [Privacy Policy](WebApp/src/pages/Privacy.jsx) or visit the deployed app's `/privacy` page.

For security vulnerabilities, please refer to our [Security Policy](SECURITY.md).

---

## 🤝 Contributing

We welcome issues, feature suggestions, and pull requests! Please read our [Contributing Guide](CONTRIBUTING.md) to get started.

All participants are expected to adhere to our [Code of Conduct](CODE_OF_CONDUCT.md).

---

## 📄 License

This project is licensed under the [MIT License](LICENSE) - feel free to use, modify, and distribute according to the terms of the license.

---

<div align="center">
  Crafted with ❤️ by <a href="https://github.com/mudasirunar">Mudasir Ali</a>
</div>
