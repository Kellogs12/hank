#!/usr/bin/env bash
# Weekly upstream sync: merge dx.bi's main into the upstream-sync branch, then open or update
# one issue saying what happened. DRY=1 prints the report and skips the push and the issue.
set -euo pipefail
UPSTREAM_URL=${UPSTREAM_URL:-https://github.com/notdxbi/dxbi-stremio.git}
REPO=${GITHUB_REPOSITORY:-Kellogs12/hank}
TITLE_PREFIX="Upstream dx.bi:"

git remote get-url upstream >/dev/null 2>&1 || git remote add upstream "$UPSTREAM_URL"
git fetch -q upstream main
base=$(git rev-parse HEAD)
n=$(git rev-list --count HEAD..upstream/main)
if [ "$n" = 0 ]; then echo "Up to date with upstream."; exit 0; fi

git checkout -q -B upstream-sync "$base"
if git merge -q --no-edit upstream/main >/dev/null 2>&1; then
  status=clean
else
  status=conflict
  files=$(git diff --name-only --diff-filter=U | sed 's/^/- `/; s/$/`/')
  git merge --abort
fi

local_steps='```bash
git fetch upstream
git checkout -b upstream-sync origin/main
git merge upstream/main
```'
if [ "$status" = clean ] && [ "${DRY:-}" != 1 ] && ! git push -q -f origin upstream-sync; then
  status=push-failed   # the Actions token can't push commits that change .github/workflows
fi

case $status in
  clean) body="$n new commits from \`notdxbi/dxbi-stremio\` merge cleanly into \`upstream-sync\`.

Open the PR (CI runs on it like any other): https://github.com/$REPO/compare/main...upstream-sync?expand=1" ;;
  conflict) body="$n new commits from \`notdxbi/dxbi-stremio\` conflict with \`main\` in:

$files

Merge them locally:

$local_steps" ;;
  push-failed) body="$n new commits from \`notdxbi/dxbi-stremio\` merge cleanly, but the workflow couldn't push them (they probably change a workflow file). Merge them locally:

$local_steps" ;;
esac
title="$TITLE_PREFIX $n new commits ($status)"
echo "$title"; echo "$body"
[ "${DRY:-}" = 1 ] && exit 0

existing=$(gh issue list --repo "$REPO" --state open --search "in:title \"$TITLE_PREFIX\"" --json number -q '.[0].number // empty')
if [ -n "$existing" ]; then
  gh issue edit "$existing" --repo "$REPO" --title "$title" --body "$body"
else
  gh issue create --repo "$REPO" --title "$title" --body "$body"
fi
