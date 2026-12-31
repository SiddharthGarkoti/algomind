# AlgoMind Deployment, Backup & Rollback Runbook

## 1. Environments
| Environment | `ENVIRONMENT` | `DEBUG` | Database | Cache |
| :--- | :--- | :--- | :--- | :--- |
| **Development** | `development` | `True` (default) | Local SQLite (`db.sqlite3`) | `LocMemCache` |
| **Staging** | `staging` | `False` | Staging PostgreSQL (`DATABASE_URL`) | Redis (`REDIS_URL`) |
| **Production** | `production` | `False` | Production PostgreSQL (`DATABASE_URL`, `CONN_MAX_AGE=60`) | Redis (`REDIS_URL`) |

## 2. Build & Start Commands (Render / Gunicorn)
- **Build command:** `./build.sh` (installs dependencies, runs `collectstatic --noinput`, runs `migrate --noinput`)
- **Start command:** `gunicorn core.wsgi:application -c gunicorn.conf.py`
- **Background jobs worker/cron:** `python manage.py run_jobs`
- **Health & Readiness endpoints:**
  - `GET /api/health/` — reports `status` (`ok` / `degraded`), `environment`, `db_ok`, `cache_backend`, `cache_ok`.
  - `GET /api/ready/` — returns HTTP `200` if DB is reachable, `503` otherwise (use for load-balancer readiness probes).

## 3. Safe Database Migration & Release Procedure
1. Ensure CI (`AlgoMind CI` workflow) passes `manage.py check`, `makemigrations --check --dry-run`, backend tests, and `npm run build`.
2. Take a pre-release snapshot/backup before applying schema migrations to production.
3. Deploy via `./build.sh` (`migrate --noinput` runs before new Gunicorn workers serve traffic).
4. Verify `GET /api/ready/` returns `200` and `GET /api/health/` returns `{"status": "ok"}`.

## 4. Rollback Procedure
- **Application rollback:** Re-deploy the previous known-good Render release/commit.
- **Migration rollback (if a migration caused an issue):**
  ```bash
  python manage.py migrate <app_label> <previous_migration_name>
  ```
  Always keep migrations backward-compatible (additive columns/indexes before removing old fields) so code rollback works without immediate schema down-migrations.

## 5. Backup & Recovery Verification
- **Manual logical backup (PostgreSQL):**
  ```bash
  pg_dump "$DATABASE_URL" --format=custom --no-owner -f algomind_backup.dump
  ```
- **Restore verification (into staging/scratch DB):**
  ```bash
  pg_restore --clean --if-exists --no-owner -d "$STAGING_DATABASE_URL" algomind_backup.dump
  python manage.py check
  ```
- Verify backup integrity periodically on staging rather than waiting for an incident.

## 6. Deploying Multi-Language Compilers via Docker (Render)
The default Python runtime on Render only includes Python 3. To enable real **C++ (`g++ -std=c++14`), Java (`javac`/`java`), and JavaScript (`node`)** execution in the Arena & Versus IDEs, switch the backend web service to Docker using `Backend/Dockerfile`:

1. Open your **Render Dashboard** → select the backend service (`algomind-backend`).
2. Go to **Settings** → **Build & Deploy**:
   - **Runtime:** `Docker` (note: if Render doesn't let you toggle an existing Python service, create a new **Web Service** pointing at the same repo).
   - **Root Directory:** `Backend`
   - **Dockerfile Path:** `Dockerfile`
   - **Docker Command:** leave blank (uses the `CMD` in `Backend/Dockerfile`: runs `migrate --noinput` and starts Gunicorn).
3. Copy your existing environment variables (`DATABASE_URL`, `REDIS_URL`, `SECRET_KEY`, `ALLOWED_HOSTS`, `CORS_ALLOWED_ORIGINS`, `ENVIRONMENT=production`, `DEBUG=False`, etc.) and click **Deploy**.
4. Verify multi-language execution after deploy:
   - `GET /api/health/` returns `{"status": "ok"}`.
   - Run a quick C++, Java, Python, and JS snippet in Arena IDE.

**Local Docker test (optional):**
```bash
cd Backend
docker build -t algomind-backend .
docker run --rm -p 8000:8000 --env-file .env algomind-backend
```
