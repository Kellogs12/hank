#!/usr/bin/env bash
# Checks upstream-merge.sh's three outcomes against throwaway repos: up to date, clean, conflict.
set -euo pipefail
script=$(cd "$(dirname "$0")" && pwd)/upstream-merge.sh
t=$(mktemp -d); trap 'rm -rf "$t"' EXIT
g() { git -c user.name=t -c user.email=t@t -c init.defaultBranch=main "$@"; }
export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@t GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@t

g init -q "$t/up" && echo a > "$t/up/f" && g -C "$t/up" add f && g -C "$t/up" commit -qm base
g clone -q "$t/up" "$t/fork" && g -C "$t/fork" remote rename origin upstream
run() { (cd "$t/fork" && DRY=1 UPSTREAM_URL="$t/up" bash "$script"); }
expect() { out=$(run); grep -q "$1" <<<"$out" || { echo "FAIL: wanted '$1', got:"; echo "$out"; exit 1; }; git -C "$t/fork" checkout -q main; }

expect "Up to date"
echo b > "$t/up/g" && g -C "$t/up" add g && g -C "$t/up" commit -qm new
expect "1 new commits (clean)"
echo fork > "$t/fork/f" && g -C "$t/fork" commit -qam fork
echo up > "$t/up/f" && g -C "$t/up" commit -qam up
expect "2 new commits (conflict)"
grep -q '`f`' <<<"$out" || { echo "FAIL: conflicted file not listed"; exit 1; }
echo "upstream-merge: OK"
