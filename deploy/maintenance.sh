#!/usr/bin/env bash
# Switches the update page on the server. Instant: no restart and no database involved.
#   backend/deploy/maintenance.sh on      show the update page to everybody except people with the bypass link
#   backend/deploy/maintenance.sh off     open the site to everybody
#   backend/deploy/maintenance.sh link    print the private link that lets a person in while the page is on
#   backend/deploy/maintenance.sh status
# Needs: ssh access with ~/.ssh/aca-conjunto.pem. Defaults to the project's server; override with SERVER and HOST.
set -euo pipefail

SERVER="${SERVER:-3.14.24.152}"
HOST="${HOST:-3-14-24-152.nip.io}"
KEY="${SSH_KEY:-$HOME/.ssh/aca-conjunto.pem}"
DIR=/opt/aca-conjunto
SSH=(ssh -i "${KEY}" -o StrictHostKeyChecking=accept-new "ubuntu@${SERVER}")

case "${1:-status}" in
  on)
    "${SSH[@]}" "mkdir -p ${DIR}/maintenance && touch ${DIR}/maintenance/on"
    echo "Update page ON. Everybody sees it except people who open the bypass link (maintenance.sh link)."
    ;;
  off)
    "${SSH[@]}" "rm -f ${DIR}/maintenance/on"
    echo "Update page OFF. The site is open to everybody."
    ;;
  link)
    TOKEN="$("${SSH[@]}" "grep '^MAINTENANCE_TOKEN=' ${DIR}/.env.production | cut -d= -f2-")"
    echo "https://${HOST}/?bypass=${TOKEN}"
    echo "(opens the app for 12 hours on that browser; do not publish it)"
    ;;
  status)
    "${SSH[@]}" "test -f ${DIR}/maintenance/on" && echo "Update page: ON" || echo "Update page: OFF"
    ;;
  *)
    echo "usage: maintenance.sh on|off|link|status" >&2
    exit 2
    ;;
esac
