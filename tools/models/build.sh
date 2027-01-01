#!/bin/sh
# Models the plane parts in Blender and packs them for the web. Needs Python with "pip install bpy" (or Blender's own Python).
set -e; cd "$(dirname "$0")/../.."; PY="${PYTHON:-python3}"; T=$(mktemp -d)
"$PY" tools/models/planes.py -- "$T/planes.glb" | grep -E '^[a-z]+\.|triangles|Error|WARN' || true
npx --yes @gltf-transform/cli@4 meshopt "$T/planes.glb" client/src/planes.glb --level high --quantize-position 14 --quantize-normal 10 --quantize-color 8 --quantize-texcoord 12 > /dev/null
ls -l client/src/planes.glb
