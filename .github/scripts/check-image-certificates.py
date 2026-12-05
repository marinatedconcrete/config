import base64
import gzip
import hashlib
import io
import json
import pathlib
import re
import ssl
import subprocess
import sys
import tarfile

# Verify which local CA issued the inspected registry connection.
connection = subprocess.run(
    ["openssl", "s_client", "-showcerts", "-connect", "registry.npmjs.org:443",
     "-servername", "registry.npmjs.org", "-verify_return_error"],
    input=b"", capture_output=True, check=True,
)
cert_pattern = rb"-----BEGIN CERTIFICATE-----.*?-----END CERTIFICATE-----"
leaf = re.search(cert_pattern, connection.stdout, re.S).group()
issuers = []
for path in pathlib.Path("/usr/local/share/ca-certificates").rglob("*.crt"):
    result = subprocess.run(["openssl", "verify", "-no-CApath", "-no-CAstore", "-CAfile", str(path)], input=leaf, capture_output=True)
    if result.returncode == 0:
        issuers.extend(re.findall(cert_pattern, path.read_bytes(), re.S))
if not issuers:
    raise SystemExit("Could not identify the runner's local inspection CA.")
markers = []
for pem in issuers:
    der = ssl.PEM_cert_to_DER_cert(pem.decode())
    markers.extend([pem.splitlines()[-3], der[-64:]])
    print("Checking CA fingerprint", hashlib.sha256(der).hexdigest(), file=sys.stderr)

# Docker lists each image layer and configuration file in manifest.json.
checked = set()
required = set()
with tarfile.open(fileobj=sys.stdin.buffer, mode="r|") as archive:
    for entry in archive:
        if not entry.isfile():
            continue
        name = pathlib.PurePosixPath(entry.name).as_posix()
        data = io.BufferedReader(archive.extractfile(entry))
        if name == "manifest.json":
            for image in json.load(data):
                if not image["Layers"]:
                    raise SystemExit("The image has no layers.")
                required.update([image["Config"], *image["Layers"]])
            continue
        header = data.peek(512)
        if header.startswith(b"\x1f\x8b"):
            data = gzip.GzipFile(fileobj=data)
        elif header.startswith(bytes.fromhex("28b52ffd")):
            raise SystemExit("Cannot inspect a zstd layer.")
        elif header[257:262] != b"ustar" and not header.lstrip().startswith(b"{"):
            continue
        tail = b""
        while block := data.read(1024 * 1024):
            chunk = tail + block
            if any(marker in chunk for marker in markers):
                raise SystemExit(f"Found a runner certificate in {name}.")
            tail = chunk[-128:]
        checked.add(name)
if not required or required - checked:
    raise SystemExit(f"Incomplete image inspection: {sorted(required - checked)}")
print("Checked all image configurations and layers.")
