---
title: Only some commit types make a Release Please release
type: reference
layer: project
state: approved
tags: [repo:marinatedconcrete/config, release-please, commits, pr-convention]
source: release-please-config.json, Release Please 17.6.0 changelog code, marinatedconcrete/config#1108, marinatedconcrete/config#1176
scope:
  paths: [actions/**, ansible/**, images/**, kustomization/**, renovate/**]
  labels: [area/release-tooling]
  lanes: []
---

A commit makes a release of a package when both of these conditions are true:

- The commit changes a file in the package path. `packages` in `release-please-config.json` lists the paths.
- The commit type is in `changelog-sections` in `release-please-config.json`, and its entry is visible. An entry with `hidden: true` is listed but makes no release on its own.

The types in `changelog-sections` are `style`, `feat`, `fix`, `docs`, `build`, and `chore`. The entry for `style` has `hidden: true`. The other five entries are visible. The title check also accepts `test`, `refactor`, `ci`, `perf`, and `revert`. These five types are not in `changelog-sections`, so a commit of one of them does not make a release. Their change goes out with the next release of the package.

A hidden section does not make a release. A `style` commit that stands alone, or beside only the five types above, adds no line to the release notes. Release Please then skips the release, and the version does not change. A `style` commit makes a release pull request only when the package also has a commit that writes a visible section. That release pull request has no Formatting section.

Two exceptions make a release with any type: a breaking change (`!` or a `BREAKING CHANGE:` footer), and a `Release-As:` footer. A breaking `style` commit also writes a Formatting section to its notes. A `Release-As:` commit of the five types above writes a section with the name of its type, such as `test`.

Thus a `docs` change to a component `README.md` makes a release of that component.

One squash commit makes a release of each package that it touches. The `chore` commit of #1108 touched five packages, and Release Please opened five release pull requests (#1109 to #1113).

A breaking change in the squash commit makes a major release of each of these packages. See [breaking-change-reaches-every-touched-package.md](breaking-change-reaches-every-touched-package.md).

If one part of a change must not make a release, put that part in its own pull request with a type that makes no release. #1176 is a `refactor` that was split out of a `feat(ci)` pull request. Without the split, the `feat` commit would have made a minor release of `image-release-notes` with a wrong note.

For the rules about type, scope, and the squash commit body, see [the review prompt](../../.github/prompts/review.md). For release pull requests, see [the Release Please skill](../../skills/release-please-pr.md).
