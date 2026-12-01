#!/bin/sh

set -e

cd /mosquitto/data || exit 1
new_file="$(mktemp password.conf.XXXXXX)" || exit 1
trap 'rm -f "${new_file}"' EXIT
chmod o-rwx "${new_file}"
found=0
for username_path in password-conf-data/* ; do
    if [ ! -f "${username_path}" ]; then
        continue
    fi
    username="$(echo "${username_path}" | awk -F / -e '{print $2}')"
    password="$(cat "password-conf-data/${username}")"
    mosquitto_passwd -b "${new_file}" "${username}" "${password}"
    found=1
done
if [ "${found}" -eq 0 ]; then
    echo "No users found in password-conf-data/; refusing to write an empty password.conf" >&2
    exit 1
fi
mv "${new_file}" password.conf
trap - EXIT
chmod o-rwx password.conf
