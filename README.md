# Creator Community Dashboard

Read-only dashboard for Superstar Agency: Minco Plan, PAS Members and chatbot activity. Scope: [docs/spec-dashboard-v1.md](docs/spec-dashboard-v1.md). Vocabulary: [CONTEXT.md](CONTEXT.md).

Next.js (App Router) and SQLite through `node:sqlite`. Requires Node 24 or newer and pnpm.

## Run

```bash
pnpm install
pnpm user:add you@example.com   # asks for a password (8 characters or more)
pnpm dev                        # http://localhost:8081
```

Production: `pnpm build`, then `pnpm start`.

| Variable | Default | Used by |
|---|---|---|
| `SQLITE_PATH` | `./data/dashboard.db` | all commands |
| `HTTP_HOST` | `127.0.0.1` | `pnpm start` |
| `HTTP_PORT` | `8081` | `pnpm start` |

The session cookie is `Secure`: browsers send it over HTTPS, and Chrome and Firefox also accept it on `localhost`. Serve the dashboard behind HTTPS anywhere else. It listens on localhost unless `HTTP_HOST` says otherwise, so put a reverse proxy on the same host in front of it. The proxy must pass the original `Host` header (nginx: `proxy_set_header Host $host;`), otherwise older browsers get 403 on sign-in. Add a per-IP limit on `/auth/login` there if the dashboard is reachable from the internet.

After 5 failed sign-ins an account waits 15 minutes; restarting the server clears the count.

## Check

```bash
pnpm typecheck
pnpm test        # builds, then drives the app over HTTP
```
