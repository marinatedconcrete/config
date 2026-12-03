# `minikube_test`

This role starts a Minikube cluster and applies a kustomization to it.
A test playbook then checks the result.
The role reads the settings of the test from the file `metadata.yml` in the test directory.
At the end of the play, the role stops and deletes the Minikube profile.

The role assumes nothing about the layout of the repository.
It uses only the directory in `minikube_test__test_dir`.

## Requirements

- The `minikube` and `kustomize` commands on the control node.
- The [`ansible.utils`](https://galaxy.ansible.com/ui/repo/published/ansible/utils/) and [`kubernetes.core`](https://galaxy.ansible.com/ui/repo/published/kubernetes/core/) collections.
  `ansible-galaxy` installs them with the `marinatedconcrete.config` collection.
- The [`jsonschema`](https://pypi.org/project/jsonschema/) and [`kubernetes`](https://pypi.org/project/kubernetes/) Python packages on the control node.

## Role variables

| Variable                            | Default                                  | Meaning                                                                                                                |
| ----------------------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `minikube_test__test_dir`           | required                                 | The directory of the test. It holds the `kustomization.yml` file and the `metadata.yml` file.                          |
| `minikube_test__kubernetes_version` | [`defaults/main.yml`](defaults/main.yml) | The Kubernetes version that Minikube starts. Renovate updates the value in this file.                                  |
| `minikube_test__profile`            | the test directory name                  | The name of the Minikube profile. The handlers stop and delete this profile. The Kubernetes context has the same name. |

## The `metadata.yml` file

The file is in the test directory.
The role fails before it starts Minikube when the file is missing or does not match the schema [`files/metadata.schema.json`](files/metadata.schema.json).
The schema holds the exact types and the allowed values.
The failure message names each wrong value.

| Key                     | Default  | Meaning                                                                                                                                                                                                                                                               |
| ----------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `podSecurity.level`     | required | The level that the role sets in the `pod-security.kubernetes.io/enforce` label of the `Namespace`. The values are `baseline`, `none`, `privileged`, and `restricted`. The role sets no label for `none`. After the apply, the role reads the labels and asserts them. |
| `podSecurity.reason`    | none     | The reason for the level. A `baseline` or `privileged` level needs it. A `none` or `restricted` level must not have it. The role does not use the value.                                                                                                              |
| `requires`              | none     | A list of the components that a consumer must also include. The role does not use the value.                                                                                                                                                                          |
| `test.localPathStorage` | `false`  | Enable the [local path provisioner](https://minikube.sigs.k8s.io/docs/tutorials/local_path_provisioner/) addon.                                                                                                                                                       |
| `test.nodes`            | `1`      | The number of nodes that Minikube starts.                                                                                                                                                                                                                             |
| `test.serverSideApply`  | `false`  | Apply the kustomization with server-side apply. Client-side apply stores the object in an annotation, and an object larger than 256 KiB, such as a large `CustomResourceDefinition`, then fails.                                                                      |
| `test.userNamespaces`   | `false`  | Prepare the node for a `Pod` with `hostUsers: false`. The role removes the files that the node mounts over `/sys`. With `test.localPathStorage`, the role also stores local path volumes under `/var`.                                                                |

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

To check the file in an editor with the YAML language server, add this line to the top of the file.
The path is relative to the file.
In this repository, a file `kustomization/tests/<test>/metadata.yml` uses this line:

```yaml
# yaml-language-server: $schema=../../../ansible/roles/minikube_test/files/metadata.schema.json
```

In another repository, use the URL of the schema file or a copy of it:

```yaml
# yaml-language-server: $schema=https://raw.githubusercontent.com/marinatedconcrete/config/main/ansible/roles/minikube_test/files/metadata.schema.json
```

## Facts

The role sets these facts for the tasks of the play that run after it.

| Fact                       | Value                                                                                                                               |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `minikube_test__context`   | The Kubernetes context of the cluster. It is the Minikube profile. Use it as the `context` of each Kubernetes module.               |
| `minikube_test__namespace` | The name of the `Namespace` in the rendered kustomization. Use it as the `namespace` of each Kubernetes module that reads the test. |

The role renders the kustomization before it starts Minikube.
When `podSecurity.level` is not `none`, the kustomization must hold exactly one `Namespace`, or the role fails.
The role labels this `Namespace`.
When `podSecurity.level` is `none`, the role labels no `Namespace`.
It sets `minikube_test__namespace` to the name of that `Namespace` when the kustomization holds exactly one, and to an empty string otherwise.
It sets the fact on each run, so a test does not get the value of an earlier test on the same host.

## Example playbook

```yaml
---
- name: Test the component
  hosts: localhost
  gather_facts: false
  roles:
    - role: marinatedconcrete.config.minikube_test
      vars:
        minikube_test__test_dir: tests/component
  tasks:
    - name: Wait for the deployment
      kubernetes.core.k8s:
        api_version: apps/v1
        context: "{{ minikube_test__context }}"
        kind: Deployment
        name: component
        namespace: "{{ minikube_test__namespace }}"
        state: present
        wait: true
```

## License

BSD-3-Clause
