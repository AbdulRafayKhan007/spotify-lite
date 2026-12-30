# Spotify Lite Clone

A full-stack music streaming app built from the attached project proposal: an **Expo (React Native + TypeScript)** mobile client and a **Node.js + Express + PostgreSQL** REST API.

The catalogue has 36 tracks: 12 original generated tracks and 24 real songs (official 30-second iTunes previews) across 8 genres. Cover art and audio for the original tracks are generated locally, so the app works offline from any third-party music service after setup.

| Login | Home | Player |
| --- | --- | --- |
| ![Login](screenshots/01-login.png) | ![Home](screenshots/09-home-final.png) | ![Player](screenshots/03-player.png) |

| Search | Favorites | History |
| --- | --- | --- |
| ![Search](screenshots/12-search.png) | ![Favorites](screenshots/06-favorites.png) | ![History](screenshots/07-history.png) |

## Features

- **Accounts**: register, log in, log out, and restore a session. Passwords are hashed with bcrypt; the API issues JWT access tokens. The mobile app keeps the token in Expo SecureStore on iOS/Android and in `localStorage` on web.
- **Browse and search**: Home shows recently played tracks, recommendations, and featured tracks. Search filters by title, artist, or genre with a debounced query and genre chips.
- **Private playlists**: create, rename, edit the description, delete, add tracks, remove tracks, and play a playlist. Every playlist is visible only to its owner.
- **Favorites**: toggle a heart on any track; the Favorites screen lists saved songs and can play them all.
- **Listening history**: every play is recorded; history shows one row per track with the last play time and play count.
- **Recommendations**: picks tracks from the genres you play most (or save most when history is empty), with reasons such as "Because you listen to Synthwave".
- **Player**: mini player above the tab bar, full-screen player with play/pause, seek slider, previous/next, queue position, auto-advance, lock-screen metadata, and background audio configuration.
- **Audio streaming**: the API streams MP3 files with HTTP Range support (200, 206, 416, and HEAD), so seeking works without downloading the whole file.

Out of scope, as in the proposal: payments/subscriptions, production hosting, social features, offline downloads, and machine-learning recommendations.

## Tech stack

| Part | Stack |
| --- | --- |
| Backend | Node.js 24, Express 5, TypeScript 6, PostgreSQL via `pg` with SQL queries, Zod 4 validation, `jsonwebtoken`, `bcryptjs` |
| Backend tests | Jest 30 + Supertest + `@swc/jest`, run against a temporary embedded PostgreSQL |
| Mobile | Expo SDK 58, React Native 0.88, React 19, Expo Router, TypeScript 6, `expo-audio`, `expo-secure-store`, `expo-linear-gradient`, `@react-native-community/slider` |
| Local database | `embedded-postgres` (no system PostgreSQL or Docker needed) |

## Project structure

```
.
├── package.json              Root scripts (install, db, server, mobile, test, preview)
├── shared/types.ts           Type-only API shapes shared by server and mobile
├── server/
│   ├── src/
│   │   ├── config.ts         Environment settings
│   │   ├── app.ts            Express app (CORS, JSON, routes, error handler)
│   │   ├── index.ts          HTTP server and graceful shutdown
│   │   ├── routes/           auth, tracks, playlists, favorites, history, recommendations
│   │   ├── middleware/       JWT middleware (requireAuth, optionalAuth)
│   │   ├── db/               Pool, migrations, seed
│   │   ├── data/catalog.json Original track metadata
│   │   ├── data/real-songs.json Real song previews (iTunes)
│   │   └── utils/            HTTP errors, Zod parsing, row mappers
│   ├── sql/schema.sql        Tables and indexes
│   ├── media/                Covers (PNG/JPEG) and audio (MP3)
│   ├── scripts/              DB setup, dev DB, test runner, media generator
│   └── tests/                Jest + Supertest suites
├── mobile/
│   ├── src/app/              Expo Router screens
│   │   ├── (auth)/           login, register
│   │   ├── (tabs)/           home, search, library
│   │   ├── playlist/[id].tsx Playlist detail
│   │   ├── favorites.tsx, history.tsx, player.tsx
│   │   └── _layout.tsx       Providers and protected routes
│   ├── src/components/       Cover, TrackRow, MiniPlayer, dialogs, buttons, inputs
│   ├── src/context/          AuthContext, PlayerContext
│   ├── src/api/client.ts     Typed API client and base URL resolution
│   └── src/lib/, theme.ts    Storage, formatting, theme tokens
├── render.yaml               Render Blueprint for hosting the API online
├── scripts/preview.mjs       Static web preview on port 3000 with /api proxy
└── screenshots/              Screenshots of the running web build
```

## Getting started

### Prerequisites

- Node.js 20 or newer (built with Node 24) and npm
- Ports 4000 (API), 55432 (local PostgreSQL), 8081 (Expo dev server), and 3000 (web preview) free
- Optional: Python 3 with `numpy` and `ffmpeg` on `PATH` only if you want to regenerate the audio and cover files

### 1. Install dependencies

```bash
npm run install:all
```

This runs `npm install` in `server/` and `mobile/`.

### 2. Start the local database

```bash
npm run db:start
```

This starts an embedded PostgreSQL server on `127.0.0.1:55432` and stores data in `server/.data/postgres` (ignored by git). Keep this terminal open. The first run downloads and initialises the PostgreSQL binaries.

### 3. Create tables and seed the catalogue

In a second terminal:

```bash
npm run db:setup
```

This applies `server/sql/schema.sql` and upserts the 12 tracks from the catalogue. It is safe to run again. The seed does not create user accounts; register in the app.

During local setup, `server/.env` is already present with development values. For a fresh checkout, copy `server/.env.example` to `server/.env` and set a private `JWT_SECRET`.

### 4. Start the API

```bash
npm run server:dev
```

The API listens on `http://localhost:4000`. Check it with:

```bash
curl http://localhost:4000/api/health
# {"status":"ok","database":"up"}
```

### 5. Start the mobile app

```bash
npm run mobile:start
```

The Expo dev server opens. Press `w` for web, `a` for Android, or `i` for iOS. Create an account on the login screen and start listening.

### Web build and preview

```bash
npm --prefix server run build   # compile the API for the preview server
npm run build:web               # export the Expo web build to mobile/dist
npm run preview                 # serve on http://localhost:3000, proxy /api to :4000
```

`scripts/preview.mjs` serves `mobile/dist` with SPA fallback and proxies `/api/*` to `http://localhost:4000`. If the API is not healthy on port 4000, it starts `node dist/server/src/index.js` from `server/`.

### Running on a phone or emulator

- Android emulator: the app uses `http://10.0.2.2:4000/api` automatically.
- iOS simulator: the app uses `http://localhost:4000/api` automatically.
- Physical device: start Expo with `EXPO_PUBLIC_API_URL=http://<your-computer-lan-ip>:4000/api` in the environment (or `mobile/.env`). The API listens on `0.0.0.0`, so the phone can reach it on the same Wi-Fi network.

Background playback and lock-screen controls are configured in `mobile/app.json` through the `expo-audio` plugin. They need a development or production build on a device; the web build and plain browser tabs play audio only while the tab stays active.

### Build an Android APK

`mobile/eas.json` has a `preview` profile that builds an APK. Before you build, set `EXPO_PUBLIC_API_URL` in that file to an API address your phone can reach. `https://your-api.onrender.com/api` is only a placeholder that you replace with your deployed API URL (see "Host the API online"). For a quick local test, a phone on the same Wi-Fi can use your computer's LAN IP (for example `http://192.168.1.20:4000/api`). A phone on mobile data needs the public HTTPS address.

```bash
cd mobile
npx eas-cli login          # free Expo account
npx eas-cli build -p android --profile preview
```

The build runs in Expo's cloud, so you do not need Android Studio. When it ends, the terminal shows a link and a QR code for the APK. Open the link on the phone to download and install it. You may need to allow installs from this source.

To try a local build instead, install Android Studio and the Android SDK, then run `npx eas-cli build -p android --profile preview --local`.

### Host the API online (Koyeb + Neon)

The APK on a phone on mobile data needs the API at a public HTTPS address. The setup below uses **Koyeb** for the API and **Neon** for PostgreSQL.

> Note: Koyeb now asks new accounts for a paid plan (Pro, about $29/month) in some regions. If Koyeb asks you for a card, use Render instead (see below).

1. Create a Neon project at [neon.com](https://neon.com) and copy its connection string. It looks like `postgresql://user:password@host/dbname?sslmode=require`. The API turns on TLS for this URL automatically.
2. Install the Koyeb CLI: `curl -fsSL https://raw.githubusercontent.com/koyeb/koyeb-cli/master/install.sh | sh`
3. Log in with a Koyeb API token (`KOYEB_TOKEN`): `koyeb login`.
4. Deploy from the repo root with the included `Dockerfile`:

   ```bash
   koyeb deploy . spotify-lite-api/api \
     --archive-builder docker \
     --archive-docker-dockerfile Dockerfile \
     --env NODE_ENV=production \
     --env PORT=8000 \
     --env DATABASE_URL='<your Neon connection string>' \
     --env JWT_SECRET='<a long random secret, 16+ characters>' \
     --env CORS_ORIGINS='*'
   ```

   Do not deploy `server/.env`; use the `--env` flags or the Koyeb dashboard.
5. When the deploy is healthy, open `https://<your-service>.koyeb.app/api/health`. It should return `{"status":"ok","database":"up"}`. On every start the API applies the schema and seeds the catalogue, so no extra step is needed.
6. Put `https://<your-service>.koyeb.app/api` into `EXPO_PUBLIC_API_URL` in `mobile/eas.json`, then build the APK.

Koyeb free instances sleep after about an hour without traffic. The first request after that takes a few seconds. The catalogue audio is part of `server/media`, so it is inside the Docker image.

### Alternative host: Render

Render also runs the API from the repo root `Dockerfile` or from the included `render.yaml` blueprint (GitHub repository needed). Free Render web services sleep after about 15 minutes without traffic, and the first request takes up to a minute.

### Using your own PostgreSQL

Skip `npm run db:start`, point `DATABASE_URL` in `server/.env` at your database, then run `npm run db:setup`. The SQL uses only standard PostgreSQL features.

## Environment variables (`server/.env`)

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `4000` | API port |
| `DATABASE_URL` | `postgres://postgres:postgres@127.0.0.1:55432/spotify_lite` | PostgreSQL connection string |
| `JWT_SECRET` | dev fallback | Signing secret; must be at least 16 characters and is required in production |
| `JWT_EXPIRES_IN` | `7d` | Token lifetime |
| `CORS_ORIGINS` | `*` | Comma-separated allowed origins |
| `BCRYPT_ROUNDS` | `10` | Password hash cost |
| `MEDIA_DIR` | `server/media` | Folder with `audio/` and `covers/` |

Mobile:

| Variable | Purpose |
| --- | --- |
| `EXPO_PUBLIC_API_URL` | Full API base URL, for example `http://192.168.1.20:4000/api`. Recommended for physical devices. |

Without `EXPO_PUBLIC_API_URL`, the client uses `/api` on web when served through the preview proxy, and `http://<host>:4000/api` for Expo Go on a device or emulator.

## API reference

Base URL: `/api`. JSON request and response bodies. Protected routes need `Authorization: Bearer <token>`.

Errors use `{ "error": "message", "details": [{ "path": "field", "message": "..." }] }`. Validation errors return `400`, missing or invalid credentials return `401`, missing or foreign resources return `404` (playlists owned by another user also return `404`), and duplicates return `409`.

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/health` | No | `{ status, database }` |
| POST | `/auth/register` | No | `{ name, email, password }` → `201 { token, user }` |
| POST | `/auth/login` | No | `{ email, password }` → `{ token, user }` |
| GET | `/auth/me` | Yes | Current `{ user }` |
| POST | `/auth/logout` | Yes | Acknowledges logout; the client deletes the token |
| GET | `/tracks` | Optional | Query: `search`, `genre`, `limit` (1–100, default 50), `offset`. Returns `{ tracks, total }`; `isFavorite` is filled for a signed-in user |
| GET | `/tracks/genres` | No | `{ genres: [{ name, trackCount }] }` |
| GET | `/tracks/:id` | Optional | Single `{ track }` |
| GET/HEAD | `/tracks/:id/stream` | No | MP3 stream with `Range` support |
| GET | `/tracks/:id/cover.png` | No | Generated PNG cover |
| GET | `/playlists` | Yes | Own playlists with `trackCount`, `coverUrl`, `coverColor` |
| POST | `/playlists` | Yes | `{ name, description? }` → `201 { playlist }` |
| GET | `/playlists/:id` | Yes | Playlist with ordered `tracks` |
| PATCH | `/playlists/:id` | Yes | `{ name?, description? }` (use `null` to clear the description) |
| DELETE | `/playlists/:id` | Yes | `204` |
| POST | `/playlists/:id/tracks` | Yes | `{ trackId }` → `201 { playlist }`; duplicate gives `409` |
| DELETE | `/playlists/:id/tracks/:trackId` | Yes | `204` |
| GET | `/favorites` | Yes | `{ tracks }`, newest first |
| POST | `/favorites` | Yes | `{ trackId }` → `201` when added, `200` when already saved |
| DELETE | `/favorites/:trackId` | Yes | `204` |
| GET | `/history` | Yes | Query `limit` (1–50, default 20). One entry per track: `{ track, playedAt, playCount }` |
| POST | `/history` | Yes | `{ trackId }` → `201 { playedAt }` |
| GET | `/recommendations` | Yes | Query `limit` (1–50, default 10). Returns `{ recommendations: [{ track, reason }] }` |

### Database schema

`users`, `tracks`, `playlists`, `playlist_tracks` (with a unique `(playlist_id, track_id)` pair and ordering), `favorites` (unique per user and track), and `history` (append-only plays, including a user index).

### How recommendations work

1. Collect the user's genres ordered by play count from history; if history is empty, use genres ordered by saved favorites.
2. Rank tracks by preferred genre and put tracks the user has not played or saved first.
3. Fill the remaining slots with other new tracks, then known tracks ("Play it again") so the list is still useful with a small catalogue.
4. Attach a reason: "Because you listen to …", "Because you saved … tracks", "From your favorites", "Play it again", or "New for you".

## Tests and checks

```bash
npm run test:server          # 31 Jest + Supertest tests against a temporary embedded PostgreSQL
npm --prefix server run typecheck
npm --prefix server run build
npm --prefix mobile run typecheck
cd mobile && npx @expo/agent-cli lint
npm run build:web
```

The server tests cover registration, login, validation, password hashing (hashes are never returned), protected routes, playlist CRUD, track order, duplicate handling, cross-user isolation, catalogue search/filter/pagination, genres, audio range requests (206, 416, HEAD), cover images, favorites, deduplicated history with play counts, and recommendation reasons. The test runner starts its own database on port `55433` and removes it afterwards; your development data is not touched.

## Media generation

`server/media/audio/*.mp3` and `server/media/covers/*.png` are generated locally by `server/scripts/generate_media.py` from parameters in `server/src/data/catalog.json`. To regenerate them (for example after changing colours or durations):

```bash
python3 -m pip install numpy
cd server && npm run media:generate
```

The script needs `ffmpeg` on `PATH` and updates the `duration` values in the catalogue to match the generated audio.

### Real songs

`server/src/data/real-songs.json` lists 24 real songs. Their audio files in `server/media/audio/` are 30-second MP3 previews (converted to 128 kbps) and their covers are 400x400 JPEG files in `server/media/covers/`. They come from the public iTunes Search API. To fetch them again (or change the list in `server/scripts/fetch-real-songs.mts`):

```bash
cd server
npx tsx scripts/fetch-real-songs.mts
npm run db:setup
```

The script needs network access and `ffmpeg` on `PATH`. These previews belong to their artists and rights holders. They are fine for a personal demo and learning project. For a public or commercial release, get the needed music licences or use your own licensed catalogue.

## Notes and limitations

- Tokens are stateless JWTs; logout deletes the client copy. To revoke tokens before they expire, rotate `JWT_SECRET` or add a server-side token deny list.
- Covers and audio are static files served by the API; the cover endpoint is public so artwork loads without a token.
- The web build is capped at 560 px wide so the phone layout stays readable in a browser; on native the app fills the screen.
- Verified in a desktop browser against the web build and through the server test suite. Native iOS/Android playback, lock-screen controls, and background audio were configured but not run on a device or emulator in this environment.
