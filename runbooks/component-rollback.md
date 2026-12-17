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
- Ask for the namespace that the consumer applies into. The runbook uses it as the
  default namespace for objects that omit one. The apply command relies on the
  context's default namespace. Do not pass `--namespace` to `kubectl apply` or
  `kubectl diff`; an explicit flag enforces that namespace on namespaced input and
  rejects an object that declares its own namespace.
- The ref pins the version, such as `kustomize-paperless@v2.2.3`.
- Install `kubectl`, `kustomize`, and Python 3 with the `PyYAML` package for the comparison step.

## Procedure

1. Record the current version in the ref of the consumer.

2. Render the consumer as it is now, before the ref change.
   Render into a private directory. The rendered inventory holds the Secrets,
   so keep it out of a shared path. Pass the namespace the consumer applies into
   as a shell variable; step 5 uses it as the default namespace for the comparison.
   The variable is not passed to `kubectl apply` or `kubectl diff`; the context
   decides that namespace.

   Stop on build failure: a shell redirection creates the file even when `kustomize` fails, and an empty file makes the comparison report no obsolete workloads, so the old and replacement workloads can run together.

   ```sh
   tmpdir=$(mktemp -d)
   chmod 700 "$tmpdir"
   consumer_namespace=<namespace-used-for-apply>
   if ! kustomize build > "$tmpdir/current-inventory.yaml"; then
       rm -rf "$tmpdir"
       echo "stop: current render failed; the rollback is not safe to proceed without a valid current inventory" >&2
       exit 1
   fi
   ```

   Delete the directory when the runbook ends: `rm -rf "$tmpdir"`.

3. Set the ref to the last version that ran well.

4. Render the consumer again. Stop on build failure: a shell redirection creates the file even when `kustomize` fails, and an empty file makes the comparison report every current object as obsolete. The preview in step 7 and the apply in step 8 use the same inventory file, so a failed build must not reach them.

   ```sh
   if ! kustomize build > "$tmpdir/target-inventory.yaml"; then
       rm -rf "$tmpdir"
       echo "stop: target render failed; the rollback is not safe to proceed without a valid target inventory" >&2
       exit 1
   fi
   ```

   The file above is the one target inventory used by the comparison in step 5, the preview in step 7, and the apply in step 8.

5. Compare the current and target object inventories before you stop anything.
   A plain `kubectl diff` does not do this: it shows the objects that the rendered
   input will change, and it does not show objects that leave the input.

   ```sh
   python3 - "$tmpdir/current-inventory.yaml" "$tmpdir/target-inventory.yaml" "$consumer_namespace" <<'PY'
   import sys
   import yaml

   APPLY_NS = sys.argv[3] if len(sys.argv) > 3 else None
   if not APPLY_NS:
       print("stop: pass the namespace used for apply as the third argument", file=sys.stderr)
       sys.exit(2)

   # Kinds that are cluster-scoped. They never carry a namespace. A namespace
   # on one is a render error, not a reason to normalize.
   CLUSTER_SCOPED = {
       "Namespace", "PriorityClass", "ClusterRole", "ClusterRoleBinding",
       "ValidatingWebhookConfiguration", "MutatingWebhookConfiguration",
       "CustomResourceDefinition", "Node", "PersistentVolume", "StorageClass",
   }

   def records(path):
       seen = set()
       with open(path) as fh:
           for doc in yaml.safe_load_all(fh):
               if not isinstance(doc, dict):
                   continue
               api = doc.get("apiVersion", "")
               kind = doc.get("kind") or ""
               meta = doc.get("metadata") or {}
               name = meta.get("name")
               if not kind or not name:
                   continue
               group = api.rsplit("/", 1)[0] if "/" in api else ""
               # A namespaced kind that omits its namespace is normalized to the
               # namespace used for apply. A cluster-scoped kind never carries one.
               ns = "" if kind in CLUSTER_SCOPED else (meta.get("namespace") or APPLY_NS)
               seen.add((group, kind, ns, name))
       return seen

   current = records(sys.argv[1])
   target = records(sys.argv[2])
   obsolete = sorted(current - target)
   if not obsolete:
       print("no objects are absent at the target version")
       sys.exit(0)
   print("objects absent at the target version (obsolete):")
   for group, kind, ns, name in obsolete:
       if ns:
           print(f"  {group}/{kind}  namespace={ns}  name={name}")
       else:
           print(f"  {group}/{kind}  cluster-scoped  name={name}")
   sys.exit(1)
   PY
   ```

   Stop on a malformed inventory.
   PyYAML raises an error for a broken file, and the script then exits with a nonzero status.
   A malformed current render in step 2 or a malformed target render in step 4 stops the rollback.
   A file that holds no document is not a render error of `kustomize`.
   A cleared temporary directory can leave an empty current inventory, and the comparison then reports no obsolete object.
   A `kustomize` command that writes no output gives the same empty current inventory.
   An empty target inventory makes every current object obsolete, so stop if the target file is empty.

   The comparison keys on API group, kind, effective namespace, and name.
   The effective namespace of a namespaced kind is its own `metadata.namespace`,
   or, when the manifest omits it, the namespace you passed as the third argument.
   Cluster-scoped kinds never carry a namespace. The same name in two namespaces
   is two different objects. The comparison report lists the objects that are
   present now but absent at the target version. Those are obsolete. If you do not
   know the namespace used for apply, stop here and escalate; never guess the scope.
   `kubectl diff` and `kubectl apply` only process the objects in the rendered input,
   so an obsolete workload is not identified for removal by either command, and the
   old and new workloads can then run together.

   Before you stop anything, verify the target renders without namespace errors.
   The target may carry explicit namespaces. Stop and escalate when any object in
   the target declares a namespace that the active context cannot satisfy, or when
   the target needs a namespace the consumer does not apply into; stop before
   step 6 rather than after the old workload is gone. The preview in step 7 runs
   before step 6 stops anything. The target file in step 4 is the one inventory used by the
   comparison in this step, by the preview in step 7, and by the apply in step 8; do not re-render.

   Verify the comparison on fixtures before you trust it on a real component:

   - An omitted namespace against an explicit one. A Deployment named `worker`
     that omits its namespace in the current inventory and specifies `default`
     in the target, with `default` as the apply namespace. Both records must
     carry the apply namespace, so the script must report no obsolete object.
   - A move between two explicit namespaces. The same Deployment name in
     namespace A and namespace B. The script must report the current record,
     with its namespace, as obsolete.
   - A cluster-scoped object. A ClusterRole named `application` with no namespace
     in either inventory, absent at the target version. The report line must say
     `cluster-scoped` and carry no namespace.

6. Verify the target first, then stop the obsolete objects deliberately.
   The target must preview without namespace errors, through step 7, before any workload is
   stopped here. If the target fails the preview, stop and escalate now; nothing is deleted yet.
   For each workload you stop, record the pods it owns before you stop it. Wait for those pods
   to terminate before the apply in step 8. Verify that no pod of the obsolete workload remains
   after the stop. Stop and escalate when a list, scale, delete, or wait fails or times out.
   The pod selector is the `.spec.selector.matchLabels` of the workload you are stopping,
   not the workload name. For the Mosquitto Deployment the selector is
   `app.kubernetes.io/name=mosquitto`.

   Before any deletion instruction in this step, check the obsolete inventory for objects that must never be deleted and stop on them:
   - A Namespace in the obsolete inventory. Stop and escalate; never delete a Namespace.
   - A CustomResourceDefinition in the obsolete inventory. A CRD can have live instances that do not appear in the consumer inventory. Deleting the definition deletes those instances across the cluster. Stop and escalate, and leave the CRD for a separate migration procedure.

   Then check that no workload in the target inventory depends on the obsolete object.
   - For a Deployment, record the pods it owns before you stop it, then scale it to zero. `kubectl scale` updates the desired replica count, and it can return while the old pods are still writing data. For example, a replacement Mosquitto Deployment can mount the same claim on the same node before the old pod exits. Wait for those pods to terminate before the apply in step 8:

     ```sh
     if ! pods=$(kubectl get pods -n <namespace> -l '<selector>' -o name); then
         rm -rf "$tmpdir"
         echo "stop: failed to list the pods of the obsolete Deployment; stop the rollback" >&2
         exit 1
     fi
     if ! kubectl scale deployment/<name> -n <namespace> --replicas=0; then
         rm -rf "$tmpdir"
         echo "stop: failed to scale the obsolete Deployment; stop the rollback" >&2
         exit 1
     fi
     for pod in $pods; do
         kubectl wait --for=delete "$pod" -n <namespace> --timeout=300s || {
             rm -rf "$tmpdir"
             echo "stop: obsolete pod $pod has not terminated; the rollback is not safe to proceed" >&2
             exit 1
         }
     done
     ```

     Verify that no pod of the obsolete workload remains before you continue. Capture the final list in a variable and check the command status first. Continue only when the command succeeds and the result is empty. A pod created after the initial list is still caught by this check.

     ```sh
     if ! remaining=$(kubectl get pods -n <namespace> -l '<selector>' -o name); then
         rm -rf "$tmpdir"
         echo "stop: failed to list the pods of the obsolete Deployment; stop the rollback" >&2
         exit 1
     fi
     if [ -n "$remaining" ]; then
         rm -rf "$tmpdir"
         echo "stop: pods of the obsolete Deployment still remain; the rollback is not safe to proceed" >&2
         exit 1
     fi
     ```

   - For a StatefulSet, check the claim retention policy before the delete:

     ```sh
     kubectl get statefulset/<name> -n <namespace> -o jsonpath='{.spec.persistentVolumeClaimRetentionPolicy}'
     ```

     If `whenDeleted` is `Delete`, the deletion also deletes the claims from
     `volumeClaimTemplates`. Stop and escalate in that case, before you run the
     delete command. With `Retain`, the claims are kept.

     Record the pods the StatefulSet owns before you delete it:

     ```sh
     if ! pods=$(kubectl get pods -n <namespace> -l '<selector>' -o name); then
         rm -rf "$tmpdir"
         echo "stop: failed to list the pods of the obsolete StatefulSet; stop the rollback" >&2
         exit 1
     fi
     ```

     Then delete the workload object and wait for the recorded pods to terminate. `kubectl delete` removes the workload object with a background cascade, so it returns while the pods are still going down:

     ```sh
     if ! kubectl delete statefulset/<name> -n <namespace>; then
         rm -rf "$tmpdir"
         echo "stop: failed to delete the obsolete StatefulSet; stop the rollback" >&2
         exit 1
     fi
     for pod in $pods; do
         kubectl wait --for=delete "$pod" -n <namespace> --timeout=300s || {
             rm -rf "$tmpdir"
             echo "stop: obsolete pod $pod has not terminated; the rollback is not safe to proceed" >&2
             exit 1
         }
     done
     ```

     Verify that no pod of the obsolete workload remains before you continue. Capture the final list in a variable and check the command status first. Continue only when the command succeeds and the result is empty. A pod created after the initial list is still caught by this check:

     ```sh
     if ! remaining=$(kubectl get pods -n <namespace> -l '<selector>' -o name); then
         rm -rf "$tmpdir"
         echo "stop: failed to list the pods of the obsolete StatefulSet; stop the rollback" >&2
         exit 1
     fi
     if [ -n "$remaining" ]; then
         rm -rf "$tmpdir"
         echo "stop: pods of the obsolete StatefulSet still remain; the rollback is not safe to proceed" >&2
         exit 1
     fi
     ```

   - For a DaemonSet, delete the workload object. `kubectl delete` removes it with a background cascade, so it returns while the pods are still going down. Record the pods first, then wait for the recorded pods to terminate:

     ```sh
     if ! pods=$(kubectl get pods -n <namespace> -l '<selector>' -o name); then
         rm -rf "$tmpdir"
         echo "stop: failed to list the pods of the obsolete DaemonSet; stop the rollback" >&2
         exit 1
     fi
     if ! kubectl delete daemonset/<name> -n <namespace>; then
         rm -rf "$tmpdir"
         echo "stop: failed to delete the obsolete DaemonSet; stop the rollback" >&2
         exit 1
     fi
     for pod in $pods; do
         kubectl wait --for=delete "$pod" -n <namespace> --timeout=300s || {
             rm -rf "$tmpdir"
             echo "stop: obsolete pod $pod has not terminated; the rollback is not safe to proceed" >&2
             exit 1
         }
     done
     ```

     Verify that no pod of the obsolete workload remains before you continue. Capture the final list in a variable and check the command status first. Continue only when the command succeeds and the result is empty. A pod created after the initial list is still caught by this check:

     ```sh
     if ! remaining=$(kubectl get pods -n <namespace> -l '<selector>' -o name); then
         rm -rf "$tmpdir"
         echo "stop: failed to list the pods of the obsolete DaemonSet; stop the rollback" >&2
         exit 1
     fi
     if [ -n "$remaining" ]; then
         rm -rf "$tmpdir"
         echo "stop: pods of the obsolete DaemonSet still remain; the rollback is not safe to proceed" >&2
         exit 1
     fi
     ```

   - Keep the PersistentVolumeClaims of the removed workload. The claims hold data.
   - Keep the Secrets of the removed workload. Remaining workloads may still
     read them.
   - If an obsolete object is cluster-scoped: check whether remaining objects still
     reference it. If they do, stop and escalate. If nothing references it, delete it
     with `kubectl delete <kind>/<name>`.

7. Preview the change. Use the same target inventory file that step 4 built and that step 5 compared. Do not rebuild or re-render here: a failed build in step 4 must not reach this step, and a re-render can disagree with the inventory the comparison used.
   The preview shows the objects that the rendered input will change.
   It does not show objects that are no longer in the input.
   Do not pass `--namespace`. With an explicit flag, `kubectl` enforces that namespace
   on every namespaced object and rejects one that declares its own namespace, so a
   move from the apply namespace to another namespace fails here instead of applying.
   The preview must run against the context whose default namespace is the namespace
   the consumer applies into.

   ```sh
   kubectl diff -f "$tmpdir/target-inventory.yaml"
   ```

   Stop and escalate when the preview reports a namespace error or any other error.

8. Apply the change. Use the same target inventory file. Do not re-render.
   Do not pass `--namespace`. The context's default namespace decides where objects
   that omit one land, and an explicit flag makes `kubectl` reject an object that
   declares a different namespace. If any object is absent at the target with a
   namespace that the context cannot satisfy, stop here and escalate before you apply.

   ```sh
   kubectl apply -f "$tmpdir/target-inventory.yaml"
   ```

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
Escalate when a StatefulSet with `whenDeleted: Delete` would be deleted in step 6.
Escalate when the namespace used for apply is unknown before the comparison in step 5.
Escalate when the preview in step 7 reports a namespace error or any other render error.
Escalate when the target declares a namespace that the active context cannot satisfy or that
the consumer does not apply into.
Escalate when an inventory file is malformed. PyYAML stops the comparison script, so the comparison gives no result.
Escalate when the current render fails in step 2, or when the current inventory is empty.
An empty current inventory makes the comparison report no obsolete workloads, so the old and replacement workloads can run together.
Escalate when the target render fails in step 4, or when the target inventory is empty.
An empty target marks every current object obsolete.
The comparison, the preview, and the apply all depend on the one inventory file from step 4, so a failed build stops the rollback before any object is stopped.
Escalate when the obsolete inventory holds a CustomResourceDefinition. A CRD can have live
instances that do not appear in the consumer inventory, and deleting it deletes those instances
across the cluster.
Escalate when the wait for an obsolete pod to terminate times out in step 6. The replacement
workload must not apply over a pod that is still writing data.
Escalate when a list, scale, delete, or wait command fails in step 6. A failed command must not
be read as a successful stop. A pod list that fails leaves the wait loop empty. The rollback
would then proceed over a workload that is still running.
In each case, write the symptoms and the commands you ran.
Then use the [incident report template](../docs/templates/incident-report.md).
