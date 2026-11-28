# PriorityClass Component

[![Current Version](https://img.shields.io/badge/dynamic/json?style=for-the-badge&label=version&query=%24.kustomization%2Fcomponents%2Fpriorityclass&url=https%3A%2F%2Fraw.githubusercontent.com%2Fmarinatedconcrete%2Fconfig%2Frefs%2Fheads%2Fmain%2F.release-please-manifest.json)](https://github.com/marinatedconcrete/config/releases?q=%22kustomize-priorityclass%22)
[![Pod Security Standard: Restricted](https://img.shields.io/badge/pod_security_standard-restricted-green?style=for-the-badge&logo=kubernetes&logoColor=%23326CE5)](https://kubernetes.io/docs/concepts/security/pod-security-standards/)

This component configures the standard priority classes for this repository.

# Priority Classes

The classes are in the order of their value, lowest first.

| Class                        | Value         |
| ---------------------------- | ------------- |
| `opportunistic`              | `-1000000000` |
| No class (default)           | `0`           |
| `continuous-integration`     | `10000`       |
| `application`                | `1000000`     |
| `application-infra`          | `1001000`     |
| `critical-application`       | `10000000`    |
| `critical-application-infra` | `10001000`    |

A `Pod` with no class gets the value `0`. The `continuous-integration` class is above that and below `application`. A `Pod` of this class sets `preemptionPolicy: Never`. It waits for free capacity and does not evict other `Pod` objects. The scheduler can still evict it for a `Pod` of a higher class.

# Examples

Replace `{version}` with the version that you want to use.

## Component

```yaml
---
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization

components:
  - https://github.com/marinatedconcrete/config/kustomization/components/priorityclass?ref=kustomize-priorityclass@v{version}
```

## Resource

```yaml
---
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization

resources:
  - https://github.com/marinatedconcrete/config/releases/download/kustomize-priorityclass@v{version}/kustomize-priorityclass.yml
```
