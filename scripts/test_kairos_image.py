"""Check the upgrade command without connecting to a node."""

import unittest
from pathlib import Path

import yaml
from jinja2 import Environment, StrictUndefined

PLAYBOOKS = Path(__file__).resolve().parents[1] / "ansible" / "playbooks"


def read_yaml(path):
    return yaml.safe_load((PLAYBOOKS / path).read_text(encoding="utf-8"))


class KairosImageTest(unittest.TestCase):
    def setUp(self):
        (upgrade,) = read_yaml("kairos_upgrade.yml")
        (play,) = read_yaml(upgrade["ansible.builtin.import_playbook"])
        self.variables = dict(play["vars"])
        for path in play["vars_files"]:
            self.variables.update(read_yaml(path))
        self.variables.update(upgrade["vars"])
        commands = [
            task["ansible.builtin.command"]["argv"]
            for block in play["tasks"]
            for task in block.get("block", [])
            if "ansible.builtin.command" in task
        ]
        (argv,) = [args for args in commands if args[:2] == ["kairos-agent", "upgrade"]]
        self.source = Environment(undefined=StrictUndefined).from_string(
            argv[argv.index("--source") + 1]
        )

    def test_default(self):
        version = self.variables["kairos_fedora_version"]
        self.assertEqual(
            self.source.render(self.variables),
            f"oci:ghcr.io/marinatedconcrete/kairos-fedora:{version}",
        )

    def test_inventory_override(self):
        for image in (
            "example.org/custom:2.0.0",
            "example.org/custom@sha256:" + "a" * 64,
        ):
            with self.subTest(image=image):
                # Play variables take precedence over inventory variables.
                variables = {"kairos_image": image, **self.variables}
                self.assertEqual(self.source.render(variables), f"oci:{image}")


if __name__ == "__main__":
    unittest.main()
