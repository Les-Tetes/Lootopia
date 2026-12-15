#!/usr/bin/env bash
# Sets the Status of an issue on the team's GitHub project board "Lootopia"
# (adds the issue to the board first if it is not there yet).
# Usage: bash set-status.sh <issue number> "<Backlog|Ready|In progress|In review|Done>"
# Needs a gh token with the `project` scope (`gh auth refresh -s project`).
set -euo pipefail

owner=Les-Tetes
board=1
issue=${1:?issue number required}
status=${2:?status required}

case "$status" in
  Backlog | Ready | 'In progress' | 'In review' | Done) ;;
  *) echo "Unknown status: $status" >&2; exit 1 ;;
esac

url=$(gh issue view "$issue" --repo "$owner/Lootopia" --json url --jq .url)
project_id=$(gh project view "$board" --owner "$owner" --format json --jq .id)
item_id=$(gh project item-add "$board" --owner "$owner" --url "$url" --format json --jq .id)
field_id=$(gh project field-list "$board" --owner "$owner" --format json --jq '.fields[] | select(.name == "Status") | .id')
option_id=$(gh project field-list "$board" --owner "$owner" --format json \
  --jq ".fields[] | select(.name == \"Status\") | .options[] | select(.name == \"$status\") | .id")

if [ -z "$option_id" ]; then
  echo "Status \"$status\" not found on the board" >&2
  exit 1
fi

gh project item-edit --project-id "$project_id" --id "$item_id" --field-id "$field_id" --single-select-option-id "$option_id" > /dev/null
echo "#$issue -> $status"
