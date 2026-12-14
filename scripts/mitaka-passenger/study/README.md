# 設定画 11 の目と髪を Blender で比べる

[顔の 4 方向](../../../src/demos/mitaka-station/progress/m74/heads.webp)・[全身](../../../src/demos/mitaka-station/progress/m74/full.webp)・[目と眉](../../../src/demos/mitaka-station/progress/m74/eyes.webp)・[肌の条件比較](../../../src/demos/mitaka-station/progress/m74/skin.webp)を Cycles で描きました。ここでは [従来の頭部](../hero/fit.py)を使っています。駅が読み込む GLB は書き換えません。

## 目と眉

設定画の正面から MediaPipe で 478 点を検出し、両瞳の傾きを除いてから、瞳間が既存の頭の 62 mm になるように換算しました。片目につき上下 16 点（目頭と目尻を共有）、眉は上下 5 点ずつを [eyes11.json](eyes11.json) に収めています。撮影時の笑顔で細くなった目も含む推定です。

[上下の曲線](../eye_shape.py)を左右別に補間し、まぶた、眼球の見える範囲、まつげ、角膜の縁を合わせます。眼窩の幅は従来のままです。最大の開きは本人の右目が設定画 7.40 mm、変形後 7.30 mm、左目が設定画 7.20 mm、変形後 7.12 mm でした。採寸を指定しない人は従来の曲線を使います。

測定をやり直す場合だけ、Blender の外で次を実行します。元の設定画は配布していません。

```sh
out=.work/r9
mkdir -p "$out"
curl -fL https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task -o "$out/face_landmarker.task"
uv run --python 3.12 --with mediapipe==1.3.0 --with pillow scripts/mitaka-passenger/study/landmarks.py .work/people-sheets/hires/11.jpg "$out/face_landmarker.task" "$out/eyes11.json"
```

## 本体と髪

Blender 5.2.2 と同梱のヘア用ノードを使いました。[共通の入力](../README.md)を用意し、リポジトリのルートから実行します。以下では作業ディレクトリを変えずに絶対パスを組み立てます。

```sh
study=scripts/mitaka-passenger/study
out="$PWD/.work/r9"
blender -b --factory-startup --python-exit-code 1 -P "$study/build.py" -- .work/passenger .work/people-sheets/11.jpg .work/people-sheets/hires/11.jpg "$out"
blender -b --factory-startup "$out/body.blend" --python-exit-code 1 -P "$study/assemble.py" -- "$out"
blender -b --factory-startup "$out/strands.blend" --python-exit-code 1 -P "$study/render.py" -- "$out/heads" --size 1280 --samples 256 --save
blender -b --factory-startup "$out/strands.blend" --python-exit-code 1 -P "$study/render.py" -- "$out/full" --size 2048 --samples 96 --full
```

- [build.py](build.py) は顔と服を作ります。比較用に `--common-eyes` を加えると従来の目と眉で作ります。通常版とは出力先を分けてください。
- [assemble.py](assemble.py) は [R7c の生え際](../hero/hair.py)の内側に 109,480 本の [ヘアカーブ](groom.py)を置きます。頭の中心から死角になる襟足は水平方向に頭皮を探します。地の髪、襟足、浮き毛、前髪の 4 組に Clump Hair Curves と Hair Curves Noise を付け、各モディファイアを切り替えて根元が動かず毛先が動くことを検査します。
- [render.py](render.py) は Principled Hair BSDF とランダムウォークの表面下散乱を使います。設定画の正確なレンズ情報はないため、正投影の画角を頭部 33.5 cm、全身 192.6 cm に合わせました。斜めは胴体を約 35 度、顔を反対へ約 9 度向けています。`--save` で最初の角度の照明・カメラ付きシーンを保存します。

## 肌の比較

左右の頬と口元に笑顔の色が残るため、写真のコントラストと高周波の強調を外しました。写真から光を推定して取り除く処理はまだ行っていません。明るさから作る凹凸を外しても、手続き的な毛穴、ひげ、しわの起伏は残ります。

[比較画像](../../../src/demos/mitaka-station/progress/m74/skin.webp)の左は前回の肌の画像を今回の形に載せたもの、中央は色の強調を外したもの、右は写真由来の凹凸も外したものです。中央と右は同じ色を使います。

```sh
blender -b --factory-startup --python-exit-code 1 -P "$study/build.py" -- .work/passenger .work/people-sheets/11.jpg .work/people-sheets/hires/11.jpg "$out" --photo-relief
blender -b --factory-startup "$out/strands.blend" --python-exit-code 1 -P "$study/render.py" -- "$out/no-relief" --size 960 --samples 160 --angles eye cheek
blender -b --factory-startup "$out/strands.blend" --python-exit-code 1 -P "$study/render.py" -- "$out/relief" --size 960 --samples 160 --angles cheek --skin "$out/relief.blend"
```
