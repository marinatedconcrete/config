---
title: A workflow job that writes shared state queues its runs and writes only for the head of main
type: pattern
layer: project
state: approved
tags: [repo:marinatedconcrete/config, github-actions, concurrency, release]
source: GitHub workflow syntax for concurrency, reviews on marinatedconcrete/config#1004 and marinatedconcrete/config#1160
scope:
  paths: [.github/workflows/**, scripts/publish-badge.sh, .github/release/**]
  labels: [area/ci, area/release-tooling]
  lanes: []
---

A job that writes shared state, such as a tag, a release, a label, or a branch, must not lose a run. Give it this concurrency block:

```yaml
concurrency:
  group: <a name that is the same for each trigger>
  cancel-in-progress: false
  queue: max
```

- `cancel-in-progress: false` stops a new run from canceling an active write.
- `queue: max` keeps up to 100 pending runs.
  The default, `queue: single`, keeps one pending run and cancels the other pending runs.
  GitHub rejects `queue: max` together with `cancel-in-progress: true`.
- Do not put `github.event_name` in the group.
  With the event name in the group, a scheduled run and a manual run on `main` get separate groups, so those two runs can write at the same time (review on #1004).

A workflow that also runs a cancellable pull request check is different.
A pull request run of such a workflow skips the release jobs, so it writes no shared state.
It also builds its own candidate locally and does not push it.
A newer pull request run thus does not need an image from the older run, and the workflow may cancel the older pull request run.
Such a workflow puts concurrency at the workflow level:

- Each release event maps to one group that is free of `github.event_name`, so a schedule run and a manual run on `main` queue.
- A pull request run gets a group from its event and ref, and a newer pull request run cancels the older one.

Such a workflow omits `queue: max`, so it keeps only one pending run.
The fixed group keeps one release active.
`cancel-in-progress: false` protects the active release only.
A third release then replaces the pending release, and this replacement is the intended result.

`.github/workflows/image-devcontainer-base.yml` shows this shape.
Its `version`, `sign`, and `release` jobs run only for a schedule or dispatch run on `main`.
A pull request run of this workflow builds a `candidate-` image and loads it locally with `push: false`.
The push step requires `needs.version.result == 'success'`, and a pull request run skips the `version` job.

The queue does not check the commit of a run. For example, a rerun of an old run can write old data. Thus a publisher also writes only while its run is for the head of `main`. `scripts/publish-badge.sh` shows the pattern:

1. Read the ref of the target branch.
2. Read the head of `main`. If the head is not the commit of the run, stop and write nothing.
3. Put all changes in one commit.
4. Move the branch ref with a fast-forward update (`force=false`). If a different process moved the ref after step 1, the update fails.

For the concurrency rule of the release runs, see [release tooling](../qa/release-tooling.md).
