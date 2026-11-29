# Forgejo Runner Worker Container Component

[![Pod Security Standard: Restricted](https://img.shields.io/badge/pod_security_standard-restricted-green?style=for-the-badge&logo=kubernetes&logoColor=%23326CE5)](https://kubernetes.io/docs/concepts/security/pod-security-standards/)
[![Priority Class](https://img.shields.io/badge/dynamic/yaml?style=for-the-badge&label=priorityclass&url=https%3A%2F%2Fgithub.com%2Fmarinatedconcrete%2Fconfig%2Fraw%2Frefs%2Fheads%2Fmain%2Fkustomization%2Fcomponents%2Fforgejo-runner%2Fworker-container%2Fworker.yml&query=%24.spec.podTemplate.spec.priorityClassName)](https://github.com/marinatedconcrete/config/tree/main/kustomization/components/priorityclass)

This component adds the `Worker` named `container`.
It runs Forgejo jobs that do not build or run containers, for example lint and test jobs.

The worker meets the `restricted` Pod Security level.
The job `Pod` has no capability, runs as a non-root user, and sets `hostUsers: false`.
The user and group of a job container start at `1`.
The `Pod` uses the storage driver `vfs`.
The driver `overlay` needs `SYS_ADMIN`, which this worker never has.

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

# Site ConfigMap

The overlay must provide the `ConfigMap` `forgejo-runner-site`.
See the runner base for its format.
This component reads one key.
The build fails with the message `nothing selected` when the key is missing.

| Key         | Meaning                                                                           |
| ----------- | --------------------------------------------------------------------------------- |
| `dnsServer` | The IP address of the resolver for job `Pod` objects. It is the only name server. |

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
  - https://github.com/marinatedconcrete/config/kustomization/components/forgejo-runner/worker-container?ref=kustomize-forgejo-runner@v{version}
  - https://github.com/marinatedconcrete/config/kustomization/components/pod-security/enforce-restricted?ref=kustomize-pod-security@v{pod-security-version}
namespace: forgejo-runners-restricted
resources:
  - connection.yml
  - namespace.yml
  - serviceaccount.yml
  - site.yml
```

See the runner base for `connection.yml`, `serviceaccount.yml`, and `site.yml`.
Name the worker `container` in the `workerRef` of the `Connection`.
The `enforce-restricted` component sets the Pod Security labels of the `Namespace`.
See the [Pod Security components](../../pod-security/README.md).
