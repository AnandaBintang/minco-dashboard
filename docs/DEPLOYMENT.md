# Deployment

WAHA, the chatbot and the dashboard run from one Compose file, [deploy/compose.yaml](../deploy/compose.yaml). The chatbot and dashboard both run as user id 65532. Their data is in the MySQL server already on the host (8.x); the stack runs no database container. Only the WAHA session is kept in `deploy/data/`.

## Before the first run

1. Check what already runs on the server: `docker ps`, `docker network ls`, `df -h`, `free -m`, `ss -ltn`. The stack uses project name `creator-community` and binds only `127.0.0.1:3000` and `127.0.0.1:8081`; change `WAHA_PORT` or `DASHBOARD_PORT` if either is taken.
2. If a chatbot or WAHA is already running, stop and plan the move first. Two instances on one WhatsApp number would answer twice, and the existing WAHA session must be copied into `deploy/data/`. Data from a SQLite version is moved as described under [Moving from SQLite](#moving-from-sqlite).
3. Put `minco-dashboard` and `wa-chatbot` side by side, for example under `/opt/creator-community/`.

## MySQL

Create two databases and two users with only the rights they need (`sudo mysql`):

```sql
CREATE DATABASE chatbot CHARACTER SET utf8mb4;
CREATE DATABASE dashboard CHARACTER SET utf8mb4;
CREATE USER 'chatbot'@'172.%' IDENTIFIED BY 'CHATBOT_PASSWORD';
CREATE USER 'dashboard'@'172.%' IDENTIFIED BY 'DASHBOARD_PASSWORD';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE ON chatbot.* TO 'chatbot'@'172.%';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, REFERENCES ON dashboard.* TO 'dashboard'@'172.%';
GRANT SELECT ON chatbot.* TO 'dashboard'@'172.%';
```

`172.%` covers Docker's usual networks. If `docker network inspect creator-community_default` shows another subnet, use that instead.

The containers reach the server as `host.docker.internal`, which is the host's `docker0` address (`ip -4 addr show docker0`, usually `172.17.0.1`). MySQL must listen there: if `bind-address` is `127.0.0.1`, set for example `bind-address = 127.0.0.1,172.17.0.1` and restart MySQL (this interrupts other applications using it, and Docker must be up before MySQL starts). Port 3306 must not be reachable from the internet: keep it closed in the firewall and allow only Docker's networks, for example `ufw allow from 172.16.0.0/12 to any port 3306 proto tcp`.

## Start

```bash
cd minco-dashboard/deploy
cp .env.example .env && chmod 600 .env        # fill in; openssl rand -hex 32 for each secret and password
mkdir -p data/waha
docker compose config --quiet
docker compose up -d --build
```

The chatbot and dashboard create their own tables.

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

A consistent dump of both databases while everything runs:

```bash
sudo mysqldump --single-transaction --no-tablespaces --databases chatbot dashboard | gzip > "backup-$(date +%F-%H%M).sql.gz"
```

Restore with `gunzip -c backup-….sql.gz | sudo mysql`. Move the dumps off the server. Back up `data/waha` and `.env` too. Dumps hold message text, so delete old ones: the chatbot removes text after 90 days.

## Update

Back up, `git pull` both repositories, then `docker compose up -d --build`. Data stays in MySQL and `deploy/data/`.

## Moving from SQLite

Once, for a server that ran a SQLite version. The order matters: the files must be quiet when copied, and the chatbot must not receive messages before the old data is in.

1. Create the MySQL databases and users above. Stop the old stack: `docker compose stop` (WAHA first if it runs elsewhere, then the old chatbot and dashboard).
2. Back up the SQLite files, with any `-wal` and `-shm` files, and keep a copy off the server:
   ```bash
   sudo mkdir -p data/migrate && sudo cp -a data/chatbot data/dashboard data/migrate/
   sudo chown -R 65532:65532 data/migrate
   ```
   A chatbot that ran outside this stack: copy its `sessions.db*` into `data/migrate/chatbot/` instead. Leave out whichever database you never had, and its option below.
3. `git pull` both repositories, add the three database URLs to `.env`, then `docker compose build`.
4. Let the new chatbot create its tables, then stop it: `docker compose up -d --no-deps chatbot`, wait until `docker compose logs chatbot` shows it listening, `docker compose stop chatbot`.
5. Preview, then copy. The chatbot database needs its writing user here, not the dashboard's read-only one:
   ```bash
   set -a; . ./.env; set +a
   migrate() {
     docker compose run --rm --no-deps -v "$PWD/data/migrate:/migrate" -e CHATBOT_DATABASE_URL="$CHATBOT_DATABASE_URL" \
       dashboard node scripts/migrate-sqlite.ts --chatbot /migrate/chatbot/sessions.db --dashboard /migrate/dashboard/dashboard.db "$@"
   }
   migrate            # preview: rows per table
   migrate --apply
   ```
   Each database is copied completely or not at all, and a destination table that already has rows is refused. If only one of the two fails, run again with only its option. Sessions are not copied, so everyone signs in again.
6. Start everything: `docker compose up -d`.
7. After checking, delete `data/migrate`, `data/chatbot` and `data/dashboard`: they hold message text and member data.

## Check after deploying

- [ ] `docker compose ps` shows three running services and the other services on the server still work
- [ ] A WhatsApp message gets a reply and appears under Chatbot Analytics, with name and number
- [ ] The dashboard opens over HTTPS and sign-in works
- [ ] After `docker compose restart`, accounts, imports and history are still there
- [ ] Port 3306 is not reachable from outside the server
