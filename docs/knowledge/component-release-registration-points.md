---
title: A component ships through four hand-edited registration points
type: reference
layer: project
state: approved
tags:
  [
    repo:marinatedconcrete/config,
    kustomization,
    release-please,
    renovate,
    coverage-gate,
  ]
source: release-please-config.json, renovate/marinatedconcrete.json, scripts/coverage-gate.mjs, docs/qa/kustomization-components.md, marinatedconcrete/config#1251, marinatedconcrete/config#1549
scope:
  paths: [kustomization/components/**, kustomization/tests/**]
  labels: [area/kustomization, area/release-tooling, area/renovate]
  lanes: []
---

A Kustomize component reaches consumers through four registration points. Each point is a separate file. No check compares the four lists with the component directory set.

1. `release-please-config.json` and `.release-please-manifest.json`. These files make the versioned package, such as `kustomize-<name>@vX.Y.Z`. A component with no entry here has no published tag. Consumers have no pinned way to get it.
2. A `groupList` entry in `renovate/marinatedconcrete.json`. This entry gives the tag one grouped Renovate pull request. Without the entry, each tag ref opens its own pull request.
3. A `kustomization-test` matrix entry in `.github/workflows/ci.yml`. The coverage gate enforces this entry. See `checkComponents` in `scripts/coverage-gate.mjs`.
4. A row in the "The components are:" table in `docs/qa/kustomization-components.md`. The `pages-check.mjs` check reads this table. It compares only the Pod Security level cell.

The release name comes from the component path. The package key is `kustomization/components/<name>`. The package name is `kustomize-<name>`. The Renovate `matchCurrentValue` is `kustomize-<name>@**`.

Two documented exceptions exist. `redis` is test-only. The maintainer declined a release package for it, in issue #1251. `gdp-coraltpu` has no release-please package and no Renovate group. The QA table row states this state.

The check coverage is partial. The coverage gate ties a component to a test directory and a ci.yml matrix entry. Nothing ties the component set to the release-please package set or the Renovate group set. A new component that misses one of these files fails no check. Issue #1549 (frigate) shows the manual wiring of all four points on a new component.

Thus, add a component by editing all four files, or by adding an allowlist entry with a stated reason when the coverage gate proposal in issue #1251 lands. Check the four points again after any rename or split of a component.
