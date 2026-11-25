#!/usr/bin/env bash
# Curl matrix for DELETE /api/comments/:id (Task 3): anonymous 401, author 204, other user 403, moderator 204.
# Needs the API (default :3000, or API=http://localhost:8080) and the seeded moderator.
# Usage: bash scripts/curl-matrix.sh (reads SEED_MODERATOR_PASSWORD from the repo's .env if present)
env_file="$(dirname "$0")/../.env"
[ -f "$env_file" ] && { set -a; . "$env_file"; set +a; }
API=${API:-http://localhost:3000}
MOD_PW=${SEED_MODERATOR_PASSWORD:?set SEED_MODERATOR_PASSWORD}
json='content-type: application/json'
PW='correct horse battery staple'

# Logs in and prints "sid=…". The cookie is passed as a header because curl does not send
# a Secure cookie (NODE_ENV=production in the Docker image) back over plain http.
login() {
  curl -s -o /dev/null -D - -X POST "$API/api/auth/login" -H "$json" \
    -d "{\"email\":\"$1\",\"password\":\"$2\"}" | tr -d '\r' | sed -nE 's/^set-cookie: (sid=[^;]+).*/\1/ip'
}

for who in author other; do
  curl -s -o /dev/null -X POST "$API/api/auth/register" -H "$json" \
    -d "{\"email\":\"$who@example.org\",\"password\":\"$PW\"}"
done
author=$(login author@example.org "$PW")
other=$(login other@example.org "$PW")
mod=$(login moderator@bears.example "$MOD_PW")

new_comment() {
  curl -s -H "cookie: $author" -X POST "$API/api/bears/ursus-arctos/comments" -H "$json" -d '{"text":"matrix"}' |
    sed -E 's/.*"id":"([^"]+)".*/\1/'
}
c1=$(new_comment); c2=$(new_comment); c3=$(new_comment); c4=$(new_comment)

status() { curl -s -o /dev/null -w '%{http_code}' -X DELETE "$API/api/comments/$1" ${2:+-H "cookie: $2"}; }
echo "anonymous  → $(status "$c1")"
echo "author     → $(status "$c2" "$author")"
echo "other user → $(status "$c3" "$other")"
echo "moderator  → $(status "$c4" "$mod")"
