# Ansible collection `marinatedconcrete.config`

This collection holds Ansible roles for the Marinated Concrete home infrastructure.

## Requirements

- `ansible-core` 2.19.3 or later.
- The [`kubernetes.core`](https://galaxy.ansible.com/ui/repo/published/kubernetes/core/) collection, version 2.0.0 or later. `ansible-galaxy` installs it with this collection.
- The [`kubernetes`](https://pypi.org/project/kubernetes/) Python package on the control node. The `kubernetes.core` collection uses it.

## Installation

Each release of this collection has a Git tag with the form `ansible-collection@vX.Y.Z`.
See the [releases](https://github.com/marinatedconcrete/config/releases) for the versions.
Replace `X.Y.Z` with the version that you need.

To install the collection, run this command:

```sh
ansible-galaxy collection install "git+https://github.com/marinatedconcrete/config.git#/ansible/,ansible-collection@vX.Y.Z"
```

To install the collection from a `requirements.yml` file, add this entry:

```yaml
collections:
  - name: https://github.com/marinatedconcrete/config.git#/ansible/
    type: git
    version: ansible-collection@vX.Y.Z
```

## Roles

### `longhorn_allow_encrypted_trim`

This role finds each attached, encrypted Longhorn `Volume`.
It sets the `discards` flag on each of these volumes, so that the trim command operates on them.
The role runs `cryptsetup` on the node that owns the volume.
It reads the encryption key from the `Secret` that the `StorageClass` names.
See the [role README](roles/longhorn_allow_encrypted_trim/README.md) for the requirements and an example playbook.

### `minikube_test`

This role starts a Minikube cluster and applies a kustomization to it.
The Kustomize component tests in this repository use this role.
At the end of the play, the role stops and deletes the Minikube profile.

Set `minikube_test__test_dir` to the directory of the test.
The directory must hold a `kustomization.yml` file and a `metadata.yml` file.
The role reads `metadata.yml` and fails before it starts Minikube when the file is missing, has an unknown key, or has a bad value.
The role uses no other path, so the repository can have any layout.

The `metadata.yml` file has these keys.
The key `podSecurity.level` is required. The other keys are optional.

| Key                     | Type    | Default  | Meaning                                                                                                                                                                                                                                                                                    |
| ----------------------- | ------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `podSecurity.level`     | string  | required | `baseline`, `none`, `privileged`, or `restricted`. The role sets the `pod-security.kubernetes.io/enforce` label of each `Namespace` to this level, and `enforce-version` to `latest`. The role sets no label for `none`. After the apply, the role reads the labels back and asserts them. |
| `podSecurity.reason`    | string  | none     | The reason for a `baseline` or `privileged` level. The role ignores this key.                                                                                                                                                                                                              |
| `requires`              | list    | none     | The components that a consumer must also include. The role ignores this key.                                                                                                                                                                                                               |
| `test.localPathStorage` | boolean | `false`  | Enable local path storage. See the [Minikube documentation](https://minikube.sigs.k8s.io/docs/tutorials/local_path_provisioner/).                                                                                                                                                          |
| `test.nodes`            | integer | `1`      | The number of nodes that Minikube starts. The value is 1 or more.                                                                                                                                                                                                                          |
| `test.serverSideApply`  | boolean | `false`  | Apply the kustomization with server-side apply. Client-side apply stores the object in an annotation, and an object larger than 256 KiB, such as a large CRD, then fails.                                                                                                                  |
| `test.userNamespaces`   | boolean | `false`  | Prepare the node for a `Pod` with `hostUsers: false`. The role removes the files that the node mounts over `/sys`, and it stores local path volumes under `/var`.                                                                                                                          |

For example:

```yaml
---
podSecurity:
  level: baseline
  reason: The container adds the CHOWN capability.
test:
  localPathStorage: true
  userNamespaces: true
```

See [`defaults/main.yml`](roles/minikube_test/defaults/main.yml) for the other options.

## License

BSD-3-Clause. See [LICENSE](LICENSE).
