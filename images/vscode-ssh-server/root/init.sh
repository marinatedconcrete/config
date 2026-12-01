#!/usr/bin/env bash
set -ex

# Use a different host key for each machine.
CONFIG_HOST_KEY_PATH=/config/ssh_host_ed25519_key
# If the configuration directory has no host key, generate one.
if [ ! -f $CONFIG_HOST_KEY_PATH ]; then
    echo "No ssh host key found. Generating new key into $CONFIG_HOST_KEY_PATH"
    ssh-keygen -t ed25519 -N '' -q -f $CONFIG_HOST_KEY_PATH
fi

# Get the authorized keys.
AUTHORIZED_KEYS_PATH=/home/dev/.ssh/authorized_keys
if [ ! -f $AUTHORIZED_KEYS_PATH ]; then
    echo "No authorized keys found. Grabbing new keys from $AUTHORIZED_KEYS_URL"
    curl --location --fail "$AUTHORIZED_KEYS_URL" -o $AUTHORIZED_KEYS_PATH
    if [ -n "${AUTHORIZED_KEYS_SHA256:-}" ]; then
        computed="$(sha256sum $AUTHORIZED_KEYS_PATH | cut -d ' ' -f 1)"
        if [ "$computed" != "$AUTHORIZED_KEYS_SHA256" ]; then
            echo "Authorized keys hash mismatch: expected $AUTHORIZED_KEYS_SHA256, got $computed" >&2
            rm -f $AUTHORIZED_KEYS_PATH
            exit 1
        fi
    fi
    chmod 600 $AUTHORIZED_KEYS_PATH
else
    echo "Authorized keys already present. Skipping download."
fi

echo "Authorized keys:"
cat $AUTHORIZED_KEYS_PATH

# Run sshd with the host key from the configuration directory.
/usr/sbin/sshd -D -h $CONFIG_HOST_KEY_PATH
