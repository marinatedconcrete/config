# Incident response

This page is the first thing to consult when a workload or a host is in an emergency.
It gives the order of the first checks, the runbook that follows for each case, and the limit on what an agent may do on its own.

Use it when a workload is down, a host does not boot, or a release is wrong.

## When to use this page

Use it when:

- a workload is down in the cluster, or a user reports that a component is broken;
- a host does not boot, or a system does not come up after an update;
- a release is wrong, or a change is suspected of breaking something in production.

It does not replace either runbook.
It is the path to the runbook that matches the case.

## The first three checks

Work on the cluster that installs the component.
Ask for the consumer's `kustomization.yml`, which holds the selection and its ref, and the namespace that the consumer applies into.
The namespace is the default namespace for objects that omit one; do not pass `--namespace` to a `kubectl apply` or `kubectl diff`.

1. List the Pods of the component.

   ```sh
   kubectl get pods -n <namespace> -l app.kubernetes.io/name=<component-name> -o wide
   ```

   Read the READY column and the status.
   A `0/1` or `1/2` value is a readiness failure.
   A `CrashLoopBackOff` is an error, not a readiness problem.

2. Describe the failing Pod and read the events.

   ```sh
   kubectl describe pod <pod-name> -n <namespace>
   ```

   A failed liveness or readiness probe shows in the events.
   A restart loop shows the same probe failing the same way.

3. Read the logs of the failing container.

   ```sh
   kubectl logs <pod-name> -n <namespace> -c <container-name> --tail=200
   ```

   A log error is the clearest signal in most cases.
   The command reads the whole log; add `--previous` for the container before the restart.

## The runbook that follows

- A workload that does not become ready, or that shows `CrashLoopBackOff`, goes to the [health and readiness runbook](health-readiness.md).
- A change that broke a workload, or a bad release, goes to the [component rollback runbook](component-rollback.md).
- A wrong host or a host that does not boot goes to the runbook that owns the host, not to a Kustomize runbook.

## What an agent must not do

A coding agent must not restart, roll back, or change a cluster on its own during an incident.
A runbook step that writes is for a person.
A runbook step that reads, such as `kubectl get`, `kubectl describe`, and `kubectl logs`, is the agent's limit.
A person decides the next step.

Write the symptoms and the commands you ran.
Then use the [incident report template](../docs/templates/incident-report.md) for the record.
