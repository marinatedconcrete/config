"""Tests for validate-metadata.py, the schema check of a metadata.yml file."""

import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
SCRIPT = HERE / "validate-metadata.py"
SCHEMA = HERE.parent.parent / "ansible/roles/minikube_test/files/metadata.schema.json"
TESTS_DIR = HERE.parent / "tests"
REQUIREMENTS = HERE.parent.parent / "ansible/requirements.txt"


def missing_modules():
    """Say whether this interpreter lacks jsonschema or yaml."""
    probe = subprocess.run(
        [sys.executable, "-c", "import jsonschema, yaml"],
        capture_output=True,
        text=True,
    )
    return probe.returncode != 0


# The developer runs the tests in the devcontainer, whose image installs
# ansible/requirements.txt. A machine without those packages skips the tests
# and the lint recipe reports the skip, so a pass never hides a skip.
SKIP = unittest.skipUnless(
    not missing_modules(),
    f"install the Python packages in {REQUIREMENTS.relative_to(HERE.parent.parent)}",
)


def run(metadata_text):
    """Run the script on a temporary file and return its output lines."""
    with tempfile.TemporaryDirectory() as directory:
        path = Path(directory) / "metadata.yml"
        path.write_text(metadata_text)
        result = subprocess.run(
            [sys.executable, str(SCRIPT), str(path), str(SCHEMA)],
            capture_output=True,
            text=True,
        )
    assert result.returncode == 0, result.stderr
    return result.stdout.splitlines()


@SKIP
class ValidateMetadataTest(unittest.TestCase):
    def test_a_valid_file_prints_nothing(self):
        self.assertEqual(run("podSecurity:\n  level: restricted\n"), [])
        self.assertEqual(
            run("podSecurity:\n  level: privileged\n  reason: A reason.\n"),
            [],
        )

    def test_a_missing_reason_is_reported_at_its_path(self):
        self.assertEqual(
            run("podSecurity:\n  level: privileged\n"),
            ["At podSecurity: 'reason' is a required property"],
        )

    def test_a_reason_for_a_restricted_level_is_reported(self):
        self.assertEqual(
            run("podSecurity:\n  level: restricted\n  reason: A reason.\n"),
            ["At podSecurity: False schema does not allow 'A reason.'"],
        )

    def test_a_problem_at_the_root_names_the_file(self):
        self.assertEqual(
            run("baseline\n"),
            ["At the file: 'baseline' is not of type 'object'"],
        )

    def test_an_empty_file_names_the_file(self):
        self.assertEqual(
            run(""),
            ["At the file: None is not of type 'object'"],
        )

    def test_yaml_that_does_not_parse_prints_one_line(self):
        lines = run("podSecurity: [\n")
        self.assertEqual(len(lines), 1)
        self.assertTrue(lines[0].startswith("The file is not valid YAML. "))
        self.assertNotIn("\n", lines[0])

    def test_errors_are_sorted_by_path(self):
        # The schema reports the root before the array item here, so a reader
        # that keeps the order of the errors prints the item first.
        self.assertEqual(
            run('requires: [2, "b"]\n'),
            [
                "At the file: 'podSecurity' is a required property",
                "At requires.0: 2 is not of type 'string'",
            ],
        )
        self.assertEqual(
            run('podSecurity:\n  reason: x\nrequires: ["b", 1]\n'),
            [
                "At podSecurity: 'level' is a required property",
                "At requires.1: 1 is not of type 'string'",
            ],
        )

    def test_every_metadata_yml_in_the_repository_passes(self):
        for metadata in sorted(TESTS_DIR.glob("*/metadata.yml")):
            with self.subTest(metadata=metadata.parent.name):
                self.assertEqual(
                    run(metadata.read_text()),
                    [],
                    f"{metadata} must match the schema",
                )


if __name__ == "__main__":
    unittest.main()
