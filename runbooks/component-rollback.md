# Rollback of a Kustomize component

This runbook returns a component to the version that ran before a change.
It covers the Kustomize components under `kustomization/components/`.

Use it when a new component version breaks a workload.
Also use it when a component upgrade needs a stop before it goes on.
Stop the change first. Roll back after the stop.

## Before you start

- Work on the cluster that installs the component.
- Ask for the `kustomization.yml` of the consumer.
  It holds the component selection and its ref.
- The ref pins the version, such as `kustomize-paperless@v2.2.3`.

## Procedure

1. Record the current version in the ref of the consumer.
2. Set the ref to the last version that ran well.
3. Render the change with `kustomize build`.
4. Preview the change with `kubectl diff --kustomization .`.
   The preview shows the changed objects and the deleted objects.
5. Apply the change with `kubectl apply --kustomization .`.
6. Watch the rollout of each workload:

   ```sh
   kubectl rollout status statefulset/paperless -n <namespace> --timeout=300s
   kubectl rollout status deployment/redis -n <namespace> --timeout=300s
   ```

7. Check the workloads that have no rollout:

   - DaemonSets, such as `kube-vip`: check `kubectl get daemonset -n <namespace>`.
   - Namespaces and PriorityClasses: check `kubectl get namespace` and `kubectl get priorityclass`.

8. Record the new ref in the consumer.
   Commit this change, so the rollback survives a redeploy.

## Notes by workload

| Component                   | Workload    | What to check after the rollback                |
| --------------------------- | ----------- | ----------------------------------------------- |
| `docker-hub-proxy`          | Deployment  | A pull of the base image through the proxy.     |
| `factorio`                  | StatefulSet | The save data on the PersistentVolumeClaim.     |
| `mosquitto`                 | Deployment  | A client connect and a message in a test topic. |
| `paperless`                 | StatefulSet | A consumer login and the Redis connection.      |
| `redis`                     | Deployment  | A `PING` that returns `PONG`.                   |
| `unifi-network-application` | StatefulSet | The controller view and the device list.        |

The `kube-vip` and `kube-vip-wireguard` DaemonSets hold the virtual IP and the wireguard tunnel.
Check the IP from another node before you continue.

## What you must not do

- Do not delete a PersistentVolumeClaim. It holds the data.
- Do not delete the Secrets of the component.
- Do not delete a release image. Read the recovery section in [Release automation](../.github/release/README.md).

## Escalate

Escalate when the old version fails too.
Escalate when the cluster has a new node after the rollback.
Escalate when the rendered manifests differ from the consumer after the check in step 5.
In each case, write the symptoms and the commands you ran.
Then use the [incident report template](../docs/templates/incident-report.md).
