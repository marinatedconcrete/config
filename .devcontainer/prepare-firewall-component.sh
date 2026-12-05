#!/usr/bin/env bash
set -euo pipefail

component=${1:?Supply the component name.}
mkdir -p "$HOME/.minikube/certs"
find /run/runner-certs -type f -name '*.crt' -exec cp -t "$HOME/.minikube/certs" {} +

# These test pods make HTTPS requests after Minikube pulls their images.
case "$component" in
    factorio)
        kind=StatefulSet
        workload=factorio-statefulset
        container=factorio-server-manager
        ;;
    docker-hub-proxy)
        kind=Deployment
        workload=docker-hub-proxy
        container=docker-hub-proxy
        ;;
    *) exit 0 ;;
esac

# Add the runner CA only to the test overlay in the CI checkout.
cp /run/runner-ca.pem "kustomization/tests/$component/runner-ca.pem"
cd "kustomization/tests/$component"
kustomize edit add configmap runner-ca --from-file=ca-certificates.crt=runner-ca.pem
cat > runner-trust.yml <<PATCH
apiVersion: apps/v1
kind: $kind
metadata:
  name: $workload
spec:
  template:
    spec:
      containers:
        - name: $container
          volumeMounts:
            - name: runner-ca
              mountPath: /etc/ssl/certs/ca-certificates.crt
              subPath: ca-certificates.crt
              readOnly: true
      volumes:
        - name: runner-ca
          configMap:
            name: runner-ca
PATCH
kustomize edit add patch --path runner-trust.yml
