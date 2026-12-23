# Creator Community Dashboard

Read-only dashboard for Superstar Agency: Minco Plan, PAS Members and chatbot activity. Scope: [docs/spec-dashboard-v1.md](docs/spec-dashboard-v1.md). Vocabulary: [CONTEXT.md](CONTEXT.md).

Next.js (App Router) and MySQL 8 through `mysql2`. Requires Node 24 or newer, pnpm and a MySQL server.

## Run

Create a database (`CREATE DATABASE dashboard CHARACTER SET utf8mb4`); the tables are created on first use.

```bash
pnpm install
export DATABASE_URL=mysql://user:password@127.0.0.1:3306/dashboard   # the commands do not read .env
pnpm user:add you@example.com   # asks for a password (8 characters or more)
pnpm dev                        # http://localhost:8081
```

Production: `pnpm build`, then `pnpm start`.

## Import data

```bash
pnpm import:minco "samples/Minco Plan.xlsx"           # preview: counts and warnings
pnpm import:minco "samples/Minco Plan.xlsx" --apply   # replace those months
```

The workbook keeps the team's layout: one sheet per month named like `Oct 26`, week blocks side by side, and rows with only a date separating the days. A renamed sheet or column rejects the whole file and changes nothing. Fix warnings in Excel and import again.

```bash
pnpm import:pas "samples/PAS Members.xlsx"             # preview: days, latest totals, warnings
pnpm import:pas "samples/PAS Members.xlsx" --apply     # replace all recap data and profiles
```

Totals come from the quarterly sheets `Q1` to `Q4`; net changes are computed from them. Every other sheet is read as a regional profile sheet (data date in row 1, header in row 2). Contact numbers, addresses and gender are not stored.

| Variable | Default | Used by |
|---|---|---|
| `DATABASE_URL` | none, required | all commands: the dashboard database |
| `CHATBOT_DATABASE_URL` | none; unset shows no chatbot data | `pnpm dev`, `pnpm start` (only reads; give it a SELECT-only user) |
| `HTTP_HOST` | `127.0.0.1` | `pnpm start` |
| `HTTP_PORT` | `8081` | `pnpm start` |

The session cookie is `Secure`: browsers send it over HTTPS, and Chrome and Firefox also accept it on `localhost`. Serve the dashboard behind HTTPS anywhere else. It listens on localhost unless `HTTP_HOST` says otherwise, so put a reverse proxy on the same host in front of it. The proxy must pass the original `Host` header (nginx: `proxy_set_header Host $host;`), otherwise older browsers get 403 on sign-in. Add a per-IP limit on `/auth/login` there if the dashboard is reachable from the internet.

After 5 failed sign-ins an account waits 15 minutes; restarting the server clears the count.

Chatbot history (names, numbers and message text) is visible under Chatbot Analytics to every signed-in account.

## Move from SQLite

```bash
pnpm migrate:sqlite --dashboard data/dashboard.db --chatbot ../wa-chatbot/backend/data/sessions.db           # preview
pnpm migrate:sqlite --dashboard data/dashboard.db --chatbot ../wa-chatbot/backend/data/sessions.db --apply
```

Each option may be left out. `--dashboard` writes to `DATABASE_URL`; `--chatbot` writes to `CHATBOT_DATABASE_URL`, which here needs a user that may write, after the new chatbot has created its tables. Server steps: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md#moving-from-sqlite).

## Deploy

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Check

```bash
pnpm typecheck
pnpm test        # builds, then drives the app over HTTP; needs a MySQL where it may create databases (TEST_DATABASE_URL, default mysql://root@127.0.0.1:3399)
```
