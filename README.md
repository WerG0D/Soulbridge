# SoulBridge

SoulBridge is a fullstack playlist conversion app for moving playlists between Spotify and YouTube.
It focuses on the hard parts behind a seemingly simple product: OAuth, encrypted provider tokens,
background jobs, API quotas, fuzzy matching, reviewable results, and a clean user flow.

![SoulBridge preview](./apps/web/public/soulbridge-preview.png)

## What It Does

- Reads public Spotify playlists without requiring Spotify login.
- Reads public YouTube playlists through the official YouTube Data API.
- Converts Spotify playlists to YouTube playlists.
- Converts YouTube playlists to Spotify playlists.
- Lets users select which tracks should be converted.
- Runs conversion work in the background with BullMQ.
- Scores candidate matches and keeps low-confidence matches reviewable.
- Stores conversion history, match candidates, and final selections.
- Supports a mock mode for demos without real provider credentials.

## Architecture

```txt
soulbridge/
  apps/
    api/       NestJS API, Prisma schema, OAuth, workers, provider clients
    web/       Next.js frontend for the conversion flow
  packages/
    shared/    shared types, constants, and schemas
```

The API owns provider integrations and secrets. The frontend talks only to SoulBridge API endpoints;
provider credentials and API keys are never exposed with `NEXT_PUBLIC_*`.

## Tech Stack

- **Monorepo:** pnpm workspaces
- **API:** Node.js, NestJS, TypeScript
- **Frontend:** Next.js App Router, TypeScript, Tailwind CSS
- **Database:** PostgreSQL, Prisma
- **Jobs:** Redis, BullMQ
- **Auth:** OAuth 2.0 Authorization Code Flow
- **Security:** AES-256-GCM token encryption, HTTP-only session cookie, Helmet, rate limiting
- **Docs:** Swagger/OpenAPI in non-production environments
- **Tests:** Jest for matching, token encryption, and conversion service behavior

## Conversion Flow

1. The user pastes a Spotify or YouTube playlist URL.
2. SoulBridge detects the source platform.
3. The API loads playlist metadata and tracks using official APIs.
4. The user selects tracks and confirms the destination playlist name.
5. The API creates a `ConversionJob` with `PENDING` status.
6. A BullMQ worker processes the job asynchronously.
7. For each source item, SoulBridge searches the destination platform and scores candidates.
8. Low-confidence or missing matches are marked for review.
9. The user can review matches or create the playlist with the best-scored candidates.
10. The final playlist is created only after explicit confirmation.

## Matching Strategy

The matching service compares normalized track metadata instead of blindly accepting the first search
result. It considers:

- title similarity
- artist similarity
- duration similarity
- noisy terms such as `live`, `cover`, `remix`, `lyrics`, `karaoke`, and `reaction`
- useful YouTube hints such as `official audio` and `topic`

Confidence thresholds:

```txt
HIGH    score >= 0.82
MEDIUM  score >= 0.65
LOW     score >= 0.45
NONE    score <  0.45
```

High and medium matches can be used automatically. Low and none are flagged for review.

## Security Notes

- OAuth access and refresh tokens are encrypted before persistence.
- Tokens are not returned by public API responses.
- Secrets are loaded from environment variables only.
- `.env`, `.env.production`, and local conversion artifacts are ignored by Git.
- Public YouTube playlist reads use a backend-only API key.
- Spotify and YouTube integrations use official APIs only; there is no scraping.

## Requirements

- Node.js 22+
- pnpm 9+
- Docker and Docker Compose

## Local Setup

Install dependencies:

```bash
pnpm install
```

Create a local env file:

```bash
cp .env.example .env
```

Start PostgreSQL and Redis:

```bash
docker compose up -d
```

Generate Prisma Client and run migrations:

```bash
pnpm db:generate
pnpm db:migrate
```

Start the apps:

```bash
pnpm dev
```

Local URLs:

```txt
Web: http://localhost:3000
API: http://localhost:3333
Swagger: http://localhost:3333/docs
```

## Environment Variables

See `.env.example` for the full template.

Important variables:

```txt
DATABASE_URL
REDIS_URL
APP_URL
API_URL
NEXT_PUBLIC_API_URL
JWT_SECRET
COOKIE_SECRET
TOKEN_ENCRYPTION_KEY
SPOTIFY_CLIENT_ID
SPOTIFY_CLIENT_SECRET
SPOTIFY_REDIRECT_URI
GOOGLE_CLIENT_ID
GOOGLE_CLIENT_SECRET
GOOGLE_REDIRECT_URI
YOUTUBE_API_KEY
MOCK_EXTERNAL_APIS
YOUTUBE_SEARCH_DELAY_MS
YOUTUBE_RATE_LIMIT_RETRY_MS
```

Generate strong local secrets with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

## Mock Mode

Set:

```env
MOCK_EXTERNAL_APIS=true
```

In mock mode, the provider services return deterministic demo playlists, tracks, candidates, and
playlist IDs. This allows the conversion pipeline to be demonstrated without real OAuth credentials
or provider quota usage.

## Real Provider Setup

### Spotify

Create an app in the Spotify Developer Dashboard and configure:

```txt
Redirect URI: http://localhost:3333/auth/spotify/callback
```

Required capabilities:

- read user profile/email
- read playlists
- create and update playlists

### Google / YouTube

Enable YouTube Data API v3 in Google Cloud and configure an OAuth client:

```txt
Redirect URI: http://localhost:3333/auth/google/callback
```

SoulBridge currently uses:

```txt
openid
email
profile
https://www.googleapis.com/auth/youtube
```

For public playlist preview without login, create a restricted API key for YouTube Data API v3 and
set:

```env
YOUTUBE_API_KEY="..."
```

## Commands

```bash
pnpm lint
pnpm test
pnpm build
pnpm format
pnpm db:generate
pnpm db:migrate
pnpm db:deploy
pnpm db:seed
```

## Production Notes

The repository includes Dockerfiles and a production Compose file intended to run the API and web
containers behind a reverse proxy:

```txt
Dockerfile.api
Dockerfile.web
docker-compose.prod.yml
nginx/
```

Production environment values should live outside Git in `.env.production` or the deployment
platform secret store.

## Test Coverage

Current tests cover:

- text normalization
- matching confidence behavior
- token encryption and missing-key failure
- conversion creation validation

Run:

```bash
pnpm test
```

## Known Limitations

- YouTube API quotas are strict; the worker includes delay and retry behavior, but large conversions
  still depend on project quota.
- Public YouTube playlist preview works only for public playlists.
- Creating destination playlists always requires the destination account to be connected with OAuth.
- Matching is intentionally conservative and designed for review rather than claiming perfect
  automatic accuracy.

## Privacy And Compliance

SoulBridge includes public privacy and terms pages for OAuth verification:

- `/privacy`
- `/terms`

The app states that Google user data is used only for user-facing playlist conversion features and
is not sold, used for ads, or used to train generalized AI/ML models.

## License

This project is intended as a portfolio project. Add a license before accepting external
contributions or reuse.
