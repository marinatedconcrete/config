# Forgejo Runner components

Each subdirectory is an independent Kustomize component.
Select only the components that you need.
These components share one release-please package: `kustomize-forgejo-runner`.
The shared Git tag has the form `kustomize-forgejo-runner@v{version}`.
Release-please tracks only this directory for the shared release.

| Component                                                  | Purpose                                                              |
| ---------------------------------------------------------- | -------------------------------------------------------------------- |
| [base](base/README.md)                                     | The runner base. RBAC and image configuration for each job namespace |
| [operator](operator/README.md)                             | The Forgejo runner operator                                          |
| [worker-buildah](worker-buildah/README.md)                 | A `Worker` for image builds with Buildah                             |
| [worker-container](worker-container/README.md)             | A `Worker` for jobs that run in a container                          |
| [worker-container-sizes](worker-container-sizes/README.md) | Shared resource profiles for the container worker                    |
| [worker-docker](worker-docker/README.md)                   | A `Worker` for jobs that need a Docker daemon                        |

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

### Docker Worker with v0.10.0

If you use v0.8.1, complete the v0.9.0 upgrade below first.
The Docker Worker now lets workflows select an image with access to the privileged container and the Docker daemon.
Check that you trust the workflows with this access.

1. [Find an idle window](https://code.tswn.us/marinatedconcrete/forgejo-runner-operator/src/tag/v0.10.0/docs/usage.md#finding-an-idle-window).
2. Keep the current Docker Worker manifest in your overlay until step 6.
3. Apply the v0.10.0 Worker CRD before you update the operator to v0.10.0.
4. Update the base component and any separate connection manager image pins.
5. Verify that all connection managers for this Worker run v0.10.0.
6. Switch to the new Docker Worker component. Remove any patch that sets or deletes the `workflow` image.
7. Resume polling. Check one ordinary job without an image and one job with an explicit image.

Older managers ignore the fallback image.
See the [upstream instructions](https://code.tswn.us/marinatedconcrete/forgejo-runner-operator/src/tag/v0.10.0/docs/usage.md#optional-job-image-fallback).

### From v0.8.1 to v0.9.0

Follow this order when you move to v0.9.0 of the operator.
The [upstream instructions](https://code.tswn.us/marinatedconcrete/forgejo-runner-operator/src/tag/v0.9.0/README.md#upgrading-from-v0-8-1) give the detail for each step.
Later releases can add steps, so read the upstream notes for your target version.

The `operator` component holds the CRDs, the cluster RBAC, and the operator `Deployment`.
The `base` component and the worker parts, in each runner namespace, hold the namespace RBAC and the connection managers.
The `base` component also pins the connection manager image.
A sync of a runner namespace therefore rolls its managers.

1. Pause the queues that the operator serves.
   Let running jobs finish.
2. Check that v0.8.x finished the migration.
   A `Worker` must have no `<worker>-job-executor` `Pod`, and no legacy metrics `Service` or monitor.
   Check every `Worker`, also an unbound one and one with a pinned manager image.
   Stop if any of these remain.
   v0.9.0 does not clean them up.
3. Remove `spec.jobExecutor` and `spec.metrics` from each `Worker` in your overlays and in the cluster.
   Keep the metrics settings on the `Connection`.
   Remove `--job-executor-image` and `FORGEJO_RUNNER_OPERATOR_JOB_EXECUTOR_IMAGE` from your operator patches.
   The operator does not start with the removed flag.
4. Apply the CRDs and the RBAC.
   Do this before the operator and the managers run v0.9.0.
5. Sync the `operator` component and wait until the new operator is ready.
6. Sync each runner namespace, to roll the connection managers.
   Roll every manager, also one with a pinned image.
   Older managers can overwrite the new status fields until they exit.
7. Verify the result.
   Check the running manager images, and check for stranded assignments.
   Then open the queues.

The upstream notes list more checks for v0.9.0.
These cover the `workflow` container image in the `spec.podTemplate` of a `Worker`, and the `idleCapacity` setting.
See the [upstream instructions](https://code.tswn.us/marinatedconcrete/forgejo-runner-operator/src/tag/v0.9.0/README.md#upgrading-from-v0-8-1) and the section on [Connection status writers](https://code.tswn.us/marinatedconcrete/forgejo-runner-operator/src/tag/v0.9.0/README.md#upgrading-connection-status-writers).

Do not roll back after the managers write the new status.
Drain the jobs and finish the cleanup first.
