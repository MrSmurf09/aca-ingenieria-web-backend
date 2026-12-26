#!/usr/bin/env bash
# Prepares a fresh Ubuntu 24.04 EC2 instance to run the stack with Docker Compose.
# Run once as root on the server: sudo bash provision-ec2.sh
# Idempotent: running it again changes nothing that is already in place.
set -euo pipefail

# A fresh instance runs unattended-upgrades at first boot and holds the apt lock: wait for it instead of failing.
APT="apt-get -o DPkg::Lock::Timeout=600 -y"

SWAP_GB="${SWAP_GB:-2}"
APP_USER="${APP_USER:-ubuntu}"
APP_DIR="${APP_DIR:-/opt/aca-conjunto}"

log() { printf '[provision] %s\n' "$1"; }

log "Swap of ${SWAP_GB} GB (safety net for memory spikes)"
if ! swapon --show | grep -q '/swapfile'; then
  fallocate -l "${SWAP_GB}G" /swapfile
  chmod 600 /swapfile
  mkswap /swapfile >/dev/null
  swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
sysctl -w vm.swappiness=10 >/dev/null
echo 'vm.swappiness=10' > /etc/sysctl.d/99-swappiness.conf

log "Docker Engine and Compose plugin from Docker's official apt repository"
if ! command -v docker >/dev/null 2>&1; then
  export DEBIAN_FRONTEND=noninteractive
  $APT update
  $APT install ca-certificates curl gnupg
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  . /etc/os-release
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu ${VERSION_CODENAME} stable" \
    > /etc/apt/sources.list.d/docker.list
  $APT update
  $APT install docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi
systemctl enable --now docker
usermod -aG docker "${APP_USER}"

log "Docker log rotation (the disk is small)"
cat > /etc/docker/daemon.json <<'JSON'
{ "log-driver": "json-file", "log-opts": { "max-size": "10m", "max-file": "3" } }
JSON
systemctl restart docker

log "Unattended security updates"
$APT install unattended-upgrades >/dev/null

log "App directory ${APP_DIR}"
install -d -o "${APP_USER}" -g "${APP_USER}" -m 750 "${APP_DIR}"

log "Done: $(docker --version), $(docker compose version)"
