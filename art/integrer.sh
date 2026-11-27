#!/usr/bin/env bash
# Convertit out/*.png en public/art/*.jpg (1600 px, qualité 82) et met à jour le manifeste.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p ../public/art
for f in out/*.png; do
  id="$(basename "$f" .png)"
  if command -v sips >/dev/null; then
    sips -Z 1600 -s format jpeg -s formatOptions 82 "$f" --out "../public/art/$id.jpg" >/dev/null
  else
    convert "$f" -resize 1600x1600\> -quality 82 "../public/art/$id.jpg"
  fi
done
ls ../public/art/*.jpg | xargs -n1 basename | sed 's/\.jpg$//' | node -e 'const l=require("fs").readFileSync(0,"utf8").trim().split("\n").filter(Boolean);require("fs").writeFileSync("../src/ui/art-manifest.json",JSON.stringify(l)+"\n")'
cat ../src/ui/art-manifest.json
