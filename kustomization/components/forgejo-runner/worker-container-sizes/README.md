# Forgejo Runner Container Sizes

This optional component gives the `container` Worker four [resource profiles](sizes.yml).
The labels `container-xs`, `container-s`, `container-m`, and `container-l` give jobs the same requests and limits at each site.

# Requirements

- Install `priorityclass` and `forgejo-runner/operator` in the cluster.
- Include `forgejo-runner/base` and `forgejo-runner/worker-container` in the same overlay.

# Site configuration

Add this component after [worker-container](../worker-container/README.md).
Use the same [package version](../README.md#usage) for all three components.

```yaml
components:
  - https://github.com/marinatedconcrete/config/kustomization/components/forgejo-runner/base?ref=kustomize-forgejo-runner@v{version}
  - https://github.com/marinatedconcrete/config/kustomization/components/forgejo-runner/worker-container?ref=kustomize-forgejo-runner@v{version}
  - https://github.com/marinatedconcrete/config/kustomization/components/forgejo-runner/worker-container-sizes?ref=kustomize-forgejo-runner@v{version}
```

Use a dedicated Connection with the single label `container`.
The connection manager supplies the size labels.

Set `spec.resourceProfiles.connectionRef`, `budget`, and `defaultName` in the site overlay.
Select a budget that lets each size run alone.
Set `spec.maxCapacity` for the site.
If the Worker uses a RuntimeClass, include its overhead in `spec.resourceProfiles.runtimeClassOverhead`.

The default profile applies to jobs that select `container`.
Use the JSON Patch operation `add` at `/spec/resourceProfiles/sizes/0` to insert a site profile.
Set `defaultName` to its name to keep the original resources for these jobs.
See the [test overlay](../../../tests/forgejo-runner-worker-container-sizes/kustomization.yml) for an example.
A patch that replaces the full list removes the shared profiles.

Before you change an existing Worker, follow the [operator instructions](https://code.tswn.us/marinatedconcrete/forgejo-runner-operator/src/branch/main/docs/usage.md).
