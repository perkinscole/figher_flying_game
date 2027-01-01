#!/bin/sh
# Models everything in Blender and packs it for the web. Needs Python with "pip install bpy" (or Blender's own Python).
# build.sh planes or build.sh scenery makes only one of the two files.
set -e; cd "$(dirname "$0")/../.."; PY="${PYTHON:-python3}"; T=$(mktemp -d)
make() {
  "$PY" "tools/models/$1.py" -- "$T/$1.glb" > "$T/$1.log" 2>&1 || { cat "$T/$1.log"; exit 1; }
  grep -E '^[a-z]+\.[a-z0-9]* +[01]|^crate|triangles' "$T/$1.log" || true
  npx --yes @gltf-transform/cli@4 meshopt "$T/$1.glb" "client/src/$1.glb" --level high --quantize-position 14 --quantize-normal 10 --quantize-color 8 --quantize-texcoord 12 > /dev/null 2>&1
  ls -l "client/src/$1.glb"
}
for m in ${1:-planes scenery}; do make "$m" & P="$P $!"; done
for p in $P; do wait "$p"; done
