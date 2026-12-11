# Marinated Concrete SSH Server for VS Code

This SSH server supports the VS Code Remote SSH feature.
The [LinuxServer image](https://docs.linuxserver.io/images/docker-openssh-server/) uses Alpine Linux, which does not include glibc.
The missing glibc library is a [known limitation](https://code.visualstudio.com/docs/remote/ssh#_remote-ssh-limitations) for VS Code Remote SSH.

Run this container as a sidecar for an application such as ESPHome, Home Assistant, or zwave-js.
This image has fewer configuration options than the LinuxServer image.

## Configuration:

Add a container next to the application container.

- Set `AUTHORIZED_KEYS_URL` to the URL of your authorized keys. For example, use `https://github.com/$GH_USERNAME.keys`.
- Set `AUTHORIZED_KEYS_SHA256` to the SHA-256 hash of the key file. This setting is optional. When it is set, the container stops if the hash of the download does not match. When it is not set, the download has no hash check. Use the 64 lowercase hexadecimal characters only, with no file name. These are the first field of the `sha256sum` output:

  ```sh
  sha256sum keys | cut -d ' ' -f 1
  ```

- Mount a small persistent volume at `/config`. This volume stores the SSH host key.
- Mount the volume for SSH access at `/data`. SSH sessions start in this directory.

## Examples

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: esphome
spec:
  replicas: 1
  selector:
    matchLabels:
      app.kubernetes.io/name: esphome
  template:
    metadata:
      labels:
        app.kubernetes.io/name: esphome
    spec:
      containers:
        - name: esphome
          env:
            - name: ESPHOME_DASHBOARD_USE_PING
              value: "true"
          image: ghcr.io/esphome/esphome
          volumeMounts:
            - mountPath: "/config"
              name: data
          # Add other ESPHome settings here.
          # Add the sidecar.
        - name: ssh-server
          env:
            - name: AUTHORIZED_KEYS_URL
              # Replace this username with your GitHub username.
              value: "https://github.com/marinatedconcrete.keys"
            # This entry is optional. Delete it to keep the default with no hash check.
            # The value is the 64 lowercase hexadecimal characters from `sha256sum keys | cut -d ' ' -f 1`.
            - name: AUTHORIZED_KEYS_SHA256
              value: "<64 lowercase hexadecimal characters>"
          image: ghcr.io/marinatedconcrete/vscode-ssh-server:0.1.8
          ports:
            - containerPort: 2222
          volumeMounts:
            - name: config
              mountPath: /config
            - name: data
              mountPath: /data
      volumes:
        - name: data
          persistentVolumeClaim:
            claimName: esphome-configs

        # Use one of these options.
        # Option 1 (recommended): Let the SSH server generate its host key.
        # The server stores the host key in this volume.
        - name: config
          persistentVolumeClaim:
            claimName: ssh-config-pvc

        # Option 2: Supply an existing host key with a Kubernetes Secret.
        # Include ssh_host_ed25519_key and the related ssh_host_ed25519_key.pub in the Secret.
        # Delete the option 1 entry before you use the option 2 entry.
        # - name: config
        #   secret:
        #     secretName: ssh-host-keys
        #     defaultMode: 0400

---
# Mount this PVC at /data in the SSH container for ESPHome configuration files.
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: esphome-configs
spec:
  accessModes:
    - ReadWriteOnce
  resources:
    requests:
      storage: 1Gi
---
# Use this PVC for /config only with option 1.
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: ssh-config-pvc
spec:
  accessModes:
    - ReadWriteOnce
  resources:
    requests:
      storage: 20Mi
```

## Signature Verification

The release workflow signs each release image with a [Sigstore](https://www.sigstore.dev/) keyless signature.
The signature applies to the image digest, so each tag of that digest has the signature.
Releases from before the workflow signed images do not have a signature.

Use cosign 3 to verify the digest that you use:

```sh
cosign verify ghcr.io/marinatedconcrete/vscode-ssh-server@sha256:... \
  --certificate-identity https://github.com/marinatedconcrete/config/.github/workflows/release-package.yml@refs/heads/main \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com
```

The command fails if the digest has no signature from this workflow on the `main` branch.

A workflow can run the same check with the [`verify-image` action](../../actions/verify-image/README.md).
Pass the digest of the image index to the action.
