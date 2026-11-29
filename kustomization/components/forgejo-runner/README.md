# Forgejo Runner components

Each subdirectory is an independent Kustomize component.
Select only the components that you need.
These components share one release-please package: `kustomize-forgejo-runner`.
The shared Git tag has the form `kustomize-forgejo-runner@v{version}`.
Release-please tracks only this directory for the shared release.

| Component                                      | Purpose                                                              |
| ---------------------------------------------- | -------------------------------------------------------------------- |
| [base](base/README.md)                         | The runner base. RBAC and image configuration for each job namespace |
| [operator](operator/README.md)                 | The Forgejo runner operator                                          |
| [worker-buildah](worker-buildah/README.md)     | A `Worker` for image builds with Buildah                             |
| [worker-container](worker-container/README.md) | A `Worker` for jobs that run in a container                          |
| [worker-docker](worker-docker/README.md)       | A `Worker` for jobs that need a Docker daemon                        |

## Requirements

The [`priorityclass` package](../priorityclass/README.md) provides the `PriorityClass` resources that these parts use.
The operator uses `application-infra`.
The worker parts use `continuous-integration`.
A `PriorityClass` is cluster-scoped, so include the `priorityclass` package once for each cluster.

## Usage

Replace `{version}` with a released package version.
Use the same package version for each selected component.
Do not select the parent directory as a component.

```yaml
components:
  - https://github.com/marinatedconcrete/config/kustomization/components/forgejo-runner/base?ref=kustomize-forgejo-runner@v{version}
  - https://github.com/marinatedconcrete/config/kustomization/components/forgejo-runner/worker-container?ref=kustomize-forgejo-runner@v{version}
```

The worker parts read the site `ConfigMap`.
See the [base](base/README.md) for its format.

## Upgrade

Sync the runner namespaces, which hold the connection managers, before or with the operator.
The new operator does not make the job executor `Pod` again, and an old connection manager needs it.

A connection manager of v0.8.0 removes the job executor `Pod` of each `Worker` that it serves.
A connection manager of v0.7.0 still needs that `Pod`.
Thus managers of the two versions must never serve the same `Worker`, also for a short time during the rollout.
A sync of the namespace does not make that true, because the managers do not restart at the same time.
If two `Connection` objects share a `Worker`, give each `Connection` its own `Worker` before the upgrade.
See the [migration notes of the operator](https://code.tswn.us/marinatedconcrete/forgejo-runner-operator/pulls/299).
