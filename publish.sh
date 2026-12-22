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

git add logbook.json
git diff --cached --quiet -- logbook.json || git commit -qm "Update logbook" -- logbook.json
git push -q origin main

# gh-pages is telkens één commit, zodat foto's de geschiedenis niet opblazen.
# De map blijft bestaan: zo gaan enkel gewijzigde bestanden over de lijn.
pages=.cache/pages
if [[ ! -d $pages/.git ]]; then
  git init -q -b gh-pages "$pages"
  git -C "$pages" config core.logAllRefUpdates false
  git -C "$pages" config credential.helper '!gh auth git-credential'
fi
rsync -a --delete --exclude=/.git site/dist/ "$pages/"
touch "$pages/.nojekyll"
git -C "$pages" remote add origin "$(git remote get-url origin)" 2>/dev/null || true
git -C "$pages" config user.name "$(git config user.name)"
git -C "$pages" config user.email "$(git config user.email)"
git -C "$pages" add -A
opnieuw=(); git -C "$pages" rev-parse -q --verify HEAD >/dev/null && opnieuw=(--amend --reset-author)
git -C "$pages" commit -q "${opnieuw[@]}" -m "Publish $(date +%F\ %R)"
git -C "$pages" push -qf origin gh-pages
git -C "$pages" gc -q --auto --prune=now
echo "$merk" > .cache/gepubliceerd
echo "Online gezet"
