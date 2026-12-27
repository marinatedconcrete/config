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
2. A `packageRules` entry in `renovate/marinatedconcrete.json`. This entry sets `groupName`, `groupSlug`, and `matchCurrentValue`, for example `kustomize-<name>@**`, together with `matchPackageNames: ["marinatedconcrete/config"]`. It gives the tag one grouped Renovate pull request. Without the entry, each tag ref opens its own pull request.
3. A `kustomization-test` matrix entry in `.github/workflows/ci.yml`. The coverage gate enforces this entry. See `checkComponents` in `scripts/coverage-gate.mjs`.
4. A row in the "The components are:" table in `docs/qa/kustomization-components.md`. The `pages-check.mjs` check reads this table. It compares only the Pod Security level cell.

The release name comes from the component path. The package key is `kustomization/components/<name>`. The package name is `kustomize-<name>`. The Renovate `matchCurrentValue` is `kustomize-<name>@**`.

The release package is the parent component directory, not every subcomponent. Several components share one release package and one Renovate rule. `forgejo-runner` has the subcomponents `base`, `operator`, and `worker-buildah`, `worker-container`, and `worker-docker`. Each subcomponent has its own ci.yml matrix entry, but all of them live under the `kustomization/components/forgejo-runner` package, which ships as `kustomize-forgejo-runner` and matches the `marinatedconcrete Forgejo Runner Kustomize Components` Renovate rule. The five Pod Security components, `audit-warn-baseline`, `audit-warn-restricted`, `enforce-baseline`, `enforce-restricted`, and `enforce-privileged`, follow the same shape: five matrix entries, one `kustomization/components/pod-security` package, and one Renovate rule. When a new subcomponent belongs to an existing component family, reuse the parent package and its Renovate rule. Do not add a package key or a `packageRules` entry for the subcomponent. Do add the ci.yml matrix entry, so the path `kustomization/components/<parent>/<subcomponent>` resolves to its own test directory. A check that compares component paths one-to-one with package keys reports false missing-package errors for these families.

Two documented exceptions exist. `redis` is test-only. The maintainer declined a release package for it, in issue #1251. `gdp-coraltpu` has no release-please package and no Renovate group. The QA table row gives `none` in both columns.

The check coverage is partial. The coverage gate ties a component to a test directory and a ci.yml matrix entry. Nothing ties the component set to the release-please package set or the Renovate group set. A new component that misses one of the two files fails no check. A new component that misses its matrix entry fails the `coverage-gate` check, and the check prints the missing entry name. Issue #1549 (frigate) shows the manual wiring of all four points on a new component.

Thus, add a component by editing all four files, or by adding an allowlist entry with a stated reason when the coverage gate proposal in issue #1251 lands. Check the four points again after any rename or split of a component.
