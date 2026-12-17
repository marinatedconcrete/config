# Check the health and readiness of a Kustomize component

This runbook checks the health and readiness of a deployed Kustomize component.
It covers the components under `kustomization/components/`.

Use it after you apply a component.
Use it before you escalate a problem.
Use it when a workload shows `CrashLoopBackOff` or a readiness failure.

## Before you start

- Work on the cluster that installs the component.
- Ask for the `kustomization.yml` of the consumer.
  It holds the component selection and its ref.
- Ask for the namespace that the consumer applies into.
- Install `kubectl`.

## Procedure

1. List the Pods of the component.

   ```sh
   kubectl get pods -n <namespace> -l app.kubernetes.io/name=<component-name> -o wide
   ```

   A Pod is ready when its `READY` column shows `1/1`.
   A `0/1` value means the readiness check failed or the container is not ready.

2. Check the status of each Pod.

   ```sh
   kubectl describe pod <pod-name> -n <namespace>
   ```

   Read the probe results in the events section.
   A failed liveness probe restarts the container.
   A failed readiness probe keeps the Pod out of the service.

3. Check the probe of the container.
   The table below lists the probe of each workload component.

   | Component                   | Workload    | Probe                                                                         |
   | --------------------------- | ----------- | ----------------------------------------------------------------------------- |
   | `docker-hub-proxy`          | Deployment  | `readinessProbe`, `httpGet`, port `web`                                       |
   | `factorio`                  | StatefulSet | none                                                                          |
   | `forgejo-runner`            | Deployment  | `livenessProbe` and `readinessProbe`, `httpGet` on port `8081`                |
   | `mosquitto`                 | Deployment  | `readinessProbe`, `exec`                                                      |
   | `paperless`                 | StatefulSet | `livenessProbe` and `startupProbe`, `httpGet` on port `8000`                  |
   | `redis`                     | Deployment  | `readinessProbe`, `tcpSocket`, port `6379`                                    |
   | `unifi-network-application` | StatefulSet | `livenessProbe` and `readinessProbe` on the `mongod` and `una-web` containers |

   The probe of a component is set in its `deployment.yml` or `statefulset.yml` file.
   Check the file when the table and the manifest do not match.

4. Check the workload that has no probe.
   The `factorio` StatefulSet has no liveness probe and no readiness probe.
   The Kubernetes probe status does not say if the game server runs.
   Check the `factorio-server-manager` container log.

   ```sh
   kubectl logs <factorio-pod> -n <namespace> -c factorio-server-manager
   ```

   Check the game server port on the Pod IP.
   The game server uses TCP port `34197`.

5. Record the result.
   Note the readiness state, the probe result, and the log line that shows the problem.
   Write the commands that you ran.

## What you must not do

- Do not say a component is healthy when a check that it needs is down.
- Do not delete the probe of a container to raise its readiness state.
- Do not delete a PersistentVolumeClaim. It holds the data.
- Do not delete the Secrets of the component.

## Escalate

Escalate when the Pod is in `CrashLoopBackOff`.
Escalate when the readiness check fails for more than ten minutes.
Escalate when the Pod is ready but the user cannot use the service.
In each case, write the symptoms and the commands you ran.
Then use the [incident report template](../docs/templates/incident-report.md).
Then use the [rollback runbook](component-rollback.md) when a change broke the workload.
Then use the [postmortem template](../docs/templates/postmortem.md) after the incident.
