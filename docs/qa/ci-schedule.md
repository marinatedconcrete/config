# QA for the CI schedule

## Scope

This page tells a CI reviewer which checks run on each event and which checks do not run.
A maintainer reads it before a change to `.github/workflows/`.
It names the queue depth of each group and each timeout.
The repository has no merge gate for most of these checks, so the page is the record that decides them.

The page does not replace the workflow files.
A change to a workflow changes this page in the same pull request only when it adds or removes a trigger, a group, or a timeout.

## Triggers

| Workflow                    | Events                     | Path filter | Concurrency group                 | Cancel |
| --------------------------- | -------------------------- | ----------- | --------------------------------- | ------ |
| `ci.yml` (Run checks)       | push                       | none        | none                              | no     |
| `coverage-gate.yml`         | push                       | none        | `coverage-badge` on the badge job | no     |
| `verify-image.yml`          | pull_request               | actions     | none                              | no     |
| `labeler.yml` (Path Policy) | pull_request               | none        | one group for each pull request   | no     |
| `semantic-commits.yml`      | pull_request               | none        | one group for each pull request   | yes    |
| `codegen-kube-vip.yml`      | push                       | kube-vip    | one group for each branch         | yes    |
| `nightly.yml`               | schedule, dispatch         | none        | one group for each branch         | no     |
| `pr-metrics.yml`            | schedule, dispatch         | none        | `pr-metrics`                      | no     |
| `release-please.yml`        | push to main, dispatch     | none        | `release-please-main`             | no     |
| `image-*.yml`               | push to main, pull_request | image       | one group for each pull request   | yes    |

`github.event_name` is not available in a top-level `concurrency` key.
A workflow that triggers on more than one event and needs a different group for each event sets its group on the job, not at the top level.

## Queue depth and runtime

- `release-please-main` keeps `cancel-in-progress: false` with `queue: max`.
  An active release must not stop.
- `coverage-badge` keeps `cancel-in-progress: false` with `queue: max`.
  A badge write for an older commit must not overwrite a badge write for a newer commit.
- The pull request groups in `labeler.yml` keep `cancel-in-progress: false` with `queue: max`.
  A run for an old head must not cancel the run for the current head.
- `nightly.yml` and `pr-metrics.yml` keep `cancel-in-progress: false`.
  These jobs send their findings through an issue or a comment. A canceled run loses them.
- No workflow sets `timeout-minutes`.
  The default is 360 minutes.
  The nightly component tests can run for more than one hour.

## Known gaps

- `ci.yml` starts a full run for each push and nothing cancels an older run.
  A force-push leaves two runs on the same branch.
- `verify-image.yml` starts a full run for each pull request update.
  A new commit on the same pull request leaves the older run active.
- `coverage-gate.yml` has no top-level group.
  Two pushes to the same branch start two gate runs.
  The badge job then queues the badge write.
- A check that a workflow does not trigger on never reports.
  A required check that is absent for an event blocks the merge.

## Validation

- `prettier --check docs/qa/ci-schedule.md` passes.
- `node --test kustomization/pod-security-check/pages-check.test.mjs` passes.
  The Pod Security reader does not read this page.
