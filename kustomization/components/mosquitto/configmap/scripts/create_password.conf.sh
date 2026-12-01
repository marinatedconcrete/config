#!/bin/sh

cd /mosquitto/data || exit 1
new_file="$(mktemp password.conf.XXXXXX)" || exit 1
chmod o-rwx "${new_file}"
for username_path in password-conf-data/* ; do
    username="$(echo "${username_path}" | awk -F / -e '{print $2}')"
    password="$(cat "password-conf-data/${username}")"
    mosquitto_passwd -b "${new_file}" "${username}" "${password}"
done
cat "${new_file}" > password.conf
chmod o-rwx password.conf
rm -f "${new_file}"
