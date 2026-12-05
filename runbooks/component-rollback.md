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

2. Render the consumer as it is now, before the ref change:

   ```sh
   kustomize build > /tmp/current-inventory.yaml
   ```

3. Set the ref to the last version that ran well.

4. Render the consumer again:

   ```sh
   kustomize build > /tmp/target-inventory.yaml
   ```

5. Compare the current and target object inventories before you apply anything.
   A plain `kubectl diff` does not do this: it shows the objects that the rendered
   input will change, and it does not show objects that leave the input.

   ```sh
   diff <(grep -E '^kind:|^  name:' /tmp/current-inventory.yaml) \
        <(grep -E '^kind:|^  name:' /tmp/target-inventory.yaml)
   ```

   Inspect the objects that are present now but absent at the target version.
   They are obsolete. `kubectl diff` and `kubectl apply` only process the objects
   in the rendered input, so an obsolete workload is not identified for removal by
   either command, and the old and new workloads can then run together.
   A fuller comparison needs a tool that reads the rendered YAML stream and prints
   one line per object (kind and name).

6. Stop the obsolete objects deliberately, before the apply:

   - Check that no workload in the target inventory depends on the obsolete object.
   - For a Deployment, scale it to zero:
     `kubectl scale deployment/<name> -n <namespace> --replicas=0`.
     For a StatefulSet or a DaemonSet, delete the workload object:
     `kubectl delete statefulset/<name> -n <namespace>` or
     `kubectl delete daemonset/<name> -n <namespace>`.
   - Keep the PersistentVolumeClaims of the removed workload. The claims hold data.
   - Keep the Secrets of the removed workload. Remaining workloads may still
     read them.
   - If an obsolete object is cluster-scoped: check whether remaining objects still
     reference it. If they do, stop and escalate. If nothing references it, delete it
     with `kubectl delete <kind>/<name>`.
   - Never delete a Namespace. If an obsolete Namespace is in the inventory, stop and
     escalate.

7. Preview the change with `kubectl diff --kustomization .`.
   The preview shows the objects that the rendered input will change.
   It does not show objects that are no longer in the input.

8. Apply the change with `kubectl apply --kustomization .`.

9. Watch the rollout of each rendered workload.
   Use one command per workload, with its own name and namespace:

   ```sh
   kubectl rollout status statefulset/paperless -n <namespace> --timeout=300s
   kubectl rollout status deployment/redis -n <namespace> --timeout=300s
   kubectl rollout status daemonset/kube-vip-ds -n <namespace> --timeout=300s
   kubectl rollout status daemonset/kube-vip-svc-ds -n <namespace> --timeout=300s
   kubectl rollout status daemonset/kube-vip-wg-ds -n <namespace> --timeout=300s
   ```

   Use the names and namespaces of the rendered DaemonSets.
   The `kube-vip` DaemonSets are `kube-vip-ds` and `kube-vip-svc-ds`.
   The `kube-vip-wireguard` DaemonSet is `kube-vip-wg-ds`.
   No `strategy` is set in the kube-vip manifests, so each DaemonSet uses the default
   `RollingUpdate` strategy. A single `kubectl get daemonset` can succeed while the pods
   still run the previous revision. `kubectl rollout status daemonset/<name>` waits for
   every pod in the DaemonSet to be in the new revision. Check the DaemonSets before
   you test connectivity.

10. Check the workloads that have no rollout:

- Namespaces and PriorityClasses: check `kubectl get namespace <namespace>` and `kubectl get priorityclass`.

11. Record the new ref in the consumer.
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
Escalate when the rendered manifests differ from the consumer after the apply in step 8.
In each case, write the symptoms and the commands you ran.
Then use the [incident report template](../docs/templates/incident-report.md).
