---
title: A breaking change in a squash commit reaches each package that the commit touches
type: gotcha
layer: project
state: approved
tags: [repo:marinatedconcrete/config, release-please, commits, pr-convention]
source: release-please src/util/commit-exclude.ts, marinatedconcrete/config#1216, marinatedconcrete/config#1113, marinatedconcrete/config#1110
scope:
  paths: [actions/**, ansible/**, images/**, kustomization/**, renovate/**]
  labels: [area/release-tooling]
  lanes: []
---

Release Please gives the full commit message to each package that a squash commit touches.
A `!` or a `BREAKING CHANGE:` footer makes a major release of each of these packages, also when the commit changes only a `README.md` in a package.

#1216 was a breaking change to the `minikube_test` role in `ansible/`.
It also added a `# Requirements` section to six component READMEs.
Release Please proposed a major release for each of the six components, for example `kustomize-kube-vip` 6.0.0 in #1110.

`exclude-paths` in `release-please-config.json` does not prevent this.
It matches directories only, with the prefix `<path>/`, so it cannot match one file.
It skips a commit only when each file that the commit changes in the package is in an excluded directory.
A component `README.md` is at the top of the component directory.
To exclude it, you must exclude that directory, which is the whole package.
Then Release Please skips every commit to the component, also each code fix.

## Prevent it

Put a breaking change in a pull request that changes only the package that breaks.
Put the changes to other packages, for example README updates, in a separate pull request with a type such as `docs`.

## Recover after the merge

1. Merge the release pull request of the package that really breaks.
   Wait until its release is published and the Release Please run is complete.
2. Add a commit override at the end of the description of the merged pull request:

   ```text
   BEGIN_COMMIT_OVERRIDE
   docs: name the required components in the component READMEs
   END_COMMIT_OVERRIDE
   ```

   Release Please reads the override on each run and uses it for every package that the commit touched.
   The package from step 1 already has its release, so the override does not change it.

3. Run the Release Please workflow with no `release_pr` input.
   Check that each release pull request shows the correct version and has no `BREAKING CHANGES` section.
4. Keep the override in the description until each of these release pull requests is merged.

If you add the override before step 1, the package that really breaks also loses its major release and its breaking note.
