#!/usr/bin/env bash
# Checks upstream-merge.sh's three outcomes against throwaway repos: up to date, clean, conflict.
set -euo pipefail
script=$(cd "$(dirname "$0")" && pwd)/upstream-merge.sh
t=$(mktemp -d); trap 'rm -rf "$t"' EXIT
g() { git -c user.name=t -c user.email=t@t -c init.defaultBranch=main "$@"; }
export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@t GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@t

g init -q "$t/up" && echo a > "$t/up/f" && g -C "$t/up" add f && g -C "$t/up" commit -qm base
g clone -q "$t/up" "$t/fork" && g -C "$t/fork" remote rename origin upstream
run() { (cd "$t/fork" && DRY=1 UPSTREAM_URL="$t/up" bash ${TRACE:+-x} "$script" 2>&1); }
expect() { out=$(run); grep -q "$1" <<<"$out" || { echo "FAIL: wanted '$1', got:"; echo "$out"; exit 1; }; git -C "$t/fork" checkout -q main; }

expect "Up to date"
echo b > "$t/up/g" && g -C "$t/up" add g && g -C "$t/up" commit -qm new
expect "1 new commits (clean)"
# someone's fix on the pushed branch isn't overwritten the next week
g init -q --bare "$t/origin.git" && g -C "$t/fork" remote add origin "$t/origin.git"
g -C "$t/fork" checkout -q -B upstream-sync main && echo fix > "$t/fork/h" && g -C "$t/fork" add h &&
  GIT_COMMITTER_EMAIL=me@x g -C "$t/fork" commit -qm fix && g -C "$t/fork" push -q origin upstream-sync && g -C "$t/fork" checkout -q main
expect "1 new commits (kept)"
g -C "$t/fork" push -q origin --delete upstream-sync && g -C "$t/fork" branch -q -D upstream-sync
g -C "$t/fork" update-ref -d refs/remotes/origin/upstream-sync
echo fork > "$t/fork/f" && g -C "$t/fork" commit -qam fork
echo up > "$t/up/f" && g -C "$t/up" commit -qam up
expect "2 new commits (conflict)"
grep -q '`f`' <<<"$out" || { echo "FAIL: conflicted file not listed"; exit 1; }
# with issues off, a conflict fails the run
mkdir "$t/bin" && printf '#!/bin/sh\necho false\n' > "$t/bin/gh" && chmod +x "$t/bin/gh"
if (cd "$t/fork" && PATH="$t/bin:$PATH" UPSTREAM_URL="$t/up" GITHUB_STEP_SUMMARY=/dev/null bash "$script" >/dev/null 2>&1); then echo "FAIL: a conflict with issues off passed"; exit 1; fi
g -C "$t/fork" checkout -q main && g -C "$t/fork" reset -q --hard upstream/main && echo c > "$t/up/c" && g -C "$t/up" add c && g -C "$t/up" commit -qm c
(cd "$t/fork" && PATH="$t/bin:$PATH" UPSTREAM_URL="$t/up" GITHUB_STEP_SUMMARY=/dev/null bash "$script" >/dev/null 2>&1) || { echo "FAIL: a clean merge with issues off failed"; exit 1; }
echo "upstream-merge: OK"
