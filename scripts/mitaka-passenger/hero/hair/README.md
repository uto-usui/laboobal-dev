# 主人公の髪（新しいホーム用）

[新しいホームのページ](../../../mitaka-lab/README.md)だけで使う、主人公の髪を作ります。`people/hero.glb` は書き換えません。公開中のデモの髪は [wardrobe/hair.py](../wardrobe/hair.py) で作ったもののままです。

URL に `hair=old` を付けると、今の髪に戻ります。髪のファイルを読み込めなかったときや、`hair.bin` が途中で切れていたときも、今の髪で続けます。

## 作り直す

リポジトリのルートで実行します。Blender（付属の Python と NumPy だけを使う）と uv が要ります。乱数の種は固定してあり、同じ入力からは同じファイルができます。

```sh
mkdir -p .work/hair/src
node scripts/mitaka-passenger/hero/wardrobe/unpack.mjs src/demos/mitaka-station/people/hero.glb .work/hair/src
blender -b --factory-startup --python-exit-code 1 --python scripts/mitaka-passenger/hero/hair/grow.py -- .work/hair/src src/demos/mitaka-station/next/hair/hair.bin
uv run --no-project --with numpy --with pillow python scripts/mitaka-passenger/hero/hair/strands.py src/demos/mitaka-station/next/hair/strands.webp
```

| ファイル                 | 内容                                                                                                        |
| ------------------------ | ----------------------------------------------------------------------------------------------------------- |
| [grow.py](grow.py)       | 髪を植える。板 1 枚ごとの曲線（9 点）、面の向き、幅、画像の列、揺れやすさ、首の骨の重みを `hair.bin` に書く |
| [strands.py](strands.py) | 毛束の画像を描く。濃淡、不透明度、毛の向き、重なりの 4 枚を縦に積んだ白黒の WebP にする                     |
| `next/hair/geometry.ts`  | 曲線を板の頂点に広げ、`hero.glb` の髪と差し替える。頭皮に沿う下毛は `hero.glb` のものを引き継ぐ             |
| `next/hair/texture.ts`   | 白黒の画像から、色と不透明度、毛の向きと重なりのテクスチャを作る                                            |
| `next/hair/shader.ts`    | 髪を曲げる処理と、ホームの格子の光を使うつや                                                                |
| `next/hair/sway.ts`      | 頭の加速度と風から、毛先の動きを求める                                                                      |

位置の範囲、幅と揺れやすさの上限は、`grow.py` と `geometry.ts` の両方に書いてあります。変えるときは両方を直してください。

## 風

`next/wind.ts` の `trainWind(time, x, y, z)` は、その場所で電車から受ける風を m/s で返します。`+x` が東、`+z` が南です。体が動く速さは含まないので、服や髪が受ける風は、この値から体の速度を引いて求めます。同じ時刻と場所なら、いつも同じ値を返します。

電車の速さと、先頭と最後尾がその地点を何 m 通り過ぎたかは、`passing(track, time, x, z)` で取れます。来る前の距離は負の値です。側面の風は、先頭から離れるほど厚くなる境界層と 1/7 乗則で決めています。境界層の厚みと、最後尾のうしろの風の強さは、実測値に合わせたものではなく見積もりです。
