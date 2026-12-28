# Branching and release model

FormMorpheus is kept by a small team: the owner and a co-owner merge, everyone else works from a fork. The model is a protected `main` that is always releasable, short-lived work branches, and pull requests that merge with a merge commit.

## The branches

```
main ──●──────────●──────────────●──────  protected, always releasable, tagged vX.Y.Z by formcompiler
        \        /  \            /
         fix/...      feat/...          work branches, short-lived, deleted after merge
```

| Branch | Role | Rules |
|---|---|---|
| `main` | The release branch | Protected. CI (`.github/workflows/ci.yml`) must pass. No force-push. The last commit of a release series is `chore(release): X.Y.Z`. |
| `feat/<topic>` | New capability | Branch from `main`, pull request back to `main`. |
| `fix/<topic>` | Bug fix | Branch from `main`, pull request back to `main`. |
| `docs/<topic>` | README, manual, wiki, HASHOUT logs only | Branch from `main`, pull request back to `main`. |
| `chore/<topic>` | Tooling, dependencies, CI | Branch from `main`, pull request back to `main`. |
| `compile_vX.Y.Z` | The record of what formcompiler built | Created or moved only by the owner's `formai-build`. Never pushed by hand. |

A branch may carry more than one release when the first one has not merged yet: the 0.87.1 and 0.88.0 releases travel together on `fix/fill-line-gaps`, each ending in its own `chore(release)` commit.

## Workflow

1. `git switch main && git pull`, then `git switch -c fix/<topic>`.
2. Commit in small steps. Conventional Commits, for example `fix(fill): a fill among Line-tool lines reaches its corners`. The author and committer of nodemode-ai's own work are `nodemode-ai <mackin@nodemode.ai>`; a contributor, and any chat or agent working for one, commits under the contributor's own name and GitHub email, and nobody else's commits are re-authored, re-signed, squashed or rebased. No emoji and no attribution trailers.
3. A contributor pushes to a fork and opens the pull request from it. For nodemode-ai's work, the owner's `fpush` (or `formpr`) signs the commits, pushes, opens the pull request and merges it when CI passes.
4. Pull requests merge with a merge commit. Never squash and never rebase-merge.

## Versions and tags

Semantic versions, written `v` then three numbers with dots (`v0.88.0`), never with underscores or hyphens inside the version. Patch for fixes, minor for new features, major for milestones. Every version site changes in the release commit; the list is on the wiki's Releasing page and in `.claude/skills/formmorpheus/sub-skills/releasing/SUB-SKILL.md`. Tags belong to `main` only and are set by formcompiler at the commit it built.

## Releases

FormMorpheus builds nothing for release in this repository. After the release commit lands on `main`, the owner runs `formai-build`, which creates or moves `compile_vX.Y.Z` to main's head. formcompiler (nodemode-dev/formcompiler) waits for `ci.yml` on that commit, builds macOS, Windows and Linux, tries the experimental Android extra, and drafts the release `formmorpheus-vX.Y.Z` on its release page for the owner to publish.

## Wiki

Edit pages in `.docs/wiki/`, never in the GitHub wiki UI. `.github/workflows/wiki.yml` publishes the folder when it changes on `main`. The GitHub wiki must have one page created by hand once before the first publish.

## GitHub protection settings

Set once under Settings, Branches, for `main`: require a pull request before merging, require one approval, require the `ci` checks, block force pushes and block deletions. Code owners are in `.github/CODEOWNERS`.
