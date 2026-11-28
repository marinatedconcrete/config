# Docker Hub Proxy Component

[![Current Version](https://img.shields.io/badge/dynamic/json?style=for-the-badge&label=version&query=%24.kustomization%2Fcomponents%2Fdocker-hub-proxy&url=https%3A%2F%2Fraw.githubusercontent.com%2Fmarinatedconcrete%2Fconfig%2Frefs%2Fheads%2Fmain%2F.release-please-manifest.json)](https://github.com/marinatedconcrete/config/releases?q=%22kustomize-docker-hub-proxy%22)
[![Pod Security Standard: Restricted](https://img.shields.io/badge/pod_security_standard-restricted-green?style=for-the-badge&logo=kubernetes&logoColor=%23326CE5)](https://kubernetes.io/docs/concepts/security/pod-security-standards/)
[![Priority Class](https://img.shields.io/badge/dynamic/yaml?style=for-the-badge&label=priorityclass&url=https%3A%2F%2Fgithub.com%2Fmarinatedconcrete%2Fconfig%2Fraw%2Frefs%2Fheads%2Fmain%2Fkustomization%2Fcomponents%2Fdocker-hub-proxy%2Fdeployment.yml&query=%24.spec.template.spec.priorityClassName)](https://github.com/marinatedconcrete/config/tree/main/kustomization/components/priorityclass)

This component installs a pull-through cache for Docker Hub.
It runs the [distribution registry](https://distribution.github.io/distribution/) in proxy mode.
The registry forwards each request to `https://registry-1.docker.io` and keeps the blobs that it gets.
Blobs expire after seven days.

The component has a `Deployment` and a `Service` named `docker-hub-proxy`.
The `Service` is a `ClusterIP` `Service` on port `5000`.
The registry listens on plain HTTP.
See [Add TLS](#add-tls) to serve HTTPS.

# Requirements

- The `priorityclass` component, or a `PriorityClass` named `application-infra`.
- Access from the `Pod` to `https://registry-1.docker.io`, `https://auth.docker.io`, and the content delivery network of Docker Hub.
  Docker Hub sends each blob request to the network with a redirect, for example to `https://production.cloudfront.docker.com`.
  The host of the network can change, so an egress rule by host name needs care.

# Examples

Replace `{version}` with the version that you want to use.

## Component

```yaml
---
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization

components:
  - https://github.com/marinatedconcrete/config/kustomization/components/docker-hub-proxy?ref=kustomize-docker-hub-proxy@v{version}
  - https://github.com/marinatedconcrete/config/kustomization/components/priorityclass?ref=kustomize-priorityclass@v{version}
  - https://github.com/marinatedconcrete/config/kustomization/components/pod-security/enforce-restricted?ref=kustomize-pod-security@v{version}
```

## Resource

```yaml
---
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization

resources:
  - https://github.com/marinatedconcrete/config/releases/download/kustomize-docker-hub-proxy@v{version}/kustomize-docker-hub-proxy.yml
```

# Use the Proxy

Point each container runtime at the `Service` as a mirror of Docker Hub.
The proxy serves only Docker Hub images.
A runtime uses a mirror only for images from `docker.io`.

A runtime needs HTTPS to reach a mirror.
It makes an exception for `localhost`.
For another host name, add TLS, or mark the mirror as insecure in the runtime.
For `dockerd`, set `registry-mirrors` and `insecure-registries` in `daemon.json`.
For Podman, add a `[[registry.mirror]]` entry with `insecure = true` to `registries.conf`.

# Storage

The cache is in an `emptyDir` volume with a size limit of `20Gi`.
A restart of the `Pod` removes the cache.
The proxy fetches each blob again when a client asks for it.
When the volume passes its limit, the kubelet evicts the `Pod`.

To keep the cache over a restart, replace the volume with a `PersistentVolumeClaim`.
The registry uses one filesystem tree, so use a `ReadWriteOnce` volume.

# Replicas

The `Deployment` runs one replica.
Each registry process keeps its expiry schedule for the cache in a file in the cache directory.
More than one replica on the same volume write the same file. Each replica then expires blobs from its own state and not from the state of the others.
The `Deployment` uses the `Recreate` strategy, so the old `Pod` stops before the new `Pod` starts.

# Optional Patches

## Add Docker Hub Credentials

An anonymous client has a low pull limit.
A Docker Hub account has a higher limit.
Add the credentials to the proxy and the proxy uses them for each request that it sends to Docker Hub.

The proxy does not authenticate its clients.
With credentials, each client that can reach the proxy can pull each image that the account can read, private images included.
This is also true when the `Service` is reachable from outside the cluster, as in [Change the Service](#change-the-service).

- For a cache of public images, use a dedicated account that cannot read a private repository.
- For a cache of private images, let only authorized clients reach the proxy before you add the credentials.
  For example, use a `NetworkPolicy` that admits only those clients.

Use an access token as the password.
Give the token read access to public repositories only, unless the cache must serve private images.

### `kustomization.yml`

```yaml
patches:
  - path: patches/add_credentials.yml
    target:
      kind: Deployment
      name: docker-hub-proxy
resources:
  - secret.yml
```

### `secret.yml`

```yaml
---
apiVersion: v1
kind: Secret
metadata:
  name: docker-hub-proxy-credentials
stringData:
  password: a-docker-hub-access-token
  username: a-docker-hub-user
```

### `patches/add_credentials.yml`

```yaml
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: this-is-ignored-but-is-required
spec:
  template:
    spec:
      containers:
        - env:
            - name: REGISTRY_PROXY_PASSWORD
              valueFrom:
                secretKeyRef:
                  key: password
                  name: docker-hub-proxy-credentials
            - name: REGISTRY_PROXY_USERNAME
              valueFrom:
                secretKeyRef:
                  key: username
                  name: docker-hub-proxy-credentials
          name: docker-hub-proxy
```

## Add TLS

Give the registry a certificate and a key.
This example uses a [cert-manager](https://cert-manager.io/) `Certificate`.
The component does not need cert-manager.
Any `Secret` of type `kubernetes.io/tls` works in its place.

The patch also changes the readiness probe to HTTPS.

### `kustomization.yml`

```yaml
patches:
  - path: patches/add_tls.yml
    target:
      kind: Deployment
      name: docker-hub-proxy
resources:
  - certificate.yml
```

### `certificate.yml`

```yaml
---
apiVersion: cert-manager.io/v1
kind: Certificate
metadata:
  name: docker-hub-proxy-certificate
spec:
  dnsNames:
    - docker-hub-proxy.example.org
  issuerRef:
    kind: ClusterIssuer
    name: example-issuer
  secretName: docker-hub-proxy-tls
```

### `patches/add_tls.yml`

```yaml
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: this-is-ignored-but-is-required
spec:
  template:
    spec:
      containers:
        - env:
            - name: REGISTRY_HTTP_TLS_CERTIFICATE
              value: /tls/tls.crt
            - name: REGISTRY_HTTP_TLS_KEY
              value: /tls/tls.key
          name: docker-hub-proxy
          readinessProbe:
            httpGet:
              scheme: HTTPS
          volumeMounts:
            - mountPath: /tls
              name: registry-tls
              readOnly: true
      volumes:
        - name: registry-tls
          secret:
            secretName: docker-hub-proxy-tls
```

## Use a PersistentVolumeClaim

This patch replaces the `emptyDir` volume.
The patch uses `$patch: delete` to remove the `emptyDir` configuration.

### `kustomization.yml`

```yaml
patches:
  - path: patches/use_pvc.yml
    target:
      kind: Deployment
      name: docker-hub-proxy
resources:
  - persistentvolumeclaim.yml
```

### `persistentvolumeclaim.yml`

```yaml
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: docker-hub-proxy-data
spec:
  accessModes:
    - ReadWriteOnce
  resources:
    requests:
      storage: 20Gi
```

### `patches/use_pvc.yml`

```yaml
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: this-is-ignored-but-is-required
spec:
  template:
    spec:
      volumes:
        - emptyDir:
            $patch: delete
          name: registry-data
          persistentVolumeClaim:
            claimName: docker-hub-proxy-data
```

## Change the Service

To reach the proxy from outside the cluster, change the `Service` type or add an ingress.
Each client that can reach the `Service` can use the proxy.
Read [Add Docker Hub Credentials](#add-docker-hub-credentials) before you add credentials to a proxy that is reachable from outside the cluster.
This example makes the `Service` a `LoadBalancer`.

```yaml
---
apiVersion: v1
kind: Service
metadata:
  name: docker-hub-proxy
spec:
  type: LoadBalancer
```
