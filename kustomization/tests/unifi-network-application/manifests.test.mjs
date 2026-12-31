import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// The statefulset runs the init-mongo and shutdown scripts from the
// mongodb-scripts ConfigMap at /scripts.  The play checks the StatefulSet
// becomes ready and the Service has an endpoint.  It never checks the file
// mode of the script volume or the read-only flag of the mount.  These checks
// read the component file directly.  They need no cluster and no kustomize
// binary.
//
// The checks read the current file layout.  A key that moves to a new indent
// fails a check, so a format change cannot skip a check without a red run.

const here = dirname(fileURLToPath(import.meta.url));
const component = join(here, "../../components/unifi-network-application");

function read(name) {
  return readFileSync(join(component, name), "utf8");
}

test("the script ConfigMap is 0555, not world writable", () => {
  const text = read("statefulset.yml");
  assert.match(
    text,
    /^        - configMap:\n^            defaultMode: 0555\n^            name: una-mongodb-scripts-configmap$/m,
  );
  assert.doesNotMatch(text, /^            defaultMode: 0777$/m);
});

test("both /scripts mounts are read-only", () => {
  const text = read("statefulset.yml");
  const mounts = text.match(
    /^            - mountPath: \/scripts\n^              name: mongodb-scripts\n^              readOnly: true$/gm,
  );
  // The mongodb container and the init-mongodb init container both mount it.
  assert.equal(mounts?.length, 2);
});
