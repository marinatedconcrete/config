Role Name
=========

This role enables the `discards` flag on each Longhorn `Volume`.
This flag lets [the trim command operate](https://longhorn.io/docs/1.9.1/nodes-and-volumes/volumes/trim-filesystem/#encrypted-volumes) on encrypted volumes.

Requirements
------------

The target systems must have [`pexpect`](https://pypi.org/project/pexpect/) installed.

Role Variables
--------------

This role has no variables that a playbook sets.
It reads the settings of each volume from the cluster.
The role sets these internal facts:

| Fact                                                 | Meaning                                                                                                                                                              |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `longhorn_allow_encrypted_trim_storage_classes_yaml` | YAML text that holds a map keyed by `StorageClass` name. Each key is the name of an encrypted `StorageClass`. Each value holds the secret namespace and secret name. |
| `longhorn_allow_encrypted_trim_storage_class`        | The name of the `StorageClass` of the current volume.                                                                                                                |

The role stores `longhorn_allow_encrypted_trim_storage_classes_yaml` as text, not as a map.
It builds the text with a block scalar and runs it through `from_yaml` before it indexes the result by `StorageClass` name.

Dependencies
------------

This role needs the [kubernetes.core collection](https://galaxy.ansible.com/ui/repo/published/kubernetes/core/).

The role selects the encrypted `StorageClass` objects and the attached, encrypted `Volume` objects.
It skips an attached volume whose `spec.encrypted` value is not `true`, so an attached unencrypted volume is left alone.
For each volume, it runs `cryptsetup --allow-discards --persistent refresh` on the node that owns the volume.
The role reads the encryption key from the `Secret` that the `StorageClass` names.
The role uses the `CRYPTO_KEY_VALUE` key of that secret.
The role sets `no_log: true` on that task, so the task output holds no secret.
The task that runs `cryptsetup` sets `become: true`, because `cryptsetup` needs `root` on the node.

Example Playbook
----------------

```
---
- hosts: localhost
  gather_facts: false
  roles:
      - role: marinatedconcrete.config.longhorn_allow_encrypted_trim
```

The `hosts` value is `localhost`, but the role runs each `cryptsetup` task on the node that owns the volume.
The role delegates the task to the first host whose name starts with the `status.ownerID` value of the volume.

License
-------

BSD-3-Clause
