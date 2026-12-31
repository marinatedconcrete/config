import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// The init container runs create_password.conf.sh from the mosquitto-scripts
// ConfigMap at /scripts.  The play checks the Deployment becomes ready and the
// Service has an endpoint.  It never checks the file mode of the script volume
// or the read-only flag of the mount.  These checks read the component file
// directly.  They need no cluster and no kustomize binary.
//
// The checks read the current file layout.  A key that moves to a new indent
// fails a check, so a format change cannot skip a check without a red run.

const here = dirname(fileURLToPath(import.meta.url));
const component = join(here, "../../components/mosquitto");

function read(name) {
  return readFileSync(join(component, name), "utf8");
}

test("the script ConfigMap is 0555, not world writable", () => {
  const text = read("deployment.yml");
  assert.match(
    text,
    /^        - name: mosquitto-scripts\n^          configMap:\n^            defaultMode: 0555\n^            name: mosquitto-scripts-configmap$/m,
  );
  assert.doesNotMatch(text, /^            defaultMode: 0777$/m);
});

test("the /scripts mount is read-only", () => {
  const text = read("deployment.yml");
  assert.match(
    text,
    /^            - mountPath: \/scripts\n^              name: mosquitto-scripts\n^              readOnly: true$/m,
  );
});
