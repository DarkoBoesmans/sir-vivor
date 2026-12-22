#!/usr/bin/env bash
# Leest de wereld, bouwt de site en zet ze online als er iets veranderde.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p .cache
exec 9>.cache/slot
flock -n 9 || { echo "Er loopt al een update"; exit 0; }

git pull -q --rebase --autostash origin main
python3 sync/sync.py

merk=$( (git rev-parse HEAD:site HEAD:sync; find site/public/data -type f -print0 | sort -z | xargs -0 sha1sum) | sha1sum | cut -c1-40)
if [[ "$(cat .cache/gepubliceerd 2>/dev/null)" == "$merk" ]]; then echo "Niets nieuws"; exit 0; fi

(cd site && npm run -s build >/dev/null)
python3 sync/controle.py

git add logboek.json kaarten.json
git diff --cached --quiet -- logboek.json kaarten.json || git commit -qm "Logboek bijgewerkt" -- logboek.json kaarten.json
git push -q origin main

# gh-pages is telkens één verse commit, zodat foto's de geschiedenis niet opblazen
oorsprong=$(git remote get-url origin)
naam=$(git config user.name); mail=$(git config user.email)
tijdelijk=$(mktemp -d)
trap 'rm -rf -- "$tijdelijk"' EXIT
cp -r site/dist/. "$tijdelijk/"
touch "$tijdelijk/.nojekyll"
git -C "$tijdelijk" init -q -b gh-pages
git -C "$tijdelijk" add -A
git -C "$tijdelijk" -c user.name="$naam" -c user.email="$mail" commit -qm "Site $(date +%F\ %R)"
git -C "$tijdelijk" -c credential.helper='!gh auth git-credential' push -qf "$oorsprong" gh-pages
echo "$merk" > .cache/gepubliceerd
echo "Online gezet"
