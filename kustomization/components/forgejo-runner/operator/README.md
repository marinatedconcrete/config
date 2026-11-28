# Forgejo Runner Operator Component

[![Pod Security Standard: Restricted](https://img.shields.io/badge/pod_security_standard-restricted-green?style=for-the-badge&logo=kubernetes&logoColor=%23326CE5)](https://kubernetes.io/docs/concepts/security/pod-security-standards/)

This component installs the [Forgejo runner operator](https://code.tswn.us/marinatedconcrete/forgejo-runner-operator).
It adds the `Connection` and `Worker` CRDs, the manager `Deployment`, its RBAC, and the validating webhook.
The CRDs come from the operator repository at the tag that matches the image tag.

The `Deployment` has two replicas and a `PodDisruptionBudget` with `minAvailable: 1`.
The manager uses leader election, so one replica runs the controllers.
The webhook server runs on each replica, because it needs no leader election.
The manager `Pod` meets the `restricted` Pod Security level.

The component has no `Namespace` and no `NetworkPolicy`.
The consumer adds them.
Use the runner base and the runner worker parts in each namespace that runs jobs.

# Requirements

- The cluster has [cert-manager](https://cert-manager.io/). The component uses it to make the certificate of the webhook.
- The namespace is `forgejo-runner-operator`. The certificate names, the webhook, and the RBAC of the worker namespaces use this name.
- The `PriorityClass` `application-infra`. The [`priorityclass` package](../../priorityclass/README.md) adds it once for the cluster.
  The operator is infrastructure.
  If it stops, CI stops and nothing else, so it does not need a `critical-*` class.
- The manager `Pod` needs egress to the Kubernetes API server and ingress from the API server on the port `webhook-server`.
  Add `NetworkPolicy` resources that allow this if the cluster denies traffic by default.

# Examples

Replace `{version}` with the version of the `kustomize-forgejo-runner` package that you want to use.
Replace `{pod-security-version}` with the version of the `kustomize-pod-security` package.

The `Namespace` is required.
The `enforce-restricted` component sets its Pod Security labels, because the manager `Pod` meets the `restricted` level.
See the [Pod Security components](../../pod-security/README.md).

## Component

```yaml
---
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization

components:
  - https://github.com/marinatedconcrete/config/kustomization/components/forgejo-runner/operator?ref=kustomize-forgejo-runner@v{version}
  - https://github.com/marinatedconcrete/config/kustomization/components/pod-security/enforce-restricted?ref=kustomize-pod-security@v{pod-security-version}
namespace: forgejo-runner-operator
resources:
  - namespace.yml
```

```yaml
---
apiVersion: v1
kind: Namespace
metadata:
  name: this-is-ignored-but-is-required
```

# Optional Patches

The webhook has `failurePolicy: Ignore` and covers only `Connection`.
`Worker` has no webhook rule.
Only the manager `ServiceAccount` can create a `Connection` or a `Worker` unless you add RBAC.
Do not let other users create these resources.

The `manager-role` `Role` in each worker namespace has the `bind` and `escalate` verbs, so that the operator can make the RBAC of each worker.
The `forgejo-runner-operator-watch` `ClusterRole` can read `Pod` objects, `Service` objects, `Role` objects, and the operator resources in all namespaces.
If an attacker controls the operator, the attacker gets this access.
Use a `NetworkPolicy` that blocks ingress to the operator namespace from the worker namespaces.
