# Plan: one required check for the Run checks workflow

Status: planning. This document records the plan and the decisions already taken.
It records no implementation. Two open pull requests carry overlapping code.

## Problem

The `Run checks` workflow (`.github/workflows/ci.yml`) starts on every push to
every branch. It has no path filter, no concurrency block, and no job timeout.
Every push runs:

- `build`: builds and pushes the devcontainer image.
- `check-format`, `lint`, and a matrix of component tests.

A documentation commit or a release commit runs the same checks as a code
change. This wastes runner time. It also delays the signal that a code change
needs. Issue #1075 records this cost. Issue #1179 records the missing
changed-paths gate. Issue #1171 records the same root cause on branch pushes.

The workflow also has no aggregate job. Branch protection can only list the
individual job names as required checks. Each matrix entry needs a separate
protection entry. A skipped or renamed job can then block a pull request with
no failing check to show.

## Maintainer direction on record

sdwilsh chose Option B on 2026-11-29 in #1075
([decision comment](https://github.com/marinatedconcrete/config/issues/1075#issuecomment-7259996084)):
one `ci-ok` aggregate job is the only required check. This plan follows that
choice. The 2026-12-09 scanner note in the same issue is a status update, not
a decision.

## Decisions taken by hive

- The plan targets the aggregate job design from Option B. Do not reopen the
  Option A versus B choice.
- The plan keeps the current job names as jobs. Only the protection rule
  changes. This keeps every existing check visible on a pull request.
- A skipped path-filtered check must count as a pass for `ci-ok`. The
  aggregate job runs with `if: always()` and fails if any needed job reports
  `failure` or `cancelled` in `needs.*.result`. A `skipped` result, which is
  how an intentional path skip shows up, is not a failure. `if: always()` is
  needed so the aggregate still runs, and still evaluates the results, when a
  dependency is cancelled: a cancelled component job can leave no failure
  result of its own.
- The plan adds `timeout-minutes` and a concurrency group as part of the
  workflow change. #1184 and #1171 cover these settings in code today. If
  those settings land first, the new change must not drop them.

## Existing work and order

Three pull requests carry overlapping ground. This plan does not replace any
of them.

1. PR #1181 (`ci/1179-changed-paths`, CHANGES_REQUESTED): adds the changed-paths
   gate and `.github/scripts/select-ci-checks.sh`. It changes `ci.yml`, so
   later edits to that file can conflict.
2. PR #1184 (`hive/1171-ci-throughput`, CHANGES_REQUESTED): adds concurrency
   limits, trigger scoping, and job timeouts. It also changes `ci.yml`.
3. PR #1409 (`ci: cancel superseded image checks...`): a separate overlap
   reduction for the image workflows.

Recommended landing order:

1. Land #1181 and #1184 first, or merge their changes into one workflow edit.
   Both are older, both carry CHANGES_REQUESTED reviews, and both touch
   `ci.yml` directly.
2. Add the `ci-ok` aggregate job on top of the landed result. The aggregate
   job reads the landed path-filtered results, so it must be written after
   them.
3. Switch branch protection to require only `ci-ok`. This step needs the
   repository admin.

The `ci-ok` change and the branch-protection switch are separate deliverables.
The workflow change can land while the switch waits for the admin.

## Branch protection switch (owner-only step)

The aggregate job has value only after the protection rule points at it. This
step needs a repository admin and is not an agent step. Run it after the
`ci-ok` job lands and one full `Run checks` run shows it green on `main`:

The full branch-protection `PUT` needs the whole protection body, not just a
list of contexts. A partial body can fail validation, and a replace can change
rules unrelated to the check list. Edit only the required-check contexts, by
endpoint per protection type:

For a classic protected branch, use the status check contexts endpoint, which
replaces only that list and leaves every other protection rule in place:

```
# read the current required checks
gh api repos/marinatedconcrete/config/branches/main/protection/required_status_checks

# set only the required check contexts, all other rules untouched
gh api -X PUT repos/marinatedconcrete/config/branches/main/protection/required_status_checks/contexts \
  -H "Accept: application/vnd.github+json" \
  -f 'contexts[]=ci-ok'
```

For a ruleset, edit the required status checks in the applicable ruleset
through the repository rulesets API. That endpoint takes
`parameters.required_status_checks` with one context object per check.

Read first, write second, and confirm afterward that unrelated protections
required pull request reviews, restrictions, or administrators are unchanged.

## Verification checklist

- [ ] `.github/workflows/ci.yml` defines a `ci-ok` job with `if: always()`
      that needs all other jobs and fails when any of them reports `failure`
      or `cancelled` in `needs.*.result`.
- [ ] A documentation-only push shows the component tests as skipped and
      `ci-ok` green.
- [ ] A change that breaks one component test shows that test red and
      `ci-ok` red.
- [ ] Cancelling a component job mid-run leaves `ci-ok` red and blocks the
      merge. Verify on a scratch pull request: a cancelled job can otherwise
      leave no failure result, and a required job skipped by GitHub's default
      dependency rule cannot block a merge.
- [ ] Branch protection on `main` lists `ci-ok` as the only required check.
- [ ] A pull request can merge with all path-filtered checks skipped only
      when `ci-ok` is green.

## Out of scope

- Changing which checks run per path. That is #1181's design.
- Image workflow checks. They stay path-filtered as today.
- New test suites. The existing `Run checks` result set is the input.
