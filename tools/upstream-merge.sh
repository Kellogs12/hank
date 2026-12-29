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
```

Changes to `dxbi.plugin.js` go into its parts in `plugin/`, then `node tools/bundle-theme.mjs` builds it. Merge the PR with a merge commit: a squash makes the same commits come back next week.'
# The branch isn't replaced when it has someone's own commits on it (a CI fix, a resolved conflict)
me=$(git var GIT_COMMITTER_IDENT 2>/dev/null | sed 's/.*<\(.*\)>.*/\1/' || true)
if [ "$status" = clean ] && git fetch -q origin "+refs/heads/upstream-sync:refs/remotes/origin/upstream-sync" 2>/dev/null &&
   git log --format=%ce origin/upstream-sync --not "$base" upstream/main | grep -qvxF "$me"; then
  status=kept
fi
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
  kept) body="$n new commits from \`notdxbi/dxbi-stremio\` merge cleanly, but \`upstream-sync\` has commits of its own, so it wasn't replaced. Merge them into it locally:

\`\`\`bash
git fetch upstream
git checkout upstream-sync && git pull
git merge upstream/main
\`\`\`" ;;
  push-failed) body="$n new commits from \`notdxbi/dxbi-stremio\` merge cleanly, but the workflow couldn't push them (they probably change a workflow file). Merge them locally:

$local_steps" ;;
esac
title="$TITLE_PREFIX $n new commits ($status)"
echo "$title"; echo "$body"
[ "${DRY:-}" = 1 ] && exit 0

# Issues are turned off on this repo: gh issue fails then, so the report goes on the run's page
if [ "$(gh api "repos/$REPO" --jq .has_issues)" != true ]; then { echo "## $title"; echo "$body"; } >> "${GITHUB_STEP_SUMMARY:-/dev/stdout}"; echo "::warning::$title"
  # with no issue to open, only a red run tells anyone that the merge needs them
  [ "$status" = clean ]; exit
fi
existing=$(gh issue list --repo "$REPO" --state open --search "in:title \"$TITLE_PREFIX\"" --json number -q '.[0].number // empty')
if [ -n "$existing" ]; then
  gh issue edit "$existing" --repo "$REPO" --title "$title" --body "$body"
else
  gh issue create --repo "$REPO" --title "$title" --body "$body"
fi
