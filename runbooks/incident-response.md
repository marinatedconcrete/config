# Incident response for a down or wrong component

This runbook gives the first three checks for an incident in this stack, in order.
Use it when a workload is down, when a host does not boot, or when a release is wrong.

For each case, record the time and the command you ran. Use the [incident report template](../docs/templates/incident-report.md) for the record.

A coding agent must not restart, roll back, or change a cluster on its own during an incident. A runbook step that writes is for a person, as [SECURITY-AI.md](../docs/security/SECURITY-AI.md) already says for a write that a person must approve.

## When a workload is down

Use it when a workload shows `CrashLoopBackOff` or a readiness failure.

1. List the Pods of the component.

   ```sh
   kubectl get pods -n <namespace> -l app.kubernetes.io/name=<component-name> -o wide
   ```

2. Read the events of the unhealthy Pod.

   ```sh
   kubectl describe pod <pod-name> -n <namespace>
   ```

3. Read the log of the container that fails.

   ```sh
   kubectl logs <pod-name> -n <namespace> -c <container> --tail=100
   ```

After these three checks, use the [health and readiness runbook](health-readiness.md).
It lists the probes and the checks for a workload that has no probe.

## When a host does not boot

Use it when a host does not boot or drops out of the cluster.

1. Check that the host still shows on the cluster.

   ```sh
   kubectl get nodes -o wide
   ```

2. Check that the control plane still reaches the host.

   ```sh
   kubectl describe node <host>
   ```

3. Check the kubelet and the runtime on the host.

   ```sh
   journalctl -u kubelet --since "30 minutes ago"
   ```

After these three checks, use the [health and readiness runbook](health-readiness.md).
It covers the workloads on the host, and it names the probe of each component.

## When a release is wrong

Use it when a release broke a workload, or when a component upgrade needs a stop before it goes on.

1. Record the ref that is in the consumer.

   ```sh
   grep -A3 'kustomize-' <consumer-kustomization.yml>
   ```

2. Render the current consumer and compare it with the target.

   ```sh
   kustomize build | grep -E 'image:|name:' | head -50
   ```

3. Record the commands that you used and the reason for the rollback.

After these three checks, use the [rollback runbook](component-rollback.md).
It rolls the component back to the version that ran before the change.

## Record the incident

Use the [incident report template](../docs/templates/incident-report.md) for the record.
It holds the status, the summary, the impact, the timeline, the actions, the cause, and the follow-up.
