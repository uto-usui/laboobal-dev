#!/bin/sh
# 主人公の服と髪を作り直して hero.glb に入れる。リポジトリのルートで実行する。
set -eu
dir=scripts/mitaka-passenger/hero/wardrobe
work=${HERO_WORK:-.work/wardrobe}
glb=src/demos/mitaka-station/people/hero.glb
# 重みと寸法は、作り直す前の主人公から写す。
source_commit=5aa80f2
mkdir -p "$work"
export HERO_WORK="$work"
git show "$source_commit:$glb" > "$work/source.glb"
node "$dir/unpack.mjs" "$work/source.glb" "$work/src"
for step in ${*:-jacket_cut jacket_drape hood jacket_bake jacket_finish trouser_drape trouser_finish shirt strands hair}; do
  echo "== $step"
  blender -b --factory-startup --python-exit-code 1 --python "$dir/$step.py" > "$work/$step.log" 2>&1 || {
    tail -30 "$work/$step.log"
    exit 1
  }
done
echo '["Outer","Jeans","Inset","HairCards"]' > "$work/parts/index.json"
node "$dir/pack.mjs" "$work/source.glb" "$work/parts" "$glb"
