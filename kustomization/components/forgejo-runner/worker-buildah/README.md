# Forgejo Runner Worker Buildah Component

[![Pod Security Standard: Privileged](https://img.shields.io/badge/pod_security_standard-privileged-red?style=for-the-badge&logo=kubernetes&logoColor=%23326CE5)](https://kubernetes.io/docs/concepts/security/pod-security-standards/)
[![Priority Class](https://img.shields.io/badge/dynamic/yaml?style=for-the-badge&label=priorityclass&url=https%3A%2F%2Fgithub.com%2Fmarinatedconcrete%2Fconfig%2Fraw%2Frefs%2Fheads%2Fmain%2Fkustomization%2Fcomponents%2Fforgejo-runner%2Fworker-buildah%2Fworker.yml&query=%24.spec.podTemplate.spec.priorityClassName)](https://github.com/marinatedconcrete/config/tree/main/kustomization/components/priorityclass)

This component adds the `Worker` named `buildah`.
It runs Forgejo jobs that build container images with [buildah](https://buildah.io/).
The job container runs the [`buildah-action-runner`](https://github.com/marinatedconcrete/config/tree/main/images/buildah-action-runner) image.

The job runs untrusted code, so this worker has a narrow design.
The `Pod` has no Kata isolation and no `privileged: true`.
It runs as root with `hostUsers: false`.
Kubernetes maps UID 0 in the `Pod` to an unprivileged UID on the node.
This isolation is sufficient for buildah, and a Kata virtual machine makes builds slower.
The container drops all capabilities and adds the set that buildah needs.
The set includes `SYS_ADMIN` and `SYS_CHROOT`.
`SYS_ADMIN` in a user namespace is a known source of kernel bugs.
This is a risk that you accept when you use the component.
The manifest explains each capability.

The worker needs the `privileged` Pod Security level, because of the capabilities.
The level has no setting for each worker.
The `enforce-privileged` component sets it on the `Namespace`.

The `Pod` has no `/dev/fuse`, so the storage driver is `overlay` in the kernel.
`storage-override.conf` from the runner base sets it.
The graph root is a generic ephemeral volume of 100 GiB.
The `Pod` requests 1 CPU and has no CPU limit, so a build can use each free core.
A larger request can keep jobs `Pending` on a busy cluster, because the `continuous-integration` class does not preempt other `Pod` objects.
`maxCapacity` is `2`, which limits how many jobs try to schedule at the same time.

The component sets these values.
Do not patch them.

| Field                | Value                    |
| -------------------- | ------------------------ |
| `priorityClassName`  | `continuous-integration` |
| `dnsPolicy`          | `None`                   |
| `serviceAccountName` | `forgejo-job`            |

# Requirements

- The runner operator, `forgejo-runner/operator`, in the namespace `forgejo-runner-operator`.
- The runner base, `forgejo-runner/base`, in the same overlay. It adds the RBAC and the image configuration that this component needs.
- A `ServiceAccount` named `forgejo-job` in the namespace.
- The `PriorityClass` `continuous-integration`. The `Pod` objects use it. The [`priorityclass` package](../../priorityclass/README.md) adds it once for the cluster.
- A resolver for the job `Pod` objects. Its address is the `dnsServer` value of the site `ConfigMap`.
  The `Pod` objects have no search domains and no `ndots` option.
- A `StorageClass` for the scratch volume. See `scratchStorageClassName` below.
  The class must support `ReadWriteOnce` and give 100 GiB.
  Use a class that deletes the volume with the `Pod` and keeps one replica.
- The nodes support user namespaces for `Pod` objects (`hostUsers: false`).
  The file system of the graph root supports idmapped mounts.

# Site ConfigMap

The overlay must provide the `ConfigMap` `forgejo-runner-site`.
See the runner base for its format.
This component reads two keys.
The build fails with the message `nothing selected` when a key is missing.

| Key                       | Meaning                                                                           |
| ------------------------- | --------------------------------------------------------------------------------- |
| `dnsServer`               | The IP address of the resolver for job `Pod` objects. It is the only name server. |
| `scratchStorageClassName` | The `StorageClass` of the scratch volume.                                         |

See the runner base for why a site sets these keys.

# Examples

Replace `{version}` with the version of the `kustomize-forgejo-runner` package that you want to use.
Replace `{pod-security-version}` with the version of the `kustomize-pod-security` package.

## Component

```yaml
---
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization

components:
  - https://github.com/marinatedconcrete/config/kustomization/components/forgejo-runner/base?ref=kustomize-forgejo-runner@v{version}
  - https://github.com/marinatedconcrete/config/kustomization/components/forgejo-runner/worker-buildah?ref=kustomize-forgejo-runner@v{version}
  - https://github.com/marinatedconcrete/config/kustomization/components/pod-security/enforce-privileged?ref=kustomize-pod-security@v{pod-security-version}
namespace: forgejo-runners-privileged
resources:
  - connection.yml
  - namespace.yml
  - serviceaccount.yml
  - site.yml
```

See the runner base for `connection.yml`, `serviceaccount.yml`, and `site.yml`.
Name the worker `buildah` in the `workerRef` of the `Connection`.
The `enforce-privileged` component sets the Pod Security labels of the `Namespace`.
See the [Pod Security components](../../pod-security/README.md).
