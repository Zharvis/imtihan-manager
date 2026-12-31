---
name: deploy-to-prod
description: Release main to production. Raises the version from what changed since the last tag, tags it and pushes.
argument-hint: "Optional: major"
disable-model-invocation: true
---

Dokploy deploys production when a `v*` tag is pushed. This releases `origin/main`, whatever branch is checked out. The user running this skill is the go-ahead to push the release commit and the tag.

## 1. Find the last release

```bash
git fetch origin main --tags
git tag --list 'v*' --merged origin/main --sort=-v:refname | head -1
```

That tag is the **last release**. If there is none, ask the user which commit and version production runs, and use those in its place.

## 2. Check that main is ready

Find the CI run for the exact commit `origin/main` points to:

```bash
gh run list --workflow ci.yml --commit "$(git rev-parse origin/main)"
```

Go on once it has succeeded. Wait for a run in progress, as long as its jobs are within the `timeout-minutes` in `ci.yml`. A run past that is stuck: cancel it with `gh run cancel`, rerun it with `gh run rerun`, which keeps the commit, and go on only once the rerun succeeds. If the run or its rerun failed, the rerun got stuck too, or there is no run, stop and tell the user, because Dokploy deploys a tag without waiting for CI.

## 3. Choose the version

Read every commit in `git log <last release>..origin/main` and the changed files in `git diff --stat <last release> origin/main`. Where a commit message leaves its effect unclear, read its diff. The highest rule that any change meets decides:

- **Major** (2.0.0): only when the user asks for it in this conversation. If a commit is marked as breaking and they haven't, stop before step 4, show them its `BREAKING CHANGE:` footer and ask which version they want.
- **Minor** (1.1.0): new or changed behavior that users notice.
- **Patch** (1.0.1): fixes, dependency updates and internal changes.
- **No release**: only docs, tests or CI changed. Tell the user there is nothing to deploy, and stop.

Raise it once from the last release's version, however many changes there are. Count from the last release, not from `package.json`.

## 4. Release

Work in a temporary worktree, so the user's branch and uncommitted changes stay as they are. Run this as one script, with the new version filled in:

```bash
set -euo pipefail
version=X.Y.Z
checked=<the origin/main commit from step 2>
dir=$(mktemp -d)
trap 'git worktree remove --force "$dir"' EXIT
git worktree add --detach "$dir" "$checked"
sed -i "s/^  \"version\": \".*\"/  \"version\": \"$version\"/" "$dir/package.json"
grep -q "^  \"version\": \"$version\"" "$dir/package.json"
if ! git -C "$dir" diff --quiet; then
  git -C "$dir" commit -m "chore: release v$version" -- package.json
fi
git -C "$dir" tag -a "v$version" -m "v$version"
git -C "$dir" push --atomic origin HEAD:refs/heads/main "refs/tags/v$version"
```

Add the usual attribution lines to the commit message, if you have any.

`--atomic` pushes both or neither. If the push is rejected because `main` moved on, delete the local tag with `git tag -d` and start again from step 1. Never force the push or move a tag that is already on `origin`: a broken release is fixed by a new one.

## 5. Report

Check that `git ls-remote origin refs/heads/main "refs/tags/v$version^{}"` shows the same commit twice. Then tell the user the old and new version, why it is a minor or patch, and what is in the release in a few lines. Say that the tag is pushed and Dokploy should now be deploying; you haven't seen the deployment itself. The app's footer shows the new version once it is live.
