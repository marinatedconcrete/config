import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// The redis Deployment needs a paperless Pod on the same node, and it mounts a
// ReadWriteOnce claim.  The paperless play renders this component, but it
// asserts only the paperless Pod, the paperless claims, and the connection.
// No play asserts the redis Deployment, the redis-svc Service, or the
// redis-storage claim.  The paperless play runs this file through a command
// task after its own tasks.  These checks read the component files directly.
// They need no cluster and no kustomize binary.
//
// The checks read the current file layout.  A key that moves to a new indent
// fails a check, so a format change cannot skip a check without a red run.

const here = dirname(fileURLToPath(import.meta.url));
const component = join(here, "../../components/redis");

function read(name) {
  return readFileSync(join(component, name), "utf8");
}

test("the Deployment stops the old Pod before a new one starts", () => {
  const text = read("deployment.yml");
  assert.match(text, /^apiVersion: apps\/v1$/m);
  assert.match(text, /^kind: Deployment$/m);
  assert.match(text, /^  name: redis$/m);
  // A ReadWriteOnce claim must never have two Pods at the same time.
  assert.match(text, /^  strategy:\n^    type: Recreate$/m);
});

test("the container runs as UID 999 without capabilities", () => {
  const text = read("deployment.yml");
  assert.match(
    text,
    /^      securityContext:\n^        fsGroup: 999\n^        fsGroupChangePolicy: OnRootMismatch$/m,
  );
  assert.match(text, /^            runAsNonRoot: true$/m);
  assert.match(text, /^            runAsUser: 999$/m);
  assert.match(text, /^            runAsGroup: 999$/m);
  assert.match(text, /^            allowPrivilegeEscalation: false$/m);
  assert.match(
    text,
    /^            seccompProfile:\n^              type: RuntimeDefault$/m,
  );
  assert.match(text, /^              drop:\n^                - ALL$/m);
});

test("the readiness probe checks the redis port", () => {
  const text = read("deployment.yml");
  assert.match(
    text,
    /^          readinessProbe:\n^            tcpSocket:\n^              port: 6379$/m,
  );
});

test("the Pod waits for a paperless Pod on the same node", () => {
  const text = read("deployment.yml");
  assert.match(
    text,
    /^        podAffinity:\n^          requiredDuringSchedulingIgnoredDuringExecution:$/m,
  );
  assert.match(text, /^            - topologyKey: kubernetes.io\/hostname$/m);
  assert.match(text, /^                  - key: app\.kubernetes\.io\/name$/m);
  assert.match(text, /^                    operator: In$/m);
  assert.match(text, /^                      - paperless$/m);
});

test("the container mounts the redis-storage claim at /data", () => {
  const text = read("deployment.yml");
  assert.match(
    text,
    /^        - name: redis-storage\n^          persistentVolumeClaim:\n^            claimName: redis-storage$/m,
  );
  assert.match(
    text,
    /^            - mountPath: "\/data"\n^              name: redis-storage$/m,
  );
});

test("the Service exposes port 6379 to the redis labels", () => {
  const text = read("service.yml");
  assert.match(text, /^kind: Service$/m);
  assert.match(text, /^  name: redis-svc$/m);
  assert.match(text, /^  selector:\n^    app\.kubernetes\.io\/name: redis$/m);
  assert.match(text, /^  ports:\n^    - protocol: TCP\n^      port: 6379$/m);
});

test("the claim is ReadWriteOnce with 200Mi", () => {
  const text = read("pvc.yml");
  assert.match(text, /^kind: PersistentVolumeClaim$/m);
  assert.match(text, /^  name: redis-storage$/m);
  assert.match(text, /^  accessModes:\n^    - ReadWriteOnce$/m);
  assert.match(text, /^  storageClassName: longhorn-encrypted$/m);
  assert.match(text, /^      storage: 200Mi$/m);
});

test("the container has the requests and limits that the size class needs", () => {
  const text = read("deployment.yml");
  assert.match(
    text,
    /^          resources:\n^            requests:\n^              cpu: 25m\n^              memory: 200Mi\n^            limits:\n^              cpu: 100m\n^              memory: 400Mi$/m,
  );
});

test("the kustomization pins the image digest and lists every file", () => {
  const text = read("kustomization.yml");
  assert.match(text, /^kind: Component$/m);
  // Match the version format and the digest length. Do not match a fixed
  // version, so an image update needs no test edit. A tag without a digest or
  // a short digest fails this check.
  assert.match(
    text,
    /^  - name: redis\n^    newTag: "?[0-9]+(\.[0-9]+){2}@sha256:[0-9a-f]{64}"?$/m,
  );
  for (const file of ["pvc.yml", "deployment.yml", "service.yml"]) {
    assert.match(text, new RegExp(`^  - ${file.replace(".", "\\.")}$`, "m"));
  }
});
