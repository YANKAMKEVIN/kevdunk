#!/usr/bin/env bash
cd "$(dirname "$0")"
ls prompts/*.txt | grep -v _ADN | xargs -n1 basename | sed 's/\.txt$//' | while read -r id; do
  [[ -f "out/$id.png" ]] || echo "$id"
done | xargs -P 3 -I{} ./generer.sh {}
