import json
import sys

import yaml
from jsonschema import Draft202012Validator


def main(metadata_path, schema_path):
    with open(schema_path) as schema_file:
        validator = Draft202012Validator(json.load(schema_file))
    try:
        with open(metadata_path) as metadata_file:
            data = yaml.safe_load(metadata_file)
    except yaml.YAMLError as error:
        print(f"The file is not valid YAML. {error}".replace("\n", " "))
        return
    for error in sorted(validator.iter_errors(data), key=lambda e: [str(p) for p in e.absolute_path]):
        path = ".".join(str(part) for part in error.absolute_path) or "the file"
        print(f"At {path}: {error.message}")


main(sys.argv[1], sys.argv[2])
