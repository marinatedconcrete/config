---
title: Only some commit types make a Release Please release
type: reference
layer: project
state: approved
tags: [repo:marinatedconcrete/config, release-please, commits, pr-convention]
source: release-please-config.json, release-please 17.11.2 changelog code, marinatedconcrete/config#1108, marinatedconcrete/config#1176
scope:
  paths: [actions/**, ansible/**, images/**, kustomization/**, renovate/**]
  labels: [area/release-tooling]
  lanes: []
---

A commit makes a release of a package when both of these conditions are true:

- The commit changes a file in the package path. `packages` in `release-please-config.json` lists the paths.
- The commit type has a visible section in `changelog-sections` in `release-please-config.json`. An entry with `hidden: true` is listed but its section is not visible.

A breaking commit makes a release of the package when the commit changes a file in the package path, whatever its type. Its type may be in `changelog-sections` or outside it, and its section may be visible, hidden, or absent. This is the exception to the two conditions above, so a later paragraph covers it.

The types in `changelog-sections` are `style`, `feat`, `fix`, `docs`, `build`, and `chore`. The entry for `style` has `hidden: true`, so its section, Formatting, is not visible. The other five entries are visible, but they write only four section names: Features, Bug Fixes, Documentation Updates, and Other Changes. Both `build` and `chore` write Other Changes. The title check also accepts `test`, `refactor`, `ci`, `perf`, and `revert`. These five types are not in `changelog-sections`, so a nonbreaking commit of one of them does not make a release. Their change goes out with the next release of the package.

For a commit that is not breaking, a visible section in the package is what starts a release. A `style` commit adds no visible line to the release notes. A package whose commits are all `style`, or `style` beside the five types above, has no visible section, so Release Please skips the release and the version does not change. A `style` commit makes a release pull request only when another commit in the package writes a visible section. That release pull request has no Formatting section.

A breaking commit is the exception for every type. A commit with `!` or a `BREAKING CHANGE:` footer makes a release on its own, even when its type has no visible section. A breaking commit outside `changelog-sections` writes a section named after its type, such as refactor or test. A breaking `style` commit writes a Formatting section next to the BREAKING CHANGES section, and a breaking `feat`, `fix`, `docs`, `build`, or `chore` commit writes its visible section next to BREAKING CHANGES. A probe on release-please 17.11.2 with this `changelog-sections` confirms each case: one breaking commit of `refactor`, `test`, `ci`, `perf`, `revert`, `style`, `feat`, `fix`, `docs`, `build`, or `chore` returns a major release pull request with a BREAKING CHANGES section. The test `formatting alone does not create a release pull request` in `.github/release/release-config.test.mjs` does not cover these cases. It passes one nonbreaking `style` commit, a `docs` commit, and `style` beside `fix`, so it shows only that a nonbreaking `style` commit alone makes no release.

A `Release-As:` footer forces the stated version and opens a release pull request even when the package has no visible section. The commit that carries the footer appears in the notes under the name of its section: Formatting for a `style` commit, or the type name itself, such as `test`, for a type outside `changelog-sections`. The other visible sections of the package appear as usual.

Thus a `docs` change to a component `README.md` makes a release of that component.

One squash commit makes a release of each package that it touches. The `chore` commit of #1108 touched five packages, and Release Please opened five release pull requests (#1109 to #1113).

A breaking change in the squash commit makes a major release of each of these packages. See [breaking-change-reaches-every-touched-package.md](breaking-change-reaches-every-touched-package.md).

If one part of a change must not make a release, put that part in its own pull request with a type that makes no release. #1176 is a `refactor` that was split out of a `feat(ci)` pull request. Without the split, the `feat` commit would have made a minor release of `image-release-notes` with a wrong note.

For the rules about type, scope, and the squash commit body, see [the review prompt](../../.github/prompts/review.md). For release pull requests, see [the Release Please skill](../../skills/release-please-pr.md).
