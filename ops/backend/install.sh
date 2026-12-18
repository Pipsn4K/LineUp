#!/usr/bin/env bash
set -Eeuo pipefail

if [[ $EUID -ne 0 ]]; then
  echo "Run as root." >&2
  exit 1
fi
here=$(cd "$(dirname "$0")" && pwd)
if [[ ! -e /opt/lineup ]]; then
  git clone https://github.com/Pipsn4K/LineUp.git /opt/lineup
elif [[ ! -d /opt/lineup/.git ]]; then
  echo "/opt/lineup exists and is not a Git checkout." >&2
  exit 1
fi
mkdir -p /var/lib/lineup-deploy
chmod 700 /var/lib/lineup-deploy
install -m 755 "$here/deploy.sh" /usr/local/sbin/lineup-deploy
install -m 644 "$here/lineup-deploy.service" /etc/systemd/system/lineup-deploy.service
install -m 644 "$here/lineup-deploy.timer" /etc/systemd/system/lineup-deploy.timer
systemctl daemon-reload
echo "Installed. Deployment remains inactive until data migration is complete."
