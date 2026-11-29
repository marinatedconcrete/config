# Forgejo Runner Base Component

This component adds the parts that each namespace for Forgejo runner jobs needs.
It renders no workload.

- The `Role` `manager-role` and the `RoleBinding` `manager-rolebinding`.
  They give the `controller-manager` `ServiceAccount` of the operator the access that it needs in this namespace.
  The `ServiceAccount` is in the namespace `forgejo-runner-operator`.
- The `ConfigMap` `containers-config-configmap` with `registries.conf`, `storage.conf`, and `storage-override.conf`.
  The worker parts mount it in the job container.
- The pin of the `connection-manager` image. The `Connection` resources in the overlay use it.
- The Kustomize configuration for the image fields of the `Connection` and `Worker` resources, and for the name reference to the `ConfigMap`.

Use it with at least one runner worker part.

# Requirements

- The runner operator, `forgejo-runner/operator`, in the namespace `forgejo-runner-operator`.
- A `ServiceAccount` named `forgejo-job` in the namespace. The worker `Pod` objects use it.
  The `Pod` objects do not mount its token.
- A DNS resolver for the job `Pod` objects that your site controls. See [Site ConfigMap](#site-configmap) for why.

# Site ConfigMap

The runner worker parts read the `ConfigMap` `forgejo-runner-site`.
Add the `ConfigMap` to the `resources` of the overlay.
Set the annotation `config.kubernetes.io/local-config` to `"true"`.
Kustomize reads a local config `ConfigMap` and does not write it to the output.
The build fails with the message `nothing selected` when the `ConfigMap` or a key is missing.

| Key                       | Used by                                   | Meaning                                                                           |
| ------------------------- | ----------------------------------------- | --------------------------------------------------------------------------------- |
| `dnsServer`               | `worker-buildah`, `-container`, `-docker` | The IP address of the resolver for job `Pod` objects. It is the only name server. |
| `scratchStorageClassName` | `worker-buildah`, `-docker`               | The `StorageClass` of the scratch volume of each job `Pod`.                       |

A job `Pod` runs untrusted workflow code.
The cluster DNS, and a local DNS server that it forwards to, can resolve internal names.
Examples are the `Service` objects in other namespaces, and the hosts of a home or office network.
A workflow can use these names to find internal services and attack them.

Set `dnsServer` to a resolver that your site controls, and not to the cluster DNS.
For example, use a resolver that sends queries only to public DNS servers.
It can also give fixed addresses for the few internal hosts that CI needs, such as the Forgejo server and a registry.
The job `Pod` objects have no search domains, because the resolver does not serve cluster names.

The scratch volume holds image layers and build output.
A site can lose this data.
Set `scratchStorageClassName` to a cheap `StorageClass` with one replica and the `Delete` reclaim policy.

# Examples

Replace `{version}` with the version of the `kustomize-forgejo-runner` package that you want to use.
Replace `{pod-security-version}` with the version of the `kustomize-pod-security` package.
The files in this example are a complete overlay for one namespace with one worker.
The `enforce-restricted` component sets the Pod Security labels of the `Namespace`.
Use `enforce-privileged` for a part that needs the `privileged` level.
See the [Pod Security components](../../pod-security/README.md).

## Component

```yaml
---
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization

components:
  - https://github.com/marinatedconcrete/config/kustomization/components/forgejo-runner/base?ref=kustomize-forgejo-runner@v{version}
  - https://github.com/marinatedconcrete/config/kustomization/components/forgejo-runner/worker-container?ref=kustomize-forgejo-runner@v{version}
  - https://github.com/marinatedconcrete/config/kustomization/components/pod-security/enforce-restricted?ref=kustomize-pod-security@v{pod-security-version}
namespace: forgejo-runners
resources:
  - connection.yml
  - namespace.yml
  - serviceaccount.yml
  - site.yml
```

```yaml
---
apiVersion: v1
kind: Namespace
metadata:
  name: this-is-ignored-but-is-required
```

```yaml
---
apiVersion: v1
kind: ServiceAccount
metadata:
  name: forgejo-job
```

```yaml
---
apiVersion: v1
kind: ConfigMap
metadata:
  annotations:
    config.kubernetes.io/local-config: "true"
  name: forgejo-runner-site
data:
  dnsServer: 192.0.2.53
  scratchStorageClassName: fast-scratch
```

Register a runner in Forgejo, then create the `Connection`.
A runner can have instance, organization, or repository scope.
The operator needs only the UUID and the token of the runner.
Put the token in a `Secret` in the namespace.
The `image` value is a placeholder. The component sets the image.

```yaml
---
apiVersion: forgejo.tswn.us/v1alpha1
kind: Connection
metadata:
  name: container
spec:
  connectionManager:
    image: connection-manager:latest
  labels:
    - container
  pollInterval: 10s
  tokenRef:
    key: token
    name: forgejo-runner-container-token
  url: https://forgejo.example.com
  uuid: 00000000-0000-4000-8000-000000000000
  workers:
    - workerRef:
        name: container
```

# Optional Patches

## Add a Registry Mirror

`registries.conf` has no mirror.
It also disables the unqualified registry search and the short name mode.
To add a mirror, merge a new `registries.conf` into the generated `ConfigMap`.
The new file replaces the whole file, so keep the first lines.

A merge works only in a local component that the overlay lists after this component.
A `configMapGenerator` in the overlay itself fails, because the overlay generates before it adds the components.

```yaml
---
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization

components:
  - https://github.com/marinatedconcrete/config/kustomization/components/forgejo-runner/base?ref=kustomize-forgejo-runner@v{version}
  - mirror
```

Put this file in `mirror/kustomization.yml`.
Put the new `registries.conf` next to it.

```yaml
---
apiVersion: kustomize.config.k8s.io/v1alpha1
kind: Component

configMapGenerator:
  - behavior: merge
    files:
      - registries.conf
    name: containers-config-configmap
```

```toml
unqualified-search-registries = []
short-name-mode = "disabled"

[[registry]]
location = "docker.io"

[[registry.mirror]]
location = "mirror.example.com:5000"
```

## Change the Storage Driver

`storage.conf` uses the `vfs` driver.
The `vfs` driver works with no capability, but it copies each layer.
`storage-override.conf` sets the `overlay` driver.
Only the `worker-buildah` part mounts it, because overlay mounts need `SYS_ADMIN`.
