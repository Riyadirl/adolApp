# AdoSupport

**A comprehensive digital support system for adolescents — bridging the knowledge gap in health and parental engagement.**

AdoSupport gives adolescents and their parents reliable, stigma-free support during the physical and emotional changes of adolescence: a private health-information assistant, a moderated-style community, a healthcare store, and a parental dashboard that only works with the adolescent's explicit consent. Built as a Final Year Design Project (FYDP) at United International University, Bangladesh, where these topics are still widely treated as taboo.

## Table of contents

- [About](#about)
- [Features](#features)
- [Screenshots](#screenshots)
- [Live demo & Android APK](#live-demo--android-apk)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Getting started](#getting-started)
- [Deployment](#deployment)
- [API overview](#api-overview)
- [Project structure](#project-structure)
- [Safety & privacy](#safety--privacy)
- [Roadmap & limitations](#roadmap--limitations)
- [Team](#team)
- [License](#license)

## About

Adolescents often have little accurate information about puberty, mental health, and relationships, and parents often lack the resources to help — a cycle that repeats across generations. AdoSupport addresses both sides in one platform:

- **For adolescents:** private, judgment-free answers to general health questions, peer community, and discreet access to healthcare products.
- **For parents:** insight into their child's interests and activity — **only** for the scopes the adolescent approves, revocable at any time. Chat and private post contents are never shared.

One codebase serves three surfaces: the **website**, the **Android app** (APK/AAB via EAS), and the **API** — the backend serves the web build itself, so the whole system deploys as a single service.

## Features

**Health assistant**
- Streaming chat answering general adolescent-health questions (puberty, periods, skin, nutrition, sleep, stress, hygiene, online safety, relationships and consent)
- General information only — never a diagnosis; always encourages a trusted adult or healthcare professional
- Crisis/self-harm messages receive a supportive safe-completion with emergency guidance
- Saved conversation history for logged-in users

**Community**
- Posts by category (general, questions, experiences, resources) with tags and image uploads
- Reactions (like / love / support / celebrate), saved posts, favorites
- Comments, nested replies, and comment likes; My Posts and Saved Posts views

**Healthcare store**
- Product catalogue, product details with customer reviews
- Cart and checkout that creates a real order (totals computed server-side)
- Order history and order details

**Consent-based parental dashboard**
- Adolescent grants or revokes access per parent, per scope (interests, activity, community, orders)
- Parent sees only an approved summary — never chat or private post contents
- No consent, no access (the API returns `403`)

**Accounts**
- Register as adolescent or parent; JWT access + refresh tokens
- Profile, change password, notifications/alerts

## Screenshots

> Screenshots are not added yet. Add PNG/JPG captures to [`docs/screenshots/`](docs/screenshots/) (for example `home.png`, `chatbot.png`, `community.png`, `store.png`) and reference them here, e.g. `![Home](docs/screenshots/home.png)`.

## Live demo & Android APK

> **Links to be added after deployment.** The app is deploy-ready (see [Deployment](#deployment)); once the steps below are done, replace this note with:
>
> - **Live demo:** _link to be added_ (the Render service URL)
> - **Android APK:** _link to be added_ (the EAS preview-build install link, or a GitHub Release asset)

Build commands (details in [Deployment](#deployment)):

```bash
# Website + API, one service (Render Blueprint in render.yaml)
# Render dashboard → New → Blueprint → connect this repo

# Installable Android APK (internal distribution)
npm install -g eas-cli
eas login
eas build --platform android --profile preview

# Play Store bundle (AAB)
eas build --platform android --profile production
```

## Tech stack

| Layer | Technology |
|---|---|
| App (web + Android + iOS) | React Native + Expo SDK 53, React Navigation, AsyncStorage, Axios |
| Backend | Node.js 24 (≥ 22.5), **zero npm dependencies** — built-in `http`, `node:sqlite`, `crypto` |
| Database | SQLite file, created automatically; products seeded from `assets/data/product.json` |
| Auth | JWT (HS256) access + refresh tokens; passwords hashed with scrypt |
| Chat streaming | Server-Sent Events (`data: {"type":"chunk","content":"..."}`) |
| Hosting | Render (one free web service via `render.yaml`) |
| Mobile builds | EAS Build (`eas.json`): preview = APK, production = app bundle |

The backend needs no `npm install`, so it runs anywhere modern Node runs — a laptop, a small VPS, or a free-tier host.

## Architecture

```mermaid
flowchart LR
    subgraph Clients
        WEB["Website<br/>(Expo web export)"]
        APK["Android app<br/>(EAS APK / AAB)"]
    end
    subgraph Service["One Node service (backend/server.js)"]
        STATIC["Static web build<br/>dist/ + SPA fallback"]
        API["REST API<br/>/api/…"]
        BOT["Health assistant<br/>backend/chatbot.js"]
        DB[("SQLite<br/>backend/data/adol.db")]
        UP["Uploads<br/>/uploads/"]
    end
    WEB -->|"same origin"| STATIC
    WEB -->|"/api/…"| API
    APK -->|"EXPO_PUBLIC_API_URL"| API
    API --> BOT
    API --> DB
    API --> UP
```

The web build calls its **own origin** for the API, so production web needs no API URL configured. Native builds get the API URL from `EXPO_PUBLIC_API_URL` (see `eas.json`). All URL resolution lives in one place: `scr/config.js`.

## Getting started

**Prerequisites:** Node.js 24 (≥ 22.5) and npm. No database server, no other services.

### 1. Backend

```bash
node backend/server.js
# → http://localhost:8000  (API + website if dist/ exists, API-only otherwise)
```

Check it: open `http://localhost:8000/api/health/`.

Run the end-to-end smoke test (35 checks) against a throwaway database:

```bash
PORT=18000 DB_PATH=/tmp/adol-test.db JWT_SECRET=test-secret node backend/server.js &
BASE=http://localhost:18000 node backend/smoke-test.js
```

### 2. Frontend (Expo)

```bash
npm install
cp .env.example .env   # set EXPO_PUBLIC_API_URL (table below)
npx expo start         # press a = Android, i = iOS, w = web
```

| Where the app runs | `EXPO_PUBLIC_API_URL` |
|---|---|
| Web / iOS simulator (same machine) | `http://localhost:8000` |
| Android emulator | `http://10.0.2.2:8000` |
| Physical phone (same Wi-Fi) | `http://<your-computer-LAN-IP>:8000` |
| Production web | _leave unset — same origin_ |
| Production APK/AAB | `https://<your-live-api-host>` (in `eas.json`) |

### 3. Production web build (optional locally)

```bash
npx expo export --platform web   # outputs dist/
node backend/server.js           # now serves the site at / and the API at /api/
```

### Environment variables

Backend (`backend/.env.example`):

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `8000` | Listen port (hosts like Render set this) |
| `HOST` | `0.0.0.0` | Listen address |
| `JWT_SECRET` | dev fallback | **Set a long random secret in production** (Render generates one) |
| `DB_PATH` | `backend/data/adol.db` | SQLite database file |
| `UPLOAD_DIR` | `backend/uploads` | Uploaded post images |
| `STATIC_DIR` | `../dist` | Expo web export to serve |
| `CORS_ORIGIN` | `*` | Allowed CORS origin |

Frontend (`.env.example`): `EXPO_PUBLIC_API_URL` only — see the table above.

## Deployment

### Website + API on Render (free, one service)

1. Push this repo to GitHub.
2. In the [Render dashboard](https://dashboard.render.com): **New → Blueprint**, connect the repo. Render reads [`render.yaml`](render.yaml) and creates one free web service that builds the website (`npm ci && npx expo export --platform web`) and starts the backend (`node backend/server.js`), with a generated `JWT_SECRET` and health check on `/api/health/`.
3. When the deploy finishes, the service URL (e.g. `https://adosupport.onrender.com`) **is** the live demo — website at `/`, API at `/api/`. Add it to [Live demo & Android APK](#live-demo--android-apk) above.

> **Free-tier caveats:** the disk is ephemeral, so the SQLite database and uploaded images **reset on every redeploy/restart**, and the service spins down when idle (first request can take ~30–60 s). That is fine for a demo. For real users, add a persistent disk and point `DB_PATH`/`UPLOAD_DIR` at it, or move to an external database.

### Android APK with EAS

1. **First set the live API URL:** in [`eas.json`](eas.json), replace `https://REPLACE-WITH-LIVE-API-URL` in the `preview` (and `production`) profile `env` with the deployed service URL from the step above. An APK built with the placeholder cannot reach the backend — a phone has no "same origin" to fall back to, and `localhost` on a phone is the phone itself.
2. Create a free [Expo account](https://expo.dev), then:

   ```bash
   npm install -g eas-cli
   eas login
   eas build --platform android --profile preview
   ```

   The first build links the project to your Expo account (`eas init` behaviour; it may add `extra.eas.projectId` to `app.json` — commit that change). The app slug is intentionally still `fydp_app`; rename it only **before** the first EAS build, never after, or the EAS project link breaks.
3. EAS returns an install link/QR for the APK — share that, or download the `.apk` and attach it to a GitHub Release. Add the link to [Live demo & Android APK](#live-demo--android-apk).
4. For the Play Store, use the `production` profile instead — it builds an Android App Bundle (`.aab`): `eas build --platform android --profile production`.

App identity (in `app.json`): name **AdoSupport**, Android package / iOS bundle ID `com.riyadirl.adosupport`, version `1.0.0`, `versionCode` 1.

## API overview

All routes use trailing slashes and return a `{ success, message, data }` envelope. Authenticated routes expect `Authorization: Bearer <access_token>`. Unknown `/api/…` routes return a JSON `404`; the website's SPA fallback never swallows API paths.

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| GET | `/api/health/` | – | Health check |
| POST | `/api/register/` | – | Register `{username, email, password, role, gender, dob}` |
| POST | `/api/login/` | – | Login `{email, password}` → user + `access`/`refresh` |
| POST | `/api/token/refresh/` | – | Refresh access token `{refresh}` |
| PATCH | `/api/change-password/` | ✓ | `{current_password, new_password}` |
| GET / PATCH | `/api/me/`, `/api/profile/` | ✓ | Current user / update profile |
| GET | `/api/dashboard/` | ✓ | Username, features, guides, personal stats |
| GET / POST | `/api/community/posts/` | ✓ | List (`?category=`) / create (JSON or multipart with `images`) |
| GET / PATCH / DELETE | `/api/community/posts/{id}/` | ✓ | Detail with comments / edit / delete (owner only) |
| POST | `/api/community/posts/{id}/reactions/` | ✓ | `{reaction_type: like\|love\|support\|celebrate\|null}` |
| POST | `/api/community/posts/{id}/save/` | ✓ | Toggle saved post |
| POST | `/api/community/posts/{id}/comments/` | ✓ | Comment or reply `{content, parent_id}` |
| POST / DELETE | `/api/community/comments/{id}/like/`, `/api/community/comments/{id}/` | ✓ | Like toggle / delete own comment |
| GET | `/api/products/`, `/api/products/{id}/` | – | Catalogue (seeded) / detail with reviews |
| GET / POST | `/api/products/{id}/reviews/` | – / ✓ | Product reviews |
| GET | `/api/reviews/` | ✓ | All recent reviews |
| GET / POST | `/api/orders/` | ✓ | My orders / checkout `{items: [{product_id, quantity}]}` (server totals + 5% tax) |
| GET | `/api/orders/{id}/` | ✓ | Order detail |
| GET | `/api/notifications/` (alias `/api/alerts/`) | ✓ | Alerts list + unread count |
| PATCH | `/api/notifications/{id}/read/`, `/api/notifications/read-all/` | ✓ | Mark read |
| POST | `/api/chatbot/` | optional | Streaming assistant `{query}` (SSE chunks) |
| GET | `/api/chatbot/history/` | ✓ | Saved conversation |
| GET / POST | `/api/parental/consent/` | ✓ | Adolescent views / grants / revokes consent `{parent_email, scopes, granted}` |
| GET | `/api/parental/dashboard/?adolescent_email=` | ✓ | Parent summary — consented scopes only, `403` without consent |

Uploaded post images are served from `/uploads/<file>`.

## Project structure

```
├── App.js, index.js        Expo entry point
├── app.json                App identity (name, package/bundle ID, versions)
├── eas.json                EAS build profiles (development / preview APK / production AAB)
├── render.yaml             Render Blueprint — one-service deployment
├── screens/                26 app screens (Home, Chatbot, Community, Store, Profile, …)
├── navigation/             Root stack + bottom tabs
├── components/             Shared UI (tab bar, dashboard, store header)
├── context/AuthContext.js  Login state (AsyncStorage tokens)
├── scr/config.js           API base URL resolution (env → web origin → localhost)
├── services/api.js         Axios client with auth header
├── assets/                 Icons, images, store catalogue (assets/data/product.json)
├── docs/screenshots/       README screenshots (to be added)
└── backend/
    ├── server.js           Zero-dependency API + static web server
    ├── chatbot.js          Safe rule-based health assistant
    ├── smoke-test.js       35-check end-to-end API test
    ├── data/               SQLite database (created at runtime, gitignored)
    └── uploads/            Uploaded images (gitignored)
```

## Safety & privacy

- The assistant shares **general information only** — no diagnosis or treatment — and directs users to trusted adults and healthcare professionals. Crisis messages get a supportive safe-completion with emergency guidance (999 in Bangladesh).
- Parental access is **consent-based, scoped, and revocable**; parents never see chat or private post contents.
- Peer-to-peer private messaging is deliberately **not** included: it needs moderation and safeguarding design before it would be safe for adolescent users.
- Passwords are hashed with scrypt; auth and chat endpoints are rate-limited; post/comment mutation is owner-only.
- In production: set `JWT_SECRET`, serve over HTTPS (Render does this), and restrict `CORS_ORIGIN` to your own web origin.

## Roadmap & limitations

Known limitations of the current version:

- **Data persistence on free hosting:** SQLite + uploads reset on redeploy (see Deployment caveats). Persistent disk or external DB needed for real users.
- **No email verification or password reset** yet; accounts are email + password only.
- **No community moderation/reporting flow**, account deletion, or privacy policy/terms pages yet — all required before real adolescent users.
- **Store checkout creates a pending order only** — no payment gateway (bKash/card) integrated; currency presentation should be finalised before real payments.
- **Chatbot is rule-based** (~18 topic areas), not an LLM; answers are safe and predictable but limited in breadth.
- **No push notifications**; alerts are in-app only.
- Not yet tested on a physical Android/iOS device; web build and API are covered by automated tests.

Planned next: persistent storage, moderation + reporting, password reset, payment gateway, Bangla localisation, and an LLM-backed assistant behind the same safety rules.

## Team

Final Year Design Project, Department of Computer Science and Engineering, United International University.

- Sowrin Paul
- Jannatul Ferdous
- Adnan Sarkar
- Paromita Chowdhury
- Mahabub Hasan Riyad
- Md. Nazmul Huda

Supervised by Professor Hasan Sarwar, with co-supervision by Mr. Mir Moynuddin Ahmed Shibly.

## License

Not yet licensed — all rights reserved by the project team. Please contact the team before reusing this code.
