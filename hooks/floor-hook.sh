#!/bin/sh
# Lets the office page answer a Claude Code session. Installed by `node server/connect.mjs --yes`.
#
#   floor-hook.sh permission   prints the decision made on the page, or nothing at all
#   floor-hook.sh stop         waits after a turn; exit 2 hands the page's message to Claude and wakes it
#
# It runs for every session on this Mac, so it asks first whether the session is one of the office's, and
# sends nothing but the session id until the answer is yes. Every problem ends in a quiet exit 0: no decision.

state=${FLOOR_STATE:-$(dirname "$0")/../.state}
[ -r "$state/port" ] && [ -r "$state/hook-header" ] || exit 0
read -r port < "$state/port"
case $port in '' | *[!0-9]*) exit 0 ;; esac

input=$(cat)
# The first match is the hook's own field: inside other text the quotes would be escaped.
session=$(printf '%s' "$input" | grep -o '"session_id" *: *"[0-9A-Za-z_-]*"' | head -n 1 | sed 's/.*"\(.*\)"$/\1/')
[ -n "$session" ] || exit 0

# Only ever called in a subshell, which exec turns into curl itself, so one kill is enough to stop it.
# The token is read from a file and never shows up in the process list. -q ignores ~/.curlrc.
ask() { exec /usr/bin/curl -q -sf --noproxy '*' --connect-timeout 1 -H "@$state/hook-header" "$@" 2>/dev/null; }

[ "$(ask --max-time 3 "http://127.0.0.1:$port/hook/mine?session=$session")" = yes ] || exit 0

# curl runs in the background so that stopping this script also stops it, which is how the server
# learns that the question was answered in the app. The trap comes first: a stop can arrive at any moment.
wait_for() {
  trap 'kill $! 2>/dev/null; exit 0' TERM INT HUP
  printf '%s' "$input" | ask --max-time 86000 -H 'content-type: application/json' --data-binary @- "http://127.0.0.1:$port/hook/$1" &
  wait $!
}

case $1 in
  permission) wait_for permission ;;
  stop) wait_for stop >&2 && exit 2 ;;
esac
exit 0
