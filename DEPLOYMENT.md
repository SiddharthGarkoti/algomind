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
