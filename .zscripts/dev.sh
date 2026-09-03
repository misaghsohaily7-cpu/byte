#!/bin/bash

set -euo pipefail

# 获取脚本所在目录（.zscripts）
# 使用 $0 获取脚本路径（与 build.sh 保持一致）
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

log_step_start() {
        local step_name="$1"
        echo "=========================================="
        echo "[$(date '+%Y-%m-%d %H:%M:%S')] Starting: $step_name"
        echo "=========================================="
        export STEP_START_TIME
        STEP_START_TIME=$(date +%s)
}

log_step_end() {
        local step_name="${1:-Unknown step}"
        local end_time
        end_time=$(date +%s)
        local duration=$((end_time - STEP_START_TIME))
        echo "=========================================="
        echo "[$(date '+%Y-%m-%d %H:%M:%S')] Completed: $step_name"
        echo "[LOG] Step: $step_name | Duration: ${duration}s"
        echo "=========================================="
        echo ""
}

start_mini_services() {
        local mini_services_dir="$PROJECT_DIR/mini-services"
        local started_count=0

        log_step_start "Starting mini-services"
        if [ ! -d "$mini_services_dir" ]; then
                echo "Mini-services directory not found, skipping..."
                log_step_end "Starting mini-services"
                return 0
        fi

        echo "Found mini-services directory, scanning for sub-services..."

        for service_dir in "$mini_services_dir"/*; do
                if [ ! -d "$service_dir" ]; then
                        continue
                fi

                local service_name
                service_name=$(basename "$service_dir")
                echo "Checking service: $service_name"

                if [ ! -f "$service_dir/package.json" ]; then
                        echo "[$service_name] No package.json found, skipping..."
                        continue
                fi

                if ! grep -q '"dev"' "$service_dir/package.json"; then
                        echo "[$service_name] No dev script found, skipping..."
                        continue
                fi

                echo "Starting $service_name in background..."
                (
                        cd "$service_dir"
                        echo "[$service_name] Installing dependencies..."
                        bun install
                        echo "[$service_name] Running bun run dev..."
                        exec bun run dev
                ) >"$PROJECT_DIR/.zscripts/mini-service-${service_name}.log" 2>&1 &

                local service_pid=$!
                echo "[$service_name] Started in background (PID: $service_pid)"
                echo "[$service_name] Log: $PROJECT_DIR/.zscripts/mini-service-${service_name}.log"
                disown "$service_pid" 2>/dev/null || true
                started_count=$((started_count + 1))
        done

        echo "Mini-services startup completed. Started $started_count service(s)."
        log_step_end "Starting mini-services"
}

wait_for_service() {
        local host="$1"
        local port="$2"
        local service_name="$3"
        local max_attempts="${4:-60}"
        local attempt=1

        echo "Waiting for $service_name to be ready on $host:$port..."

        while [ "$attempt" -le "$max_attempts" ]; do
                if curl -s --connect-timeout 2 --max-time 5 "http://$host:$port" >/dev/null 2>&1; then
                        echo "$service_name is ready!"
                        return 0
                fi

                echo "Attempt $attempt/$max_attempts: $service_name not ready yet, waiting..."
                sleep 1
                attempt=$((attempt + 1))
        done

        echo "ERROR: $service_name failed to start within $max_attempts seconds"
        return 1
}

cleanup() {
        if [ -n "${DEV_PID:-}" ] && kill -0 "$DEV_PID" >/dev/null 2>&1; then
                echo "Stopping Next.js dev server (PID: $DEV_PID)..."
                kill "$DEV_PID" >/dev/null 2>&1 || true
        fi
}

trap cleanup EXIT INT TERM

cd "$PROJECT_DIR"

if ! command -v bun >/dev/null 2>&1; then
        echo "ERROR: bun is not installed or not in PATH"
        exit 1
fi

# ------------------------------------------------------------------
# BYTE SELF-HEAL (Task 25, owner-approved):
#   1. restore ONLY missing .env variables — never overwrite existing
#      ones. NEXTAUTH_SECRET is mirrored to a persistent sidecar
#      (.zscripts/nextauth-secret) so login sessions survive the
#      sandbox's .env wipe on cold boots.
#   2. back up db/custom.db to backups/db-YYYY-MM-DD-HHMM.db BEFORE
#      the server starts (SQLite closed = safe copy); keep last 10.
# Logs what it restored to .zscripts/self-heal.log (names only —
# never secret values). Safe under `set -euo pipefail`.
# ------------------------------------------------------------------
byte_self_heal() {
        local env_file="$PROJECT_DIR/.env"
        local sidecar="$SCRIPT_DIR/nextauth-secret"
        local backup_dir="$PROJECT_DIR/backups"
        local db_file="$PROJECT_DIR/db/custom.db"
        local heal_log="$SCRIPT_DIR/self-heal.log"

        mkdir -p "$SCRIPT_DIR" "$backup_dir" "$PROJECT_DIR/db" 2>/dev/null || true

        sh_log() {
                printf '[self-heal %s] %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*" >> "$heal_log" 2>/dev/null || true
        }
        if [ -f "$heal_log" ] && [ "$(stat -c%s "$heal_log" 2>/dev/null || echo 0)" -gt 65536 ]; then
                tail -n 200 "$heal_log" > "$heal_log.tmp" 2>/dev/null && mv "$heal_log.tmp" "$heal_log" || true
        fi

        sh_log "=== boot: self-heal start ==="

        touch "$env_file" 2>/dev/null || true

        # add_var NAME VALUE — append ONLY when NAME is missing/empty in .env
        add_var() {
                local name="$1" value="$2"
                if grep -q "^${name}=..*" "$env_file" 2>/dev/null; then
                        return 0
                fi
                printf '%s=%s\n' "$name" "$value" >> "$env_file"
                sh_log ".env: restored missing $name"
        }

        # DATABASE_URL / DIRECT_URL — Neon Postgres (R3-M, owner-provided URLs).
        # Sidecar continuity across .env wipes (same pattern as NEXTAUTH_SECRET):
        # sync sidecar when .env has the value, restore from sidecar when .env
        # lost it, SQLite file: as last-resort fallback so the app NEVER boots
        # without a datasource. Only fills MISSING — never overwrites.
        local pg_url_sidecar="$SCRIPT_DIR/postgres-url"
        local pg_direct_sidecar="$SCRIPT_DIR/postgres-direct-url"
        # ------------------------------------------------------------------
        # Task 48 HARDENING (owner-approved after the Sep-3 cold boot):
        # a file:/sqlite DATABASE_URL -- the sandbox's cold-boot default --
        # must NOT count as "present" and must NEVER be synced into the
        # sidecars. That exact weakness poisoned postgres-url (37-byte
        # file: value) and destroyed the Neon recovery path on cold boots
        # (worklog Task 48; R4a precedent). Rules now:
        #   1. only real postgres:// values count as present (and get synced)
        #   2. a non-postgres .env value is REPLACED from a healthy sidecar
        #   3. a non-postgres (poisoned) sidecar can NEVER overwrite anything
        #   4. no usable value anywhere -> SQLite fallback (unchanged)
        # ------------------------------------------------------------------
        looks_like_postgres() {
                printf '%s' "$1" | grep -Eq '^postgres(ql)?://' 2>/dev/null
        }
        env_value() {
                grep "^${1}=" "$env_file" 2>/dev/null | head -n 1 | cut -d= -f2-
        }
        real_sidecar_value() {
                local v
                v="$(head -n 1 "$1" 2>/dev/null || true)"
                if looks_like_postgres "$v"; then printf '%s' "$v"; fi
        }
        replace_env_var() {
                local name="$1" value="$2"
                grep -v "^${name}=" "$env_file" > "$env_file.rec" 2>/dev/null || true
                printf '%s=%s\n' "$name" "$value" >> "$env_file.rec"
                mv "$env_file.rec" "$env_file"
                chmod 600 "$env_file" 2>/dev/null || true
        }
        url_val="$(env_value DATABASE_URL)"
        sc_val="$(real_sidecar_value "$pg_url_sidecar")"
        if looks_like_postgres "$url_val"; then
                printf '%s\n' "$url_val" > "$pg_url_sidecar" 2>/dev/null || true
                chmod 600 "$pg_url_sidecar" 2>/dev/null || true
                sh_log ".env: DATABASE_URL present (postgres) -- sidecar synced"
        elif [ -n "$sc_val" ]; then
                if [ -n "$url_val" ]; then
                        replace_env_var "DATABASE_URL" "$sc_val"
                        sh_log ".env: DATABASE_URL was non-postgres (file:?) -- REPLACED FROM SIDECAR (poisoning prevented)"
                else
                        printf 'DATABASE_URL=%s\n' "$sc_val" >> "$env_file"
                        sh_log ".env: DATABASE_URL restored FROM SIDECAR (Neon)"
                fi
        elif [ -n "$url_val" ]; then
                sh_log ".env: DATABASE_URL non-postgres and sidecar unusable -- left as-is (SQLite fallback)"
        else
                add_var "DATABASE_URL" "file:$PROJECT_DIR/db/custom.db"
                sh_log ".env: DATABASE_URL defaulted to SQLite (no sidecar)"
        fi
        dr_val="$(env_value DIRECT_URL)"
        dsc_val="$(real_sidecar_value "$pg_direct_sidecar")"
        if looks_like_postgres "$dr_val"; then
                printf '%s\n' "$dr_val" > "$pg_direct_sidecar" 2>/dev/null || true
                chmod 600 "$pg_direct_sidecar" 2>/dev/null || true
        elif [ -n "$dsc_val" ] && [ -n "$dr_val" ]; then
                replace_env_var "DIRECT_URL" "$dsc_val"
                sh_log ".env: DIRECT_URL was non-postgres -- REPLACED FROM SIDECAR"
        elif [ -n "$dsc_val" ]; then
                printf 'DIRECT_URL=%s\n' "$dsc_val" >> "$env_file"
        fi

        add_var "NEXTAUTH_URL" "http://localhost:3000"
        add_var "ADMIN_EMAILS" "misaghsohaily7@gmail.com"
        add_var "NEXT_PUBLIC_GOOGLE_ENABLED" "false"
        # R5b Phase 2 — payment provider socket (mock = simulated PSP, no money)
        add_var "PAYMENT_PROVIDER" "mock"

        # NEXTAUTH_SECRET — sidecar continuity across .env wipes
        if grep -q '^NEXTAUTH_SECRET=..*' "$env_file" 2>/dev/null; then
                grep '^NEXTAUTH_SECRET=' "$env_file" | head -n 1 | cut -d= -f2- > "$sidecar" 2>/dev/null || true
                chmod 600 "$sidecar" 2>/dev/null || true
                sh_log ".env: NEXTAUTH_SECRET present (kept as-is) — sidecar synced"
        elif [ -s "$sidecar" ]; then
                local secret_val
                secret_val="$(head -n 1 "$sidecar" 2>/dev/null || true)"
                if [ -n "$secret_val" ]; then
                        printf 'NEXTAUTH_SECRET=%s\n' "$secret_val" >> "$env_file"
                        sh_log ".env: NEXTAUTH_SECRET restored FROM SIDECAR (sessions preserved)"
                else
                        secret_val="$(openssl rand -base64 36 2>/dev/null || head -c 48 /dev/urandom | base64 | tr -d '\n')"
                        printf 'NEXTAUTH_SECRET=%s\n' "$secret_val" >> "$env_file"
                        printf '%s\n' "$secret_val" > "$sidecar" 2>/dev/null || true
                        chmod 600 "$sidecar" 2>/dev/null || true
                        sh_log ".env: NEXTAUTH_SECRET generated NEW (sidecar empty) — users must log in again"
                fi
        else
                local secret_val
                secret_val="$(openssl rand -base64 36 2>/dev/null || head -c 48 /dev/urandom | base64 | tr -d '\n')"
                printf 'NEXTAUTH_SECRET=%s\n' "$secret_val" >> "$env_file"
                printf '%s\n' "$secret_val" > "$sidecar" 2>/dev/null || true
                chmod 600 "$sidecar" 2>/dev/null || true
                sh_log ".env: NEXTAUTH_SECRET generated NEW (first boot) — users must log in again"
        fi

        # DB backup + retention (server not started yet → SQLite closed → safe copy)
        if [ -f "$db_file" ]; then
                local stamp dest
                stamp="$(TZ=Asia/Tehran date +%Y-%m-%d-%H%M)"
                dest="$backup_dir/db-$stamp.db"
                if cp "$db_file" "$dest" 2>/dev/null; then
                        sh_log "db: backup created backups/db-$stamp.db"
                else
                        sh_log "db: WARN backup FAILED — continuing (database untouched)"
                fi
                local backup_list backup_count
                backup_list="$(ls -1t "$backup_dir"/db-*.db 2>/dev/null || true)"
                backup_count=0
                if [ -n "$backup_list" ]; then
                        backup_count="$(printf '%s\n' "$backup_list" | grep -c . || true)"
                fi
                if [ "${backup_count:-0}" -gt 10 ]; then
                        printf '%s\n' "$backup_list" | tail -n +11 | while IFS= read -r old_backup; do
                                [ -n "$old_backup" ] || continue
                                rm -f "$old_backup" 2>/dev/null || true
                                sh_log "db: pruned old backup $(basename "$old_backup")"
                        done
                fi
                sh_log "db: backups on disk = $(ls -1 "$backup_dir"/db-*.db 2>/dev/null | grep -c . || echo 0) (limit 10)"
        else
                sh_log "db: WARN $db_file not found — no backup taken (db:push will create it)"
        fi

        sh_log "=== boot: self-heal done ==="
}

byte_self_heal

# R3-M: hand the server + db:push the REAL Postgres URLs. The sandbox
# shell carries a baked-in DATABASE_URL=file:... and process env BEATS
# .env files in both Next.js and Prisma. NOTE: do NOT `source .env` —
# the Neon URL contains an unquoted `&` (channel_binding=require) which
# bash parses as a BACKGROUND JOB, so a sourced assignment silently
# vanishes into a subshell. Extract the values as DATA and pass them at
# the spawn level instead (env VAR=... — immune to all of the above).
PG_URL="$(grep -E '^DATABASE_URL=' "$PROJECT_DIR/.env" | head -n 1 | cut -d= -f2-)"
PG_DIRECT="$(grep -E '^DIRECT_URL=' "$PROJECT_DIR/.env" | head -n 1 | cut -d= -f2-)"
export PG_URL PG_DIRECT

log_step_start "bun install"
echo "[BUN] Installing dependencies..."
bun install
log_step_end "bun install"

# R3-M STEP 4: PostgreSQL logical backup BEFORE any schema work.
# The sandbox has no pg_dump binary → pure-Prisma dump (bun prisma/backup-pg.ts):
# full-fidelity JSON snapshot + replayable one-line-per-statement SQL file in
# backups/pg/ (gitignored, keep last 10 of each). NON-FATAL: a backup failure
# must never block the boot (same contract as the SQLite backup above).
log_step_start "PG logical backup"
if env DATABASE_URL="$PG_URL" DIRECT_URL="$PG_DIRECT" bun prisma/backup-pg.ts >"$PROJECT_DIR/backups/pg-backup.log" 2>&1; then
        echo "[BUN] PG backup created (backups/pg, keep 10)"
else
        echo "[BUN] WARN: PG backup FAILED — continuing (database untouched)"
fi
log_step_end "PG logical backup"

log_step_start "bun run db:push"
echo "[BUN] Setting up database..."
env DATABASE_URL="$PG_URL" DIRECT_URL="$PG_DIRECT" bun run db:push
log_step_end "bun run db:push"

log_step_start "Starting Next.js dev server"
echo "[BUN] Starting development server..."
# Stale-server guard: a previous boot's server may have survived (e.g.
# killed group leader, orphaned children). It would hold port 3000 and
# silently keep serving with a STALE env while the new server dies on
# EADDRINUSE. Kill stale listeners before launching.
STALE_PIDS=$(pgrep -f "next dev -p 3000|next-server|bun run dev" 2>/dev/null || true)
if [ -n "$STALE_PIDS" ]; then
        echo "[BUN] Killing stale server processes: $STALE_PIDS"
        kill -TERM $STALE_PIDS 2>/dev/null || true
        sleep 2
        kill -KILL $STALE_PIDS 2>/dev/null || true
fi
env DATABASE_URL="$PG_URL" DIRECT_URL="$PG_DIRECT" bun run dev &
DEV_PID=$!
log_step_end "Starting Next.js dev server"

log_step_start "Waiting for Next.js dev server"
wait_for_service "localhost" "3000" "Next.js dev server"
log_step_end "Waiting for Next.js dev server"

log_step_start "Health check"
echo "[BUN] Performing health check..."
curl -fsS localhost:3000 >/dev/null
echo "[BUN] Health check passed"
log_step_end "Health check"

start_mini_services

echo "Next.js dev server is running in background (PID: $DEV_PID)."
echo "Use 'kill $DEV_PID' to stop it."
disown "$DEV_PID" 2>/dev/null || true
unset DEV_PID
