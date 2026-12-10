# 🎬 entertainME

**entertainME** is a full-stack web application designed to help users **track, review, and organize** all forms of media they consume — including **video games, movies, TV shows, and anime**. With a clean, responsive UI and robust backend, entertainME aims to be your digital media hub.

> There is no hosted version of entertainME. To try it, run it locally by following [Running locally](#-running-locally).

## 🧰 Tech Stack

### 🔧 Backend
- **Node.js** + **Express**
- **TypeScript**
- **PostgreSQL** via the **Prisma** ORM
- **JWT** for authentication
- **RESTful API** design

### 🎨 Frontend
- **React**
- **React Router**
- **Axios** for API/HTTP requests
- **Material-UI** for UI components and styling

### 🐳 Tooling
- **Docker Compose** for the local database, or the full stack

### 🌐 External services
- [RAWG](https://rawg.io/apidocs) for game data
- [Tenrai](https://tenrai.org/) for anime data (no key required)
- [Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/) for bot protection on login/register
- Google OAuth for "Sign in with Google" (optional)

---

## 🗂 Features

- ✅ User authentication
- 🎮 Track **games** and **anime**
- 📝 Leave ratings with optional written reviews
- 📊 Visual user dashboard
- 🔍 Filter & search functionality
- 📌 "To Watch/Play" list and "Completed" list
- 📱 Fully responsive design

## Planned Features
- Profile management (Banner/Bio/Deletion)
- More content (**movies** and **shows** to be added later)
- Video previews of selected title (currently available for anime)
- Personalized recommendations
- Conversion to social platform

---

## 🚀 Running locally

The app has three parts: a **PostgreSQL** database, the **backend API** on `http://localhost:5001`, and the **React frontend** on `http://localhost:3000`. You can run them two ways:

| | Option A: Node on your machine | Option B: everything in Docker |
|---|---|---|
| Database | Docker container (or your own Postgres) | Docker container |
| Backend and frontend | `npm` on your machine | Docker containers |
| You need | Node.js 18.18+ and Docker | Docker only |
| Best for | Day-to-day development, debugging | Trying the app quickly, no Node install |

Both options use live reload, so code changes show up without restarting.

### Prerequisites

- **Docker** with Docker Compose ([Docker Desktop](https://www.docker.com/products/docker-desktop/) on Windows/macOS)
- **Node.js 18.18 or newer** (20 LTS recommended) and npm, for Option A only
- A free **RAWG API key** from <https://rawg.io/apidocs> (needed to load game data)

### 1. Clone the repository

```bash
git clone https://github.com/donohueDev/EntertainMe.git
cd EntertainMe
```

### 2. Configure the backend

```bash
cp backend/.env.example backend/.env
```

Edit `backend/.env`. At minimum, set:

| Variable | Value |
|---|---|
| `JWT_SECRET` | Any long random string (64+ characters). See the commands below. |
| `RAWG_API_KEY` | Your RAWG key |

To generate a `JWT_SECRET`, use whichever of these is available:

```bash
# macOS / Linux / Git Bash
openssl rand -hex 64

# Windows PowerShell
$b = New-Object byte[] 64; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); -join ($b | % { $_.ToString('x2') })

# Anywhere with Node.js
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

Leave `DATABASE_URL` as it is: the default already matches the Docker database. You can ignore `TURNSTILE_SECRET_KEY` too: development always uses Cloudflare's public test keys, whatever it is set to. Email and Google sign-in are optional; see [Optional features](#optional-features).

> The `.env` file must live in `backend/`, not the repository root: the server, the Prisma CLI and Docker Compose all read it from there.

### 3a. Option A: run with Node

Start only the database container:

```bash
docker compose up -d db
```

Then start the backend:

```bash
cd backend
npm install                   # also generates the Prisma client
npx prisma migrate deploy     # creates the database tables
npm run dev                   # starts the API on http://localhost:5001
```

In a second terminal, start the frontend:

```bash
cd frontend
npm install
npm start                     # opens http://localhost:3000
```

<details>
<summary>Using your own PostgreSQL instead of Docker</summary>

Skip `docker compose up -d db`. Create the database with `createdb entertainment_db` (or `CREATE DATABASE entertainment_db;` in `psql`), and put your own username and password in `DATABASE_URL` in `backend/.env`.

</details>

### 3b. Option B: run everything in Docker

From the repository root:

```bash
docker compose up --build
```

This builds the backend and frontend images, starts all three containers, applies database migrations automatically, and streams their logs. The first build takes a few minutes. Open <http://localhost:3000> once the frontend logs `Compiled successfully`.

- Stop with `Ctrl+C`, or run `docker compose down` if you used `-d`.
- Your local `backend/` and `frontend/` folders are mounted into the containers, so edits reload automatically.
- **After changing dependencies** (`package.json`), rebuild and refresh the containers' `node_modules`: `docker compose up --build -V`.
- Run backend commands inside the container with `docker compose exec backend <command>`, e.g. `docker compose exec backend npx prisma migrate dev`.

### 4. Load games and anime

A fresh database has no content. With the backend running (either option), fill the Top 50 lists. This also inserts the games and anime themselves:

```bash
curl -X POST http://localhost:5001/api/games/update-top-games
curl -X POST http://localhost:5001/api/anime/update-top-anime
```

Each call takes a minute or two because it respects the APIs' rate limits. If the home page shows an error about missing content, its reload button runs the same two requests.

To import a larger catalog for search (about 500 games plus a batch of anime), also run:

```bash
curl -X POST http://localhost:5001/api/games/rawg-games
curl -X POST http://localhost:5001/api/anime/anime
```

These maintenance endpoints are open in development and require `CRON_SECRET` when `NODE_ENV=production`.

> On Windows PowerShell, use `curl.exe` instead of `curl`.

### 5. Create an account

Register at <http://localhost:3000/auth/register>. Usernames are 3–30 letters or numbers; passwords need at least 6 characters, a letter, a number and one of `! @ $ %`.

New accounts must verify their email before logging in. Without email configured, open the verification link printed in the backend console, or mark your account verified directly in the database (replace `yourname`):

```bash
docker compose exec db psql -U postgres -d entertainment_db \
  -c "UPDATE \"User\" SET email_verified = true WHERE username = 'yourname';"
```

With Node installed, you can instead run `npx prisma studio` in `backend/`, open the `User` table, set `email_verified` to `true` and save.

---

## Optional features

### Email (verification and password reset)

Emails are sent through [Resend](https://resend.com) (free plan: 100 emails a day). It sends over HTTPS because Render's free plan blocks SMTP.

Without it, development prints each email, including its link, to the backend console. To send real emails:

1. In Resend, add your domain and create the DNS records it shows you.
2. Create an API key and set `RESEND_API_KEY` in `backend/.env`.
3. Set `EMAIL_FROM` to an address on that domain, e.g. `EntertainMe <noreply@yourdomain.com>`.

In production, also set `FRONTEND_URL`, which is used for the links in emails.

### Google sign-in

1. In the [Google Cloud Console](https://console.cloud.google.com/apis/credentials), create an OAuth client ID of type **Web application**.
2. Add `http://localhost:5001/api/auth/google/callback` as an authorized redirect URI.
3. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `GOOGLE_REDIRECT_URI_DEV` in `backend/.env`.

### Real Turnstile keys

Development always uses Cloudflare's test keys, which always pass. Production needs a real Turnstile widget from the Cloudflare dashboard: set `TURNSTILE_SECRET_KEY` on the API host, and set `REACT_APP_TURNSTILE_SITE_KEY` on the frontend host before it builds.

---

## 🧭 Project structure

```
docker-compose.yml     database (+ optional backend/frontend) containers
backend/
  Dockerfile           development image for the API
  prisma/              schema.prisma and migrations
  src/
    server.ts          Express app setup and route mounting
    routes/            URL → controller mapping
    controllers/       request handlers
    services/          shared logic (rating aggregates)
    middleware/        auth, validation, maintenance-secret checks
    validation/        zod request schemas
    lib/prisma.ts      shared Prisma client
frontend/
  Dockerfile           development image for the React app
  src/
    pages/             one component per route
    components/        shared UI
    hooks/             data-fetching hooks
    context/           logged-in user state
    config.js          API base URL
```

## 🛠 Useful commands

| Where | Command | What it does |
|---|---|---|
| repo root | `docker compose up -d db` | Start only the database |
| repo root | `docker compose up --build` | Start the full stack in Docker |
| repo root | `docker compose down` | Stop containers (data is kept) |
| repo root | `docker compose down -v` | Stop containers and **delete the database** |
| `backend/` | `npm run dev` | Start the API with auto-reload |
| `backend/` | `npm run build && npm start` | Compile and run the production build |
| `backend/` | `npx prisma studio` | Browse and edit the database in your browser |
| `backend/` | `npx prisma migrate dev --name <name>` | Create a migration after editing `schema.prisma` |
| `backend/` | `npm test` | Run the Jest tests |
| `frontend/` | `npm start` | Start the React dev server |
| `frontend/` | `npm run build` | Build the static frontend into `frontend/build` |

## Troubleshooting

- **`JWT_SECRET is not defined` / `TURNSTILE_SECRET_KEY is not defined` on startup, or `env file backend/.env not found`:** `backend/.env` is missing or in the wrong folder. It must be in `backend/`.
- **`port is already allocated` / `address already in use`:** something else is using port 5432, 5001 or 3000. A local Postgres install is the usual culprit for 5432: stop it, or change the database mapping in `docker-compose.yml` to `"5433:5432"` and use port `5433` in `DATABASE_URL` (Option A only; the Docker backend talks to the database internally).
- **Frontend can't reach the API / CORS errors:** make sure the backend is on port `5001` and the frontend on `3000`. Both are hard-coded in `frontend/src/config.js` and the backend's CORS list.
- **`Can't reach database server`:** the database isn't running (`docker compose ps` should show `entertainme-db` as healthy), or `DATABASE_URL` is wrong.
- **Docker containers fail after pulling new dependencies:** run `docker compose up --build -V` to rebuild images and refresh `node_modules`.
- **Login says to verify your email:** see [step 5](#5-create-an-account).
