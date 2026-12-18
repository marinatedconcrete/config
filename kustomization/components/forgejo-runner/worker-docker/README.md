# Forgejo Runner Worker Docker Component

[![Pod Security Standard: Privileged](https://img.shields.io/badge/pod_security_standard-privileged-red?style=for-the-badge&logo=kubernetes&logoColor=%23326CE5)](https://kubernetes.io/docs/concepts/security/pod-security-standards/)
[![Priority Class](https://img.shields.io/badge/dynamic/yaml?style=for-the-badge&label=priorityclass&url=https%3A%2F%2Fgithub.com%2Fmarinatedconcrete%2Fconfig%2Fraw%2Frefs%2Fheads%2Fmain%2Fkustomization%2Fcomponents%2Fforgejo-runner%2Fworker-docker%2Fworker.yml&query=%24.spec.podTemplate.spec.priorityClassName)](https://github.com/marinatedconcrete/config/tree/main/kustomization/components/priorityclass)

This component adds the `Worker` named `docker`.
It runs Forgejo jobs that need a Docker daemon.
The job `Pod` has a `workflow` container and a `daemon` container.
The `daemon` container runs Docker in Docker (dind).

The Worker uses the job image if the workflow specifies one.
For ordinary jobs without an image, the Worker uses `node:26-bookworm` with a fixed digest.
Jobs with only `docker://` steps and no job image use the summary helper.
Keep the `image` field out of the `workflow` container when you use `spec.fallbackJobContainerImage`.
See the [upgrade instructions](../README.md#upgrade) before you change the Worker.

Both containers are `privileged: true`, so the worker needs the `privileged` Pod Security level.
The level has no setting for each worker.
The `enforce-privileged` component sets it on the `Namespace`.
A Kata virtual machine contains them.
The `Pod` uses `runtimeClassName: kata-qemu-runtime-rs`.
A kernel escape from the job reaches the guest and not the node.
The worker does not use `hostUsers: false` like `worker-buildah`.
In a user namespace, dind starts but cannot start a container, because it cannot write the cgroup tree.
The job can start privileged job containers (`allowPrivilegedJobContainers: true`).

The `format-scratch` init container makes a sparse loop file of 40 GiB on the scratch volume.
It formats the file as ext4 with no journal.
The init container meets the `restricted` Pod Security level.
It runs as user `1001` with no capabilities.
The `Pod` sets `fsGroup` to `1001`, so the init container can write to the volume.
The init container uses the [`e2fsprogs` image](../../../../images/e2fsprogs/README.md) of this repository, because the `docker` image has no `mkfs.ext4`.
The `daemon` container mounts the file on `/var/lib/docker` when the `Pod` runs in Kata.
This gives Docker a real file system instead of `virtiofs`.
The entrypoint script also creates `/dev/kmsg`, because a nested kubelet needs it.
The scratch volume is a generic ephemeral volume of 50 GiB.

The `daemon.json` file has no `registry-mirrors` entry.
To add one, merge a new `daemon.json` into the generated `ConfigMap` `daemon-config-configmap`.
See the example at the end of this file.

The component sets these values.
Do not patch them.

| Field                | Value                    |
| -------------------- | ------------------------ |
| `priorityClassName`  | `continuous-integration` |
| `runtimeClassName`   | `kata-qemu-runtime-rs`   |
| `dnsPolicy`          | `None`                   |
| `serviceAccountName` | `forgejo-job`            |

# Requirements

- The runner operator, `forgejo-runner/operator`, in the namespace `forgejo-runner-operator`.
- The runner base, `forgejo-runner/base`, in the same overlay. It adds the RBAC and the image configuration that this component needs.
- A `ServiceAccount` named `forgejo-job` in the namespace.
- The `PriorityClass` `continuous-integration`. The `Pod` objects use it. The [`priorityclass` package](../../priorityclass/README.md) adds it once for the cluster.
- A resolver for the job `Pod` objects. Its address is the `dnsServer` value of the site `ConfigMap`.
  The `Pod` objects have no search domains and no `ndots` option.
- [Kata Containers](https://katacontainers.io/) on the nodes that run job `Pod` objects, with the QEMU hypervisor.
- A `RuntimeClass` named `kata-qemu-runtime-rs` that runs a `Pod` in a Kata virtual machine with QEMU.
  The `kata-deploy` Helm chart can add a `RuntimeClass` with this name.
  The privileged containers of the `Pod` then reach only the kernel of the virtual machine, not the kernel of the node.
- Access to the `ghcr.io/marinatedconcrete/e2fsprogs` image, which the init container uses.
- A `StorageClass` for the scratch volume. See `scratchStorageClassName` below.
  The class must support `ReadWriteOnce` and give 50 GiB.
  Use a class that deletes the volume with the `Pod`.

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
  - https://github.com/marinatedconcrete/config/kustomization/components/forgejo-runner/worker-docker?ref=kustomize-forgejo-runner@v{version}
  - https://github.com/marinatedconcrete/config/kustomization/components/pod-security/enforce-privileged?ref=kustomize-pod-security@v{pod-security-version}
namespace: forgejo-runners-privileged
resources:
  - connection.yml
  - namespace.yml
  - serviceaccount.yml
  - site.yml
```

See the runner base for `connection.yml`, `serviceaccount.yml`, and `site.yml`.
Name the worker `docker` in the `workerRef` of the `Connection`.
The `enforce-privileged` component sets the Pod Security labels of the `Namespace`.
See the [Pod Security components](../../pod-security/README.md).

## Add a Registry Mirror for Docker

Use a local component that the overlay lists after this component.
See the runner base for the reason.
The new `daemon.json` replaces the whole file.

```yaml
---
apiVersion: kustomize.config.k8s.io/v1alpha1
kind: Component

configMapGenerator:
  - behavior: merge
    files:
      - daemon.json
    name: daemon-config-configmap
```

```json
{
  "data-root": "/var/lib/docker",
  "exec-opts": ["native.cgroupdriver=cgroupfs"],
  "registry-mirrors": ["https://mirror.example.com:5000/"],
  "storage-driver": "overlay2"
}
```
