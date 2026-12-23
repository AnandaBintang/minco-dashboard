# Deployment

WAHA, the chatbot and the dashboard run from one Compose file, [deploy/compose.yaml](../deploy/compose.yaml). The chatbot and dashboard both run as user id 65532.

## Before the first run

1. Check what already runs on the server: `docker ps`, `docker network ls`, `df -h`, `free -m`, `ss -ltn`. The stack uses project name `creator-community` and binds only `127.0.0.1:3000` and `127.0.0.1:8081`; change `WAHA_PORT` or `DASHBOARD_PORT` if either is taken.
2. If a chatbot or WAHA is already running, stop and plan the move first. Two instances on one WhatsApp number would answer twice, and the existing WAHA session and chatbot database must be copied into `deploy/data/`. After copying the database (`sessions.db` with any `-wal` and `-shm` files) into `data/chatbot/`, run `sudo chown -R 65532:65532 data/chatbot && sudo chmod 600 data/chatbot/sessions.db*`, or the chatbot refuses to start.
3. Put `minco-dashboard` and `wa-chatbot` side by side, for example under `/opt/creator-community/`.

```bash
cd minco-dashboard/deploy
cp .env.example .env && chmod 600 .env        # fill in; openssl rand -hex 32 for each secret
mkdir -p data/waha data/chatbot data/dashboard
sudo chown 65532:65532 data/chatbot data/dashboard
sudo chmod 700 data/chatbot data/dashboard
docker compose config --quiet
docker compose up -d --build
```

The dashboard build needs a fair amount of memory. Watch `free -m` during the first build; if it is killed, build the image on another machine of the same architecture and load it with `docker save` / `docker load`.

Connect WhatsApp: tunnel with `ssh -L 3000:127.0.0.1:3000 <server>`, open `http://localhost:3000/dashboard`, sign in as `admin` with `WAHA_DASHBOARD_PASSWORD`, enter `WAHA_API_KEY` when asked for the server key, start the session and scan the QR code.

## HTTPS

Add a site to the existing nginx; do not change the other sites. The `Host` header must be passed through, otherwise sign-in can be refused.

```nginx
limit_req_zone $binary_remote_addr zone=dashboard_login:1m rate=10r/m;

server {
    server_name dashboard.example.com;

    location / {
        proxy_pass http://127.0.0.1:8081;
        proxy_set_header Host $host;
    }
    location = /auth/login {
        limit_req zone=dashboard_login burst=5 nodelay;
        proxy_pass http://127.0.0.1:8081;
        proxy_set_header Host $host;
    }
}
```

Then `nginx -t`, reload, and get a certificate (for example `certbot --nginx -d dashboard.example.com`). Conversation links can contain phone numbers, so keep access logs private.

## Accounts

```bash
docker compose exec dashboard node scripts/user-add.ts you@example.com   # asks for a password
```

## Importing workbooks

The files hold personal data: copy them over, import, delete them.

```bash
docker compose cp "Minco Plan.xlsx" dashboard:/tmp/plan.xlsx
docker compose exec dashboard node scripts/import-minco.ts /tmp/plan.xlsx           # preview
docker compose exec dashboard node scripts/import-minco.ts /tmp/plan.xlsx --apply

docker compose cp "PAS Members.xlsx" dashboard:/tmp/pas.xlsx
docker compose exec dashboard node scripts/import-pas.ts /tmp/pas.xlsx              # preview
docker compose exec dashboard node scripts/import-pas.ts /tmp/pas.xlsx --apply

docker compose exec -u root dashboard rm -f /tmp/plan.xlsx /tmp/pas.xlsx
```

If `docker compose cp` leaves a file the dashboard user cannot read, make the source world-readable before copying.

## Backup

A consistent copy of both databases while everything runs:

```bash
docker compose exec dashboard node -e '
const { DatabaseSync } = require("node:sqlite");
const stamp = new Date().toISOString().replaceAll(":", "-");
for (const [from, to] of [["/data/dashboard/dashboard.db", "/data/dashboard/backup-"], ["/data/chatbot/sessions.db", "/data/dashboard/backup-chatbot-"]]) {
  new DatabaseSync(from, { readOnly: true }).prepare("VACUUM INTO ?").run(to + stamp + ".db");
}'
```

Move the copies off the server. Back up `data/waha` and `.env` too. Backups hold message text, so delete old ones: the chatbot removes text after 90 days.

## Update

Back up, `git pull` both repositories, then `docker compose up -d --build`. Data stays in `deploy/data/`.

## Check after deploying

- [ ] `docker compose ps` shows three running services and the other services on the server still work
- [ ] A WhatsApp message gets a reply and appears under Chatbot Analytics, with name and number
- [ ] The dashboard opens over HTTPS and sign-in works
- [ ] After `docker compose restart`, accounts, imports and history are still there
