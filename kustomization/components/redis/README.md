# Redis Component

[![Pod Security Standard: Restricted](https://img.shields.io/badge/pod_security_standard-restricted-green?style=for-the-badge&logo=kubernetes&logoColor=%23326CE5)](https://kubernetes.io/docs/concepts/security/pod-security-standards/)

This component installs Redis for Paperless with a small PVC for stored data.
See the [Paperless component](../paperless/README.md) for more information.

The Redis container runs as the `redis` user with UID/GID 999.
The container disables all capabilities and privilege escalation.
It uses the `RuntimeDefault` seccomp profile.
The pod sets `fsGroup: 999` and uses `OnRootMismatch`.
These settings let the container mount existing PVCs without repeated ownership changes.

## Storage

The component uses a `ReadWriteOnce` `PersistentVolumeClaim` for the `/data` directory.
A `Deployment` update would start a second pod before the first stops, and two Redis
processes would write the same directory.
The `Deployment` uses the `Recreate` strategy, so the old `Pod` stops before the new
`Pod` starts.
A `Recreate` update has brief downtime.
