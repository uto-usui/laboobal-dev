# ホームの光を計算する

リポジトリのルートから Node.js 26 と Blender 5.2 で実行します。Python で使う NumPy は Blender に付属しています。

```sh
node scripts/mitaka-light/export.mjs
blender -b --factory-startup --python-exit-code 1 -P scripts/mitaka-light/bake.py
blender -b --factory-startup --python-exit-code 1 -P scripts/mitaka-light/pack.py
pnpm exec biome format --write src/demos/mitaka-station/next/light/light.json
```

1. ホームと階段の GLB から形と基本色を読み、模様の平均色を掛けます。駅と同じ関数で橋、床、架線の梁や周囲の建物を加えます。反射は拡散面で近似し、ガラスには光を通します。列車と人は時刻で位置が変わるため含めません。
2. 空間の各点に 6 方向、床に上向きの白い面を置き、Cycles で光を計算します。太陽だけを点け、直射と照り返しを別々に求めた和が同時に計算した値と一致するか確かめます。次に太陽を消して、空と蛍光灯を別々に点け、直接光と間接光を計算します。空はデモの西と天頂の色を使い、雲を省き、稜線の高さを一定にします。
3. 西日の直射は描画時に影と一緒に求めるので、照り返しと空と蛍光灯の分だけを保存します。強さは `pack.py` の `strengths` で調整できます。部材の中や全方向が暗い空洞の格子点は、最も近い有効な点から 6 方向をまとめて補います。屋根より上にある点は、同じ位置の屋根の下の値で埋めます。床はホームごとに、光の届かない部分をまたがずに周囲の値を平均します。橋の下では 10 cm ごとのサンプル差が目立つため、x = −36 m から東へ 2 m かけて、平均する範囲を広げます。

途中のデータは `.work/light-bake/` にあります。`direct.png` は西日の直射、`bounce.png` は西日の照り返し、`sky.png` は空、`lamps.png` は蛍光灯の光です。床を真上から見た図で、左が西、上半分が 5・6 番線、下半分が 3・4 番線です。線路の幅は省いています。

出力先は `src/demos/mitaka-station/next/light/` です。`light.json` の座標は東、上、南の順で、単位は m です。`origins` は各ホームの範囲の最小座標で、各点はそこから間隔の半分だけ内側にあります。`light.bin` は格子、床の順に並びます。各配列は `order` の右端の値から順に変わります。色は白い拡散面から出る光を線形 RGB で表し、各成分をリトルエンディアンの半精度浮動小数点数で保存します。
