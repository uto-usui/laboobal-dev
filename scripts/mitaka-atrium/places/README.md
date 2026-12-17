# 三鷹駅の部材を作り、前後を比較する

リポジトリのルートで実行する。区画の名前は `stairs` など、各手順書の見出しの下にある。実寸は東、上、南の順で m。ホームが高さ 0、コンコースが 6。寸法と見切れた部分は推定。

## 書き出し

[吹き抜けと同じ制作環境](../README.md#同じモデルを作る)を使う。写真は不要。次の例の `site` を差し替える。

```sh
site=stairs
blender --background --factory-startup --python-exit-code 1 --python "scripts/mitaka-$site/generate.py"
node scripts/mitaka-atrium/verify.mjs "$site"
cmp ".work/$site/$site.glb" "src/demos/mitaka-station/assets/$site.glb"
```

- [断面と配置](workshop.py)で角を丸めた板や形材を組み、面の向きに応じて半径 52 cm の遮蔽を頂点に焼く。繰り返す部材は取り付け位置、回転、寸法と色を GLB に持たせる。居合わせた人や写真の画素は使わない。
- [地肌](coatings.py)は傷、磨き目や擦れの高さから法線を作り、粗さと金属度を別のチャンネルに入れる。各区画の `surfaces.py` で配色と掲示を組む。KTX2 は GLB に内蔵する。個別の画像は `.work/<区画>/maps/` に残る。
- Blender の行末に `-- --draft` を加えると遮蔽を焼かずに形を確認できる。材質を変えたときや最終版ではこの引数を外す。中間ファイルはすべて `.work/<区画>/` に出る。検査した GLB をデモの `assets/` にコピーして使う。

## 同じ場所から撮る

[Vite で開く画面](view.js)は駅と同じ描画処理を使う。建具の比較では人を隠し、列車とエスカレーターは時刻 0 に固定。出発点は実際のページを「動きを減らす」で開き、乗客がそろったところを撮る。比較の両側はそれぞれ 1920 × 1080 px。写真と近い構図は `views.json` に、位置 3 成分、東から南に向く角、見上げる角（ラジアン）、焦点距離と切り出し上端（px）の順で記録した。縦写真を 1200 × 1600 に正規化し、横に 360 px ずつ描き足した範囲をカメラに設定した。

次の 2 つのサーバーを別の端末で動かす。更新前の Vite が残っていても、Astro が使う版を起動する。

```sh
vite_pkg=$(node -p "require.resolve('vite/package.json', { paths: [require.resolve('astro/package.json')] })")
node "$(dirname "$vite_pkg")/bin/vite.js" --host 127.0.0.1 --port 5401 --strictPort
```

```sh
pnpm build
pnpm preview --port 5402 --ignore-lock
```

[撮影スクリプト](capture.mjs)は独立した `agent-browser --session … --webgpu` を使う。改修直前の版で `before` を、改修後の版で `after` を撮る。撮影側のこのフォルダーと、区画の `views.json`、`report.json` は両方の版で同じものを使う。別ポートなら末尾に Vite のオリジン、ビルドした駅の URL の順で渡せる。

```sh
site=stairs
node scripts/mitaka-atrium/places/capture.mjs "$site" before
# 両方のサーバーを改修後の版に切り替えてから
node scripts/mitaka-atrium/places/capture.mjs "$site" after
python3 scripts/mitaka-atrium/places/sheets.py "$site"
```

[比較シート](sheets.py)は最後のコマンドでデモの `progress/` に作る。任意で `--photos .work/photos` を付けると、写真を含む別のシートも `.work/<区画>/review/` にだけ作る。撮影位置が別の参考写真はその旨を明記する。画像は圧縮前の PNG から集計する。

## 数値の意味

- [形の検査](../verify.py)は配布用の GLB を展開し、10 µm 単位で辺を照合する。曲面は各視点の最小深度と画面の端の倍率から弦のずれの上限を求める。テクスチャ密度は最大の複製倍率を含め、各三角形の最も粗い方向で測る。遠景も 1,024 px/m で判定する。
- [GPU 上の検査](../measure.js)は全材質の最上位ミップを読み、色係数を掛けた sRGB の範囲、法線と粗さの標準偏差を調べる。粗さの値は各マップ全体の標準偏差の最小と最大。金属度は粗さと同じテクスチャの青成分を使う。
- [表面の粗さ](roughness.js)はマップの一部分だけを使う部品も含めて調べる。複製前の三角形の面積に応じて、材質ごとに 24,576 点を取り、各点の UV をシェーダーと同じ回数で繰り返す。その位置を含む最上位のテクセルから粗さを読んだ。標準偏差は撮影時に保存する `after/gpu.json` の `surfaceSD` にある。
- [照明の検査](check.js)は `report.json` の視点で対象を 960 × 540 の浮動小数点バッファに描く。発光体と透明部を隠した受け面で、局所照明の寄与だけを切り替えて線形輝度の平均を比較する。白飛びと黒つぶれは別に、最終画像の RGB がすべて 255 またはすべて 0 の画素を数える。
- 三角形と描画回数は乗客を除く駅と車両を、視野外も含め 1 回描いた合計。床の映り込み用の再描画は含めない。旧部材は他の部材とまとめて描いていたため、旧三角形数は新 GLB の数から駅の純増を引いた値。描画回数は駅の合計と新しい区画単独を記録した。
- 読み込み量はビルドしたページを開き、通信が落ち着いた後のナビゲーションと HTTP リソースの `encodedBodySize` の合計。1 MB は 1,000,000 バイト。画像のサムネイルや検査用のファイルは画面の読み込み量に含めない。

## 売り場の作り方

[売り場の座標](display.py)は客から見た右、上、通路側を正にした。袋や料理は断面から表皮をつなぎ、三角形の辺の中点と 2 倍に刻んだ形の差から分割数を決める。折り返した布は端をふさいで、裾側の波を深くした。小さな食材や錠は、周囲の壁から受ける影とは別に、[部品ごとの遮蔽](occlusion.py)を 37 mm の範囲で調べる。

[箱文字](lettering.py)はヒラギノ角ゴシックを通常の書体として使い、Blender で 1.1〜1.4 mm の縁を付ける。細い画の先が丸めで消えないよう原点の近くで作り、壁への取り付け位置を GLB に持たせる。輪郭を 44〜112 分割した面に対し、128 分割かつ縁の分割数を倍にした頂点からの最短距離を調べ、最大値に 25% と 2 µm を加えてずれを見積もる。

## 12 月 17 日の写真と照らし合わせる

この日の比較には `--survey` を付ける。以前の撮影と区別して、`.work/<区画>/review/survey/` に前後の画面と計測結果を置く。カメラは各区画の `views.json`、比較する視点の一覧と撮影時刻は `survey.json` にある。時刻は開始からの秒数で、指定がなければ 0 秒。列車の有無を写真に合わせた場合も、駅全体の枚数と描画回数は 0 秒でそろえる。

```sh
site=gates
node scripts/mitaka-atrium/places/capture.mjs "$site" before --survey
# 変更後の駅に切り替えてから撮る
node scripts/mitaka-atrium/places/capture.mjs "$site" after --survey
python3 scripts/mitaka-atrium/places/sheets.py "$site" --survey
```

横長の写真は幅を 1920 px にそろえて上下から 180 px ずつ除き、縦長の写真は比較する中央 1200 px を上と同じ方法で切り出す。公開用には画角を切り詰める前の描画だけを 2 枚並べる。写真を含む手元のシートが必要な場合だけ、最後のコマンドに `--photos .work/photos` を追加する。写真は GLB と掲示の生成には使わない。
