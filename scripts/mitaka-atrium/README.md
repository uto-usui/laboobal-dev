# 三鷹駅の吹き抜けを書き出す

[配置と写真の読み方、改修前後の数値](../../src/demos/mitaka-station/README.md#吹き抜けを4つの視点で確かめる)はデモ側にまとめた。写真がなくてもモデルと質感を作れる。

## 同じモデルを作る

リポジトリのルートで実行する。使用したのは macOS、Blender 5.2.2、Node.js 26、Basis Universal 1.16.3、Python 3.14、NumPy 2.5.2、Pillow 12.3.0。Blender 付属の Python で形状を作り、外部の `python3` でテクスチャを描く。掲示の文字はヒラギノ角ゴシック W4・W6・W8 と Georgia Bold を使う。フォントファイルは配布しない。`basisu` にパスが通っていないときは環境変数 `BASISU` で実行ファイルを指定する。

```sh
pnpm install --frozen-lockfile
blender --background --factory-startup --python-exit-code 1 --python scripts/mitaka-atrium/generate.py
node scripts/mitaka-atrium/verify.mjs
cmp .work/atrium/atrium.glb.gzip src/demos/mitaka-station/assets/atrium.glb.gzip
```

`cmp` は収録版と一致すれば何も表示しない。変更した版をデモに載せるときは `node scripts/mitaka-atrium/verify.mjs atrium --copy` で検査し、圧縮した GLB と共通の地肌をコピーする。`-- --draft` を Blender の引数の末尾に付けると、既存の素材を使い、遮蔽を焼かずに形だけ試せる。`-- --blend` を付けると圧縮前の部材を `.work/atrium/work.blend` にも保存する。葉や金具の複製、テクスチャの割り当ては最後の梱包時に行う。

- [配置](../../src/demos/mitaka-station/atrium-layout.json)は東・上・南を順に x・y・z とし、ホームを高さ 0 m とした。[profiles.py](profiles.py) で断面と面取りを作り、Blender に渡すときに軸を変換する。
- [truss.py](truss.py) が鋼材と天井、[lantern.py](lantern.py) が四重灯と吊り鉢、[vines.py](vines.py) が蔓と葉、[escalator.py](escalator.py) が踏段と欄干、[gallery.py](gallery.py) が床端と掲示を作る。金具と印刷面は [assembly.py](assembly.py) で共用する。
- [textures.py](textures.py) で地肌と擦れを描き、同じ模様から法線と粗さを作る。[prints.py](prints.py) は図形と文字で垂れ幕や案内を組む。途中の PNG と KTX2 は `.work/atrium/maps/` に残る。
- [bounce.py](bounce.py) は静止物の三角形に対して半径 52 cm の範囲に光を遮る物があるか調べ、表面の向きに応じた遮蔽を頂点色に焼く。葉は近くの葉柄の密度から内側の暗さを決める。
- [pack.mjs](pack.mjs) で UV と面の順に沿って接線を求める。Blender で並列計算した接線には実行ごとにわずかな丸めの違いが出るため、書き出した後に順番を固定して計算する。画像には `KHR_texture_basisu`、頂点と索引には `EXT_meshopt_compression`、葉・踏段・金具の配置には `EXT_mesh_gpu_instancing` を使う。[各区画で使う地肌と配布ファイル](places/README.md#形と地肌のまとめ方)は別の手順書にまとめた。

## 検査する

[verify.mjs](verify.mjs) は圧縮した GLB から頂点、索引とテクスチャの寸法を読み戻す。[verify.py](verify.py) は UV と実寸の対応から最も粗い方向の密度を求める。複製する部材は最大の拡大率で調べる。UV や材質の境で頂点が分かれるので、位置を 10 µm 単位で照合し、対にならない辺も数える。

曲面は円弧の半径、分割角、二次ベジエ曲線の制御点から弦との差を見積もる。部材の範囲から各カメラで見える最小深度を求め、画面の端での拡大率を掛けた上限を使う。踏段の頭上は [belt.ts](../../src/demos/mitaka-station/belt.ts) の経路に沿って片側 201 か所、幅 1 m、奥行き 15 cm で調べる。検査結果は `.work/atrium/quality.json`、部材別の密度は `.work/atrium/texel-density.json` に出る。

## 4 視点を撮る

[review.js](review.js) は通常の駅と同じ描画処理を呼ぶ。写真 03・06・07 に合わせたカメラの数値は [views.json](views.json) にある。`?people=1` で既存の乗客を初期状態から 6 秒進める。出発点は動きを減らした状態で、ビルドした実ページを撮る。

[撮影スクリプト](capture.mjs) は独立した `agent-browser --session … --webgpu` を開く。次の 2 つのサーバーは別々の端末で動かす。更新前の Vite が残っていても、Astro が使う版を起動する。

```sh
vite_pkg=$(node -p "require.resolve('vite/package.json', { paths: [require.resolve('astro/package.json')] })")
node "$(dirname "$vite_pkg")/bin/vite.js" --host 127.0.0.1 --port 5386 --strictPort
```

```sh
pnpm build
pnpm preview --port 5387 --ignore-lock
```

現行版の撮影は次のコマンドで行う。

```sh
node scripts/mitaka-atrium/capture.mjs after 'http://127.0.0.1:5386/scripts/mitaka-atrium/review.html?people=1' 'http://localhost:5387/mitaka-station/'
```

比較元を撮り直す場合は、作業用の空のディレクトリに基準のコミットを展開する。作業中のブランチを切り替える必要はない。

```sh
mkdir -p .work/atrium/original/scripts/mitaka-atrium
git archive f0cd207 -- astro.config.mjs package.json pnpm-lock.yaml tsconfig.json src public ':!src/demos/*/progress' | tar -xf - -C .work/atrium/original
cp scripts/mitaka-atrium/{review.html,review.js,views.json,measure.js,baseline.js} .work/atrium/original/scripts/mitaka-atrium/
ln -s ../../../node_modules .work/atrium/original/node_modules
pnpm --dir .work/atrium/original build
pnpm --dir .work/atrium/original preview --port 5390 --ignore-lock
```

上のプレビューを動かしたまま、別の端末で実行する。

```sh
node scripts/mitaka-atrium/capture.mjs baseline 'http://127.0.0.1:5386/.work/atrium/original/scripts/mitaka-atrium/review.html?people=1' 'http://localhost:5390/mitaka-station/'
python3 scripts/mitaka-atrium/sheets.py
```

[measure.js](measure.js) は GPU が展開したテクスチャの最大解像度で色と粗さを読む。[baseline.js](baseline.js) は旧版の駅全体に分かれていた対象部材を取り出す。両版とも吹き抜けだけを視野外も含めて一度ずつ描き、描画回数と三角形を数える。[bounce-test.js](bounce-test.js) は照度格子と環境反射を保ち、リングの直接光と鏡面への映り込みだけを外して、同じ露出での平均輝度を比べる。

[比較シート](sheets.py) は標準ではデモの画面だけで作る。`--reference` に 03.jpg・06.jpg・07.jpg が入ったディレクトリを指定すると、写真を加えた版を `.work/atrium/review/atrium-*-photo.webp` に作る。公開用のディレクトリには書き込まない。
