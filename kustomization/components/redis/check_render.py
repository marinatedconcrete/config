#!/usr/bin/env python3
"""Assert that the Redis Deployment uses the Recreate strategy.

The component runs Redis with a ReadWriteOnce claim.  A Deployment update
that starts the new pod before the old pod stops makes two Redis processes
write the same directory on one volume.  The Deployment sets
`spec.strategy.type: Recreate` so the old pod stops first.

This script renders the component and checks the strategy.  It needs
`kustomize` and `python3` with PyYAML.
"""

import os
import subprocess
import sys
import tempfile
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[3]
COMPONENT = ROOT / "kustomization" / "components" / "redis"


def check_render():
    with tempfile.TemporaryDirectory() as scratch:
        directory = Path(scratch)
        kustomization = {
            "apiVersion": "kustomize.config.k8s.io/v1beta1",
            "kind": "Kustomization",
            "components": [os.path.relpath(COMPONENT, directory)],
        }
        (directory / "kustomization.yml").write_text(yaml.safe_dump(kustomization))
        result = subprocess.run(
            ["kustomize", "build", str(directory)], check=True, capture_output=True, text=True
        )
        documents = [doc for doc in yaml.safe_load_all(result.stdout) if doc]

    deployments = [doc for doc in documents if doc.get("kind") == "Deployment"]
    assert len(deployments) == 1, documents
    deployment = deployments[0]
    strategy = deployment.get("spec", {}).get("strategy")
    assert strategy == {"type": "Recreate"}, strategy


if __name__ == "__main__":
    check_render()
    print("Passed redis: the Deployment uses the Recreate strategy")
