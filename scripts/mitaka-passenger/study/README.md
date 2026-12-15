# 設定画から駅の人物を作る

## 人物を一人足す手順

[11 番の主人公](profiles/11.json)、[18 番の乗客](profiles/18.json)、[33 番の乗客](profiles/33.json)、[35 番の乗客](profiles/35.json)の例があります。番号ごとに 1 つの JSON で作り分けます。切り出し、組み立て、駅への反映は [person.py](person.py) にまとめました。以下はリポジトリのルートで 18 番を作り直す例です。新しい番号では、その人に近い設定ファイルを複製し、少なくとも番号、出力名、当てはめ結果の場所、採寸値を変えます。斜めの確認用の姿勢は `pose` に体、首、頭の順で左右の回転をラジアンで指定します。

### 1. 設定画を用意し、顔の範囲を決める

背景と光が均一な、正面、斜め、真横、背面の順に並んだ全身画を使います。正方形の高解像度版を `.work/people-sheets/hires/18.jpg` に置きます。ジャケットの色を採る場合は 2048 角の原寸版も `.work/people-sheets/18.jpg` に置きます。目と眉、耳、顎の輪郭が読み取れることを確認します。

| 設定                          | 決め方                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `number`, `asset`, `flame`    | 設定画の番号、拡張子を除く固有のファイル名、`.work/colab/` の下に置く結果のフォルダ名です。                                                                                                                                                                                                                                                                                                                                                                                                  |
| `crops`, `smile`              | 左上を原点とする 3 つの正方形の左、上、右、下の画素座標です。笑っている向きだけを `smile` に列挙します。18 番は空です。                                                                                                                                                                                                                                                                                                                                                                      |
| `landmarker`, `eyes`, `brows` | 正面の顔を囲む正方形の中心 X、上端 Y、一辺の長さ、左右の目と眉の曲線、仕上げ用の眉の幅と色です。瞳間を 62 mm と仮定し、目頭から目尻に向かって測ります。眉尻の細さと毛の流れは別に確認します。                                                                                                                                                                                                                                                                                                |
| `reference`, `fit`            | 下地の切り出し幅と高さは原寸の `size` です。左端 3 個と上端、切り出し内での正面の目印、目と眉を隠す楕円、頬の参照点を指定します。`anchors` は元の頭と仮合わせ後の点の組です。単位は mm、Y が上、Z が前です。FLAME に移す前の大まかな形を決めます。                                                                                                                                                                                                                                           |
| `hair`                        | `line` は方位角と生え際の仰角の対応です。単位はラジアンです。`raised` は前髪を上げて `trim` で生え際を調整し、`fringe` は `ends` で横位置ごとの毛先の高さを mm で指定します。後者は持ち上げる高さ、横への流れ、襟足の毛の長さを `lift`、`sweep`、`fall` に m で指定し、`density` で額の見え方を調整します。`waves` は `length` で後ろの毛先の高さ、`wave` でうねりの幅を指定します。`part` は分け目の X 座標で、単位は m です。`cards` は部位ごとに内・中・外の 3 層に配る板の目標枚数です。 |
| `skin`, `clothes`             | 投影色、照明を除いた反射色、首や頬の色差、涙袋の高さ・深さ・明暗、駅での照明への応答を調整します。服と靴は `jacket`、`shirt`、`winter`、`wrap` の 4 組です。異なる髪の構造や服の型が必要なら、その作り方は別に追加します。                                                                                                                                                                                                                                                                   |

```sh
study=scripts/mitaka-passenger/study
number=18
uv run --with pillow "$study/person.py" "$number" prepare
```

`.work/colab/input/18/` に 1024 角の顔 3 枚と `crops.json` ができます。別人の顔や隣の向きが含まれず、鼻先と顎が切れていないことを確認します。目と眉を取り直すときは次も実行し、出力を確認して設定の `eyes` に写します。自動測定の値が前髪の影に引かれている場合は正面と斜めを重ねて補正します。

```sh
curl -fL https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task -o .work/face_landmarker.task
uv run --python 3.12 --with mediapipe==1.4.0 --with pillow "$study/landmarks.py" ".work/people-sheets/hires/$number.jpg" .work/face_landmarker.task ".work/eyes-$number.json" --number "$number" --oblique
```

2 桁未満の番号も、ファイル名とフォルダ名は 2 桁にそろえます。新しい人は顔や服の近い人の設定を複製し、番号、出力名、入力範囲を先に直します。斜めの目の X 座標は `--oblique` の出力で確認します。前髪や笑みで誤検出した場合は 1024 角の斜めの画像で読み直します。

### 2. Colab で 3 方向を同時に当てはめる

1. [flame-fit.ipynb](flame-fit.ipynb) を Colab で開き、GPU ランタイムに接続します。自分で利用許諾を得た FLAME 2020・2023 の zip を用意します。配布物には含めません。
2. Drive を使うなら `MyDrive/mitaka-colab/flame/` に 2 つの zip を、`MyDrive/mitaka-colab/input/18/` に切り出した 4 ファイルを置きます。手順 2 の入力方法を `upload` にして直接選ぶこともできます。`SHEET` を 18 にして上から順に実行します。
3. 手順 7 で正面、斜め、真横の順を確かめます。手順 9 では 3 方向で形を共有し、表情と向きは別に解きます。手順 10 の重ね合わせで鼻先、顎、目の位置を確認します。
4. 手順 11 の zip を設定の `flame` に対応する場所に展開します。18 番は `.work/colab/out-flame18/` です。下の階層を含めて `flame_canonical.ply` が 1 つだけになるようにします。同じフォルダに `posed_*.ply`, `camera_*.json`, `crop.json`, `crops.json`, `views.json` が必要です。切り出しを変えたら古い結果を使わずにやり直します。

元画像、モデル本体、当てはめた網目と実行済みノートブックは手元で管理し、コミットしません。

### 3. 表情、髪、確認用の位置を設定する

- `smile` は笑顔の向きの一覧です。無表情を作るときは中立の面を使い、笑っていない向きの色を優先します。3 方向とも笑顔で閉じた口角を保つ場合は、組み立て前に[表情の転写](#全方向が笑顔のとき)を読み、`fit.mouth_anchors` と `fit.oblique_corners` を組で決めます。後から `smile_lift` を重ねません。歯が見える場合には、この口の閉じ方は使えません。
- 長いウェーブは[長い髪の作り方](#長い髪の作り方)に沿って毛束と生え際を分けて設定します。`inspection` に接写の高さ `target`、写す縦幅 `span`、目を覆わないことを調べる場合は `eye`、耳を隠す場合だけ `ears` を指定します。単位は m です。目と耳の座標は[歩行中の検査](#耳と前髪の検査)で説明します。
- `inspection.bounds` と `inspection.threshold` は髪の採寸用です。隣の人物が入る場合は横の検査範囲を、背景の色が違う場合は明度の境を調整します。

### 4. 手元で組み立て、4 方向から見る

[MPFB と 100STYLE の入力](../README.md#glb-を作り直す)、Blender 5.2、Node.js と `basisu` が必要です。共通の入力は `.work/passenger` に置きます。ほかの場所を使う場合は `--input`、番号別の作業場所を変える場合は `--out`、圧縮コマンドの場所は環境変数 `BASISU` で指定できます。

```sh
python3 "$study/person.py" "$number" build
```

この 1 回で仮合わせ、FLAME への転写、3 方向からの肌の投影、ヘアカーブ、Cycles 撮影、カードと法線の焼き付け、GLB 書き出し、KTX2・meshopt 圧縮まで進みます。途中で止めて見るなら `build` の代わりに `preview`、確認後に `pack` を実行します。設定を直したら `build` からやり直します。

- `.work/portraits/18/pics/` に出る 4 枚はカードにする前の毛の線です。額をどこまで覆うか、後頭部の丸み、もみあげ、襟足と耳の位置を見ます。耳や涙袋の最終調整はこのあとです。
- 最終形は `cards.blend`、配布用のファイルは `packed/sheet18.glb` です。画像の明るさや色は駅の光でも確認します。ここまで駅のファイルは変わりません。

### 5. ブラウザと駅で確認する

```sh
python3 "$study/person.py" "$number" install
node node_modules/.pnpm/vite@*/node_modules/vite/bin/vite.js --port 5317 --strictPort
```

`install` は設定と GLB の印、サイズと骨を確認し、`src/demos/mitaka-station/people/` の該当モデルを更新した後、全員分の共通データと近景用の画像をまとめ直します。確認用の [単体ページ](http://localhost:5317/scripts/mitaka-passenger/?sheet=18&location) で `view(0)`、`view(45)`、`view(90)`、`view(180)` の順に見ます。`atStation("gate", 0, 0.72, 1.46)` と `atStation("platform", 0, 0.72, 1.46)` で改札と西日の色、角膜の反射を比べます。

同じ作業場所を使って次の確認を実行します。Vite は起動したまま、別のターミナルで番号を指定します。別のポートなら `--origin`、組み立て時に作業場所を変えた場合は同じ `--out` を渡します。

```sh
study=scripts/mitaka-passenger/study
number=18
uv run --python 3.12 --with mediapipe==1.4.0 --with pillow "$study/person.py" "$number" inspect
```

1. まず [輪郭](#顔が丸く見えるときに確かめること)を計算し、`outline.html` と `camera.json` を作ります。口角を転写した場合は `stage-marks.json` も見ます。
2. 次に[同じ投影での撮影](#同じ-glb-でカメラと光を別々に比べる)と[目印の採寸](#同じ投影で目口眉と肌を確かめる)を行います。設定画と GLB にそれぞれ目印を重ねた `ref-front.png` と `ref-three_quarter.png`、`landmarks.json`、主改札の `lighting/station.png` を見ます。
3. `waves`、`straight` の人と `inspection.bounds` を指定した人は[髪の外形](#長い髪の外形と目元を確かめる)も測ります。`inspection` に設定した部位の歩行検査が続きます。目印の検出は光や髪でずれるので、採寸図を拡大し、服や隣の人が外縁に混ざっていないことを確認します。設定画入りの画像は手元だけで扱います。
4. 主改札と西日の光で正面、斜め、真横、背面を撮り、歩行時の襟や肩と髪の重なり、裾と脚、靴底の接地も見ます。設定を直した場合は `build`、`install`、`inspect` をやり直します。
5. 形の採寸が通ったら、設定画と駅の正面・斜め・横・背面を顔と全身で並べ、[肌と目元の見え方](#肌と目元の見え方)も照合します。設定画と並べて別人に見えるときは、顔の形を再調整する前に、肌の飽和、まつ毛が隠れていないか、髪の重なりを調べます。写真や設定画の入った比較は手元だけに置きます。

11 番、18 番、33 番、35 番は駅にも反映されます。新しい人物の駅での配役は [station-passengers.ts](../../../src/demos/mitaka-station/people/station-passengers.ts) で行います。既存の人を置き換える場合は先に通常の配役を決め、ほかの人がずれないようにします。個別の描画を使うかどうかは GLB の `asset.extras.portrait.version` で決めます。印のない乗客は従来の描画です。

```sh
python3 -m unittest discover -s scripts/mitaka-passenger/study
node --test scripts/mitaka-passenger/outfit.test.mjs scripts/mitaka-passenger/portrait.test.mjs
pnpm verify
```

#### 駅の接写と歩行で見直す箇所

33 番の[顔と髪](../../../src/demos/mitaka-station/progress/m96/result-head.webp)、[全身](../../../src/demos/mitaka-station/progress/m96/result-full.webp)、[駅で歩く場面](../../../src/demos/mitaka-station/progress/m96/arrival.webp)は上が変更前、下が変更後です。[従来の近いカメラ](../../../src/demos/mitaka-station/progress/m96/close.webp)では左が変更前です。

1. 顔が丸く見えたら、まず `landmarks.json` の `front.sheet` と `front.model` で `widths` を比べます。両瞳の中点から下へ瞳間距離の −0.08、0.50、1.02、1.25、1.50 倍の位置に線を引き、左右の輪郭の交点を測ります。順にこめかみ、頬骨、えら、顎、顎先付近の目安です。前髪が重なる場所は検出点が内側にずれるため、`outline.json` の肌の面も確認します。33 番では顎の幅が設定画と 2 px 以内で重なったので、形を保ちました。
2. `flame.png`、`flameGate.png`、`flameSide.png` を並べます。最後は同じ投影で間接光を減らし平行光を強めたものです。鼻や髪を避け、左右の頬骨の上と下で明るさの差を測ります。正面光で平らな場合は、方向性のある影を焼き込まず、`skin.malar` で頬骨の下の反射色を少し抑えます。33 番の差は設定画が 26、正面光で 20 から 26、主改札で 22 から 28 になりました。
3. 主改札の単体ページでは、33 番は `atStation('gate', 0, 1.2, 1.52, 0.158)` で設定画に近い俯角にします。末尾は瞳に対する角度をラジアンで指定します。身長や目線の違う人は瞳の高さも確認します。角度を省くと従来の撮り方です。カメラを変えた効果と材質の差を混ぜないよう、同じカメラで変更前後を撮ります。
4. 眉とまつ毛がぼやけるときは、近景用の画像を取得した後、肌の描画時に `map` と `normalMap` に結び付いたテクスチャの一辺を調べます。33 番では 0.66 m で 3072 px、2.596 m で 1536 px でした。両方とも切り替わっていれば、被写界深度を切った同じ場面とも比べます。眉は毛の隙間から肌の赤が出るので、毛色と `brows.pigment` の下地を一緒に確認します。虹彩では点状の光と、角膜全体に映る天井を分けて見ます。
5. [指の曲がり](../../../src/demos/mitaka-station/progress/m96/hands.webp)は腕を引いた時と前へ振った時に、手のひらと指先の間を見ます。素手の設定 `relaxedHands` にだけ加える回転を調整します。前腕、手首、手の甲の色を同じ画面で採り、袖の近くや胸元を暗くせずに反射光を合わせます。手を開いたら[歩行](../../../src/demos/mitaka-station/progress/m96/walk.webp)と旋回の際に指先が裾に入らないかも確認します。

### 33 番のワンピースとサンダルを調整する

[同じ投影の顔](../../../src/demos/mitaka-station/progress/m94/projection33.webp)、主改札の光での[顔と髪](../../../src/demos/mitaka-station/progress/m94/head33.webp)と[全身](../../../src/demos/mitaka-station/progress/m94/full33.webp)、[駅での歩行](../../../src/demos/mitaka-station/progress/m94/walk33.webp)を確認できます。33 番は南の入口から広場へ向かって秒速 1.15 m で歩き、惣菜店の手前を通って戻ります。身長の資料はないので、駅では基準体の 0.96 倍にしています。

- 3 方向とも口を閉じた笑みを残します。服の下で肌の網目を省くと、同じ顔でも口角の頂点番号が変わります。33 番では 35 番の唇の中央に使った番号が顎の下を指しました。転写前の肌で両口角と合わせ目の UV と位置を照合し、`fit.mouth_anchors.skin` を選び直します。`fit.mouth_scale` で口幅を調整したときは、採色時にその倍率を戻して唇の色の境界を保ちます。
- 長い髪の下毛には共通の画像の密な部分を使います。斜めの前髪は、転写後の額とこめかみから距離を測って毛束を沿わせます。後ろ髪は服に沿って奥行きの異なる層に分け、肩と背中から離しておきます。

- [巻きワンピース](wrap.py) は胸元の合わせと腰に寄せたしわを同じ位置に集めます。身頃の下とスカートの上は腰と同じ重みを持たせ、膝下の裾は左右の太ももからすねへ重みを渡します。歩行中は正面だけでなく、脚を引くときの膝裏と、曲がるときの左右の裾も確認します。
- [ストレートの黒髪](straight.py) は背中に沿わせて肩より下を胸の骨に追従させます。斜めの前髪は眉の上から横に流し、耳の周囲は弧を描く下毛で覆います。毛先の高さは `hair.length`（床からの m）、分け目は `hair.part`（中心からの m）、色は `hair.tint` で調整します。
- `heel` は靴の設定です。`rise` は基準の足首からの上げ幅（m）、`pitch` は足首の傾き（rad）、`heel` と `ball` は足首からかかとと前足部の支点までの前後の距離（m）、`stride` は歩幅の倍率です。靴を逆に傾けて骨に取り付け、歩くときに傾きを戻します。腰と足首は同じだけ持ち上げます。支点は[歩幅の計算](../../../src/demos/mitaka-station/gait.ts)と[支持脚の固定](../../../src/demos/mitaka-station/people/passenger.ts)で共有します。
- `inspect` は目や耳を調べるときに、ヒールがあれば左右の靴の一番低い頂点も測ります。平地の歩き出し、歩行、旋回、停止の 176 フレームで、床との差が上下 2 mm 以内かを調べます。階段や走行の合格はこの検査からは判断できません。

### 顔が丸く見えるときに確かめること

[35 番の調整前後](../../../src/demos/mitaka-station/progress/m84/head35.webp)は上が R18、下が R19 です。どの段で形が変わったかと、駅でどう見えるかを分けて測ります。

1. 同じ設定で `build` と `install` を終えたら、下のコマンドを実行します。最後の引数はその人の `fit/body.blend` と `cards.blend` があるフォルダです。別の時点の GLB を混ぜると書き出しの差と区別できません。
2. [計測用スクリプト](outline.py) は正面の FLAME のカメラで、表情あり、中立、転写直後、表情と仕上げの後、[配布用 GLB から展開した肌](read-skin.mjs)を同じ 1024 角に投影します。転写時に保存した倍率と原点を戻し、各段の画像を個別に拡大縮小しません。出力した `outline.html` を開き、設定画と線を見比べます。HTML は手元の設定画を参照するため `outline.json` と一緒に作業用フォルダに残します。
3. 耳と首の側面を除くため、体の座標で Z が 71 mm より手前の三角形を使います。瞳間距離を D とし、瞳の高さから 0.5 D、1 D、1.25 D、1.5 D 下の水平線と三角形の辺が交わる位置で左右幅を測ります。ほかの体型で耳や首が入る場合は奥行きの境界も見直します。

```sh
study=scripts/mitaka-passenger/study
blender -b --factory-startup --python-exit-code 1 -P "$study/outline.py" -- 35 .work/portraits/35 1.469 325 147
```

35 番の R18 では、1.25 D 下の顎の幅は表情あり 353.8 px、中立 359.0 px、転写後 354.8 px、笑みを加えた後と GLB も 354.8 px でした。中立化の段階で少し広がり、転写で元の幅に近づきました。11 番と 18 番も、仕上げ前後と GLB でこの幅は変わりませんでした。

追加の 3 つの数は主改札で撮った正面の接写との比較用です。カメラを顔の前に水平に置き、縦 535 mm を 1180 px で撮ります。身長倍率 1 で注視点の高さ（m）、瞳の高さ（画面上端からの px）、瞳間距離（px）を指定します。別の画角では 3 つとも省略し、元のカメラの計測だけを行います。

R19 では主改札の画像を基準に顎を絞りました。しかし元の正面カメラに戻すと 311.9 px まで細くなりました。R20 でこの補正を外し、同じ投影で顎が 354.8 px に戻ることを確認しました。形はまず元のカメラで合わせ、ほかの視点で差があれば次の順で切り分けます。

#### 同じ GLB でカメラと光を別々に比べる

上で作った `camera.json` を使います。撮影者が見た設定画の焦点距離は不明です。ここでは FLAME の当てはめで求めた正面の位置・姿勢・焦点距離・主点を再現します。GLB の原点と縮尺に戻したカメラで全頂点を投影し、肌の色を焼いたときのカメラと 0.001 px 以内で重なることを検査します。

Vite を起動したまま別のターミナルで実行します。11 番、18 番も同様に作業フォルダの番号を替えます。

```sh
node scripts/mitaka-passenger/study/compare-light.mjs .work/portraits/35 http://localhost:5317
```

[比較用の撮影](compare-light.js) は、作業フォルダの `lighting/` に次の画像を出します。実際の駅で撮った `station.png` 以外は、無地の背景と一定の露出に固定します。比較用の照明やカメラは駅本体には入りません。

1. `flame.png` と設定画を同じ範囲で並べます。眉、眼球の開き、顎の幅は元のカメラと柔らかい正面光で確かめます。同じカメラで主改札の照明に替えたのが `flameGate.png` です。
2. 柔らかい光を保ち、従来の主改札のカメラ `soft.png`、75 mm 相当でほぼ同じ大きさに写す `portrait.png`、さらに元の目線に対する高さと左右の角度に合わせる `matched.png` を見ます。`matchedGate.png` は最後の条件で主改札の光に戻した画像です。画角を計算するときは 35 mm 判の縦 24 mm を正方形の縦に合わせています。
3. 従来のカメラを保ち、`soft.png`、主改札の光の `gate.png`、間接光を弱め平行光を強めた `shadow.png` を並べます。`uncovered.png` は毛束の板だけを隠し、`noLash.png` はまつ毛だけを隠した確認用です。最後に駅の背景と自動露出を含む `station.png` を見ます。

主改札の比較カメラは被写体の基準面まで 2.55 m です。35 番は縦 535 mm が写り縦画角は約 12.0 度（約 114 mm 相当）、11 番と 18 番は 335 mm で約 7.5 度（約 183 mm 相当）です。いずれも望遠側です。画角を変えても、同じ点から同じ向きで撮って中央を切り出すだけなら顔の遠近感は変わりません。

`outline.py` は目の UV から両瞳に近い頂点を取り、傾きを除いて瞳間距離で幅を割ります。元の角度と主改札の角度のそれぞれで、両方の距離からの比率を表示します。35 番は元のカメラが瞳より約 4.3 度上、主改札では約 2.7 度下でした。顎幅と瞳間距離の比は元の 1.63 から、元の角度のまま離れると 1.72、主改札の角度でも撮ると 1.82 になりました。11 番と 18 番では距離と角度の変化がほぼ相殺されました。

[35 番の光の比較](../../../src/demos/mitaka-station/progress/m85/light35.webp)では、白目の暗さと顔の縁の陰の薄さも確認しました。`skin.occlusion` を指定した人は、[顔と髪が遮る光](ambient.py)を調べて肌の頂点色に反映します。髪の板の透明な端も遮るものとして数えるため、透ける毛の影は弱めます。焼き付けた陰は頭と一緒に動きますが、光源や毛先の動きには追従しません。`skin.sclera` は白目の明るさを調整します。上まぶたの暗い縁を残し、虹彩まで白くしないようにします。

長い髪は `hair.wavelength`（m）で大きな波の周期を決め、耳より下で `hair.wave`（m）の振れ幅まで広げます。カードごとに異なる細かい波を重ねると縮れて見えます。毛の線で流れを作り、カードでは頬と耳への沿わせ方、肩で返る向き、毛先の高さを調整します。束を減らすときも下毛に隙間がないか、次の検査を繰り返します。

### 同じ投影で目・口・眉と肌を確かめる

`outline.py` と `compare-light.mjs` を先に実行します。正面の `flame.png` と斜めの `angle.png` は、各方向に対応する FLAME のカメラ、同じ柔らかい正面光と固定露出で描いた 1024 角です。斜めの角度も設定画からの推定値を使います。

```sh
study=scripts/mitaka-passenger/study
uv run --python 3.12 --with mediapipe==1.4.0 --with pillow "$study/measurements.py" .work/portraits/35 .work/face_landmarker.task
```

[採寸](measurements.py) は設定画と GLB の両方から 478 点を検出します。出力の `ref-front.png` と `ref-three_quarter.png` で、黄の点が設定画、緑の点がモデルです。数値と全点は `landmarks.json` に残します。設定画が写る画像は手元だけに置きます。

- 目の幅は目頭から目尻、開きは中央の上下の縁の距離です。口幅は両口角、鼻幅は小鼻の間です。口角の高さは唇の合わせ目の中央より左右の口角の平均が何 px 上かを示します。眉の高さは両瞳の線からの距離、太さは中央の上下の間隔です。左右の値は画像の左から順に並びます。
- 口角と眉尻は表情や毛の影に引かれます。目印を重ねて位置を確かめ、ずれた点だけを根拠に網目を直さないようにします。正面と斜めの両方で、同じ大きさの切り出しを使って判定します。

#### 35 番で使った確認の目安

画像の数値は 1024 角での作業上の目安です。顔の大きさや表情が大きく違う場合は瞳間距離を基準に見直します。

| 部位 | 次へ進む目安                                                                                                                                                                                 |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 輪郭 | 転写直後と仕上げ、GLB で意図しない幅の変化が 1% 以内。頬と顎は元のカメラで表情付き FLAME との差が 5% 以内。                                                                                  |
| 目   | 各目の幅は設定画から 8% 以内、開きは 3 px 以内。眉の高さは 6 px、太さは 3 px 以内。まつ毛や白目が欠けていないことも見る。                                                                    |
| 口   | 幅の差は 5% 以内、口角の高さの差は 4 px 以内。斜めでも唇が離れず、口の奥の面が表へ出ない。                                                                                                   |
| 肌   | 主改札の頬の各色は設定画から 8 以内。正面光で唇と頬の赤みの差（上下の唇、両頬でそれぞれ R−G の平均を取り、唇から頬を引く）は設定画から 15 以内。色の境が二重になっていないかも拡大して見る。 |

#### 肌と目元の見え方

`inspect` が `landmarks.json` に保存する `appearance` を使います。値は sRGB の 8 ビット単位です。比較するのは同じ投影、同じ正面光での正面と斜めです。以下は 33 番をもとにした見直しの目安で、顔の似かたを保証するものではありません。

| 項目   | 測り方と目安                                                                                                                                           |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 肌     | 両頬の点 50・280 の周りで RGB の中央値を取り、左右を平均する。設定画との各成分の絶対差の平均が 8 以下かを見る。                                        |
| 目の縁 | 上まぶたの目印を瞳間距離の 1.3% 上へずらし、幅 3.8% の帯を測る。左右それぞれ頬から何階調暗いかを出し、設定画との左右の絶対差の平均が 15 以下かを見る。 |
| 眉     | 眉の上端と下端で囲む領域を測る。目の縁と同じ計算で平均の差が 15 以下かを見る。前髪と重なる場合は、隠れていない側でも確認する。                         |

暗さは RGB の重みを 0.299、0.587、0.114 とした明るさを使い、頬から測定領域の下位 25% の境の値を引きます。髪が眉を覆うと、眉が薄くても数値が大きくなります。目印を描いた画像と通常の画像を見比べ、眉の形とまつ毛が読み取れるかを確認します。

駅の光でも、頬・額・首筋・胸元・腕・手・布の無地の部分で中央値を比べます。毛や背景が重なる場合は同じ部位の少し内側に測定枠を移します。横から見て首と胸元の境を挟んだ肌の差が各成分で 10 以内か、腕を後ろへ振った時に手が服に入らないかも見ます。照明と向きが異なる設定画との比較では、差が 10 を超える部位を拡大して光と材質を切り分けます。

- 頬の粒が消えるときは `fit/body.blend` の Neutral と `cards.blend` の Complexion で同じ UV を測ります。33 番と 35 番は反射色を決めた後に赤だけが飽和していました。[仕上げ](finish.py)で白に近い画素を色相を保って圧縮し、首の陰を `skin.throat_shadow` で調整します。テクスチャと肌の法線の切り替えは実距離で確認します。ソフトウェア描画を除き、2.7 m 未満で 1536、1.15 m 未満で 3072 へ進みます。
- まつ毛が見えないときは、転写した肌・まぶた・眼球・角膜との前後関係を確認します。`fit.liner` は上の縁の太さ（m）、`brows.pigment` は眉の下地から差し引く色の割合です。肌と眉毛の両方に同じ濃い影を付けないようにします。
- [髪の層別表示](hair-layers.js)で側面の Mantle と背面の Drape を分けます。33 番の横の張り出しは、耳のすぐ下で側面の束を全て背中へ折ったことが原因でした。耳を隠す下毛は弧を描いて襟足へ流し、胸へ下ろす束だけ幅を絞ります。後ろの下毛には密度の高い柄の先端を除いた部分を使います。
- 巻きワンピースは脇から腰の合わせ目にひだを寄せ、糸の撚りと粒を同じ法線画像で色・粗さにも反映します。`relaxedHands` は素手の指を軽く曲げる設定です。歩行中は膝と裾、腕と袖、手と腰の組み合わせを確認します。

33 番の調整前後を[顔と髪](../../../src/demos/mitaka-station/progress/m95/result-head.webp)、[全身](../../../src/demos/mitaka-station/progress/m95/result-full.webp)、[指](../../../src/demos/mitaka-station/progress/m95/hands.webp)、[歩行](../../../src/demos/mitaka-station/progress/m95/walk.webp)で比較できます。

#### 全方向が笑顔のとき

[35 番の比較](../../../src/demos/mitaka-station/progress/m86/face35.webp) は、従来の中立面を使う方法と、目と口を転写時に合わせる方法の違いです。

1. 3 方向とも口を閉じた笑顔で、その表情を残す場合は、正面の表情付き FLAME と転写先で両口角と唇の中央を確認します。`fit.mouth_anchors` の `flame` と `skin` に、画面左の口角、合わせ目の中央、右の口角の順で対応する頂点番号を記録します。網目の分け方が変われば番号も選び直します。`fit.oblique_corners` は斜めの 1024 角の目頭、目尻の X 座標です。検出点は画面左の目から 133、33、362、263 の順です。
2. [転写](expression.py) では口の表裏に共通の変位を与えます。口角を仕上げでもう一度上げないよう、`smile_lift` は指定しません。上まぶたと下まぶたは設定画で読んだ曲線を正面に投影した位置で合わせ、目頭と目尻の奥行きは斜めの目印で拘束します。従来の開きの補正は重ねません。
3. [工程ごとの検査](stage_marks.py) は `outline.py` から呼ばれ、`stage-marks.json` に表情付き、中立、転写直後、仕上げ後、配布 GLB の順で記録します。先頭 8 点は画面左の目から目頭、目尻、上、下の順、最後の 3 点は口です。FLAME の縁と転写先の眼球は別の網目なので、工程をまたぐ値は近似です。仕上げと GLB は同じ頂点が 0.01 mm 以内で一致するか確認します。画像で見える幅と網目の幅は別々に比べます。
4. 35 番の旧版は口の内側を守るために転写を弱めた領域で、口幅が中立の約 180 px から約 146 px に縮みました。仕上げで口角を上に動かしても幅は戻りません。さらに、笑いじわを避けるマスクが口角まで弱め、まぶたと眉の近くでは投影をほぼ除いていました。表情を残す領域は正面のカメラから色を取り、頬の色で合わせてから照明の広いむらを除きます。唇の境界には、肌に対する赤みの差を使います。

### 耳を覆う髪と頬の色を確かめる

[35 番の 4 方向](../../../src/demos/mitaka-station/progress/m83/head35.webp)、[耳と目元](../../../src/demos/mitaka-station/progress/m83/detail35.webp)、[白い服に重なる毛先](../../../src/demos/mitaka-station/progress/m83/tips35.webp)で調整の前後を比べられます。

#### 長い髪の作り方

- `hair.style` が `waves` のときは、背面の長い毛、耳を覆う層、前髪、遊び毛を別にします。頭頂からこめかみの外形を先に合わせ、肩の前後でどこを通るかを決めます。襟を避けた後で板の両端と中央の折れをならします。肩にかかる毛の変形は胸へ移し、目の横で終わる前髪は頭に追従させます。
- カーテン状の前髪を足す場合は `hair.envelope.part` で分け目をずらし、`hair.curtain` に根元から頬骨の外へ向かう 13 点を置きます。各点は左右に広がる距離、床からの高さ、体の原点より前に出る距離（mm）です。左右に展開した後、`inspection.eye` の位置を基準に目尻で前に出すぎた束を耳側へ流します。額の下毛は転写後の肌との交点を求めて表面に沿わせます。前髪を額へ下ろす型はこの曲線と別に設計します。
- 服や体型が変わっても、束ごとに画像を作り直す必要はありません。[共通のアトラス](long_cards.py) は 8 列 × 5 行の 40 枚です。1 枚は 80 × 528 画素で、上下左右の余白 8 画素を除くと 64 × 512 画素です。密度の違う 5 行分の毛束を、1 束あたり 195、82、42、23、10 本の順で描きます。密な下毛、表層、前髪、遊び毛で使い分けます。
- 毛ごとに太さ、色、深さ、終点をずらします。毛の間には透明な画素を残し、毛先が細くなるほど被覆も下げます。色と透明度、毛流れと深さの 2 枚は KTX2 に圧縮し、束の索引と一緒に[配布用の共通ファイル](../distribute.mjs)にまとめます。短髪の GLB にはこのファイルを含めません。色の差は板の番号に割り当てず、頭部上の位置で緩やかにつなぎます。髪色を変えるときは `hair.tint` に線形 RGB の倍率を指定します。
- 13 点のガイドに前後の接線から求めた中点を足し、長さ 24 区間、幅 1 区間にします。以前の長さ 12 区間、幅 2 区間と同じ 48 三角形です。束の ID は画像のタイル番号と分け、遠景でも 1 枚ごとに間引きます。
- [35 番の分け目・斜めの毛流れ・毛先](../../../src/demos/mitaka-station/progress/m89/texture35.webp)と[主改札の 4 方向](../../../src/demos/mitaka-station/progress/m89/head35.webp)で、上は実効 24 × 72 画素、下は共通アトラスです。板の端、明るい服にかかる毛先、つやの帯の切れ目を見ます。[短髪の 11 番と 18 番](../../../src/demos/mitaka-station/progress/m89/check.webp)も確認します。

35 番の[分け目、斜めの毛流れ、肩の毛先](../../../src/demos/mitaka-station/progress/m88/texture35.webp)と[主改札の 4 方向](../../../src/demos/mitaka-station/progress/m88/head35.webp)は上が変更前、下が変更後です。[同じ投影](../../../src/demos/mitaka-station/progress/m88/hair35.webp)も駅と同じ人物の材質を通ります。[表面反射と内部反射を外した場合](../../../src/demos/mitaka-station/progress/m88/reflection35.webp)と見比べ、太い縞が色の塗り分けと反射のどちらに由来するかを切り分けます。共通の描画を変えた場合は[短い髪の人](../../../src/demos/mitaka-station/progress/m88/check.webp)も比べます。

[直毛](straight.py)は耳の前から顎まで顔を縁取り、首筋で肩の後ろへ回します。耳より上から後ろへ引くと斜めから耳たぶが透けます。耳を覆う下毛を残し、表層の曲がり方だけをならします。背中の下毛は密な柄の中央を使い、板を 2、4、8 枚おきに表示しても左右に偏らない順で並べます。毛先は背中の中央ほど長くし、頭頂は直毛もウェーブも高く浮いた束だけを丸めます。額の向きだけで決めず、[横と後ろ](../../../src/demos/mitaka-station/progress/m96/hair5-full.webp)で耳の下に角が出ていないか、服の色が縦筋に見えないかも確認します。斜めからは手前と奥の束が両端に来るため、全幅と左右の端の座標を併せて比べます。

`inspect` は `hair-lines-front.png` と `hair-lines-angle.png` に外形を重ねます。黄色が設定画、緑がモデルです。暗い画素から輪郭を推定するため、向こう側の髪が頬に隠れると口やまぶたを拾います。途切れた区間は `ref-hair-angle.webp` でどこを測ったか確認します。33 番は斜めで口の高さの右端が唇に来るため、この幅の差をそのまま髪の量に換算できません。

#### 髪の縞がどの層に出るかを調べる

`inspect` の後に Vite を起動したまま、次を実行します。長い髪の人が対象です。

```sh
node scripts/mitaka-passenger/study/compare-light.mjs .work/portraits/35 --layers
```

- [層別の撮影](hair-layers.js) は設定の `hair.cards` を密度順に並べ、GLB の `_bundle` に対応する三角形だけを描きます。出力先は同じ `lighting/` です。`front-` が正面、`slant-` が斜めです。最初に `skin` で地肌を、次に `Crop0`、`Crop1`、`Drape1`、`Mantle1`、`Fringe1`、`Flyaway2` で各層を見ます。`all` は通常の撮影と一致することを確認します。
- [層別の正面](../../../src/demos/mitaka-station/progress/m89/layers6-front.webp)と[斜め](../../../src/demos/mitaka-station/progress/m89/layers6-slant.webp)を撮り、[層と板の色分け](../../../src/demos/mitaka-station/progress/m89/layers35.webp)で一番手前の面を特定します。35 番は紫が前髪、水色が耳の上、緑が背面です。`albedo` は照明を除いたアトラスの色、`alpha` は透明度、`lod` は投影した画素の幅から見た縮小の目安です。実際に使った色と毛流れの画像の寸法、縮小段数、異方性の設定はログに出ます。
- [初回](../../../src/demos/mitaka-station/progress/m89/layers1-slant.webp)では、前髪と耳の上の束が密に重なり、縮小時に透けるはずの部分も太くつながりました。表層にだけ間隔を空けた束を重ね、近景では縮小を一段弱め、毛の明暗が反射にも出るようにしました。肩にかかる毛先では縮小を戻し、細い点がちらつくのを抑えます。[同じ投影の前後](../../../src/demos/mitaka-station/progress/m89/compare35.webp)と[拡大図](../../../src/demos/mitaka-station/progress/m89/contrast35.webp)で確認します。

#### 長い髪の外形と目元を確かめる

上の `compare-light.mjs` と `measurements.py` を実行してから、次のように測ります。

```sh
python3 scripts/mitaka-passenger/study/hair-outline.py .work/portraits/35
```

正面と斜めで頭頂や毛先が切れないよう、撮影時に四辺を 256 px ずつ広げた `lighting/hair-front.png` と `lighting/hair-angle.png` を使います。カメラの位置、焦点距離の画素数、顔の倍率は変えません。[外形を測る処理](hair-outline.py)は元の設定画から同じ範囲を取り、頭頂から目までの高さと、目・口・顎・肩での左右の端と幅を `hair-outline.json` に出します。肩の行は目から顎までの距離の 48% だけ顎から下げた目安です。33 番は髪を背中へ流すため、この高さでは肩に隠れて両端を測れません。`inspection.shoulder` を 0.12 にし、設定画とモデルの両方で髪が見える顎下の首の高さを測りました。通常の肩幅の値とは分けて扱います。設定画とモデルを同じ行で測ります。黄と緑の線が入る `ref-hair-front.webp` と `ref-hair-angle.webp` は手元だけに置きます。

- 暗い髪と明るい背景・服を想定しています。明度 113 未満が横に 8 px 続く区間から、上は 6 行続く位置、幅は上下 5 行を含む 11 行の左右端の中央値を取ります。隣の人物や暗い服を含むときは、採寸図を見ながら `--bounds 0 1300`（左端と右端の次の画素）と `--threshold 113` を調整し、変更前後で条件をそろえます。色で分けられないときは線を信用せず外縁を目で追います。
- [35 番の設定](profiles/35.json)の `hair.envelope` は m 単位です。頭頂の持ち上げ量を `lift`、分け目の横ずれを `part`、高さ `levels` ごとの表層の張り出し量を `volume` で指定します。正面で高さと幅を合わせてから斜めで前後の張りを見ます。肩の前と後ろを通る束を分け、板の中心を曲げても両端の間隔は残します。別の体格では [毛束の経路](waves.py) も襟の位置に合わせ、歩行時の食い込みと耳の露出を調べます。
- 目の開きが合っているときは眼球の頂点を保ち、`skin.iris` に虹彩の倍率、左右の中心の X 座標の絶対値と共通の高さ（m）を入れます。中心は UV の中央にある頂点から読みます。`fit.lash` は上まつ毛の先を上げる量（m）、`brows.spread` は眉の上下への広がり（mm）です。眉の太さと目の縁は拡大して確認します。

35 番の[髪の比較](../../../src/demos/mitaka-station/progress/m87/hair35.webp)では、正面の目の高さでの幅が 614 px から 739 px になりました（設定画 742 px）。斜めの肩では 975 px から 794 px になり、設定画の 739 px よりまだ広めです。[目元](../../../src/demos/mitaka-station/progress/m87/eyes35.webp)は眉の毛の上下幅を広げても検出点の間隔がほぼ変わりませんでした。毛の端と検出点の位置は分けて見ます。[反射の比較](../../../src/demos/mitaka-station/progress/m87/reflection35.webp)では、毛流れに沿う表面反射と内部反射を外した画像を上に並べました。最後に[主改札の 4 方向](../../../src/demos/mitaka-station/progress/m87/head35.webp)と[ほかの人物](../../../src/demos/mitaka-station/progress/m87/check.webp)も確認します。

#### 耳と前髪の検査

- `inspection.eye` は片目の中心 [X の絶対値, Y, Z] です。配布時の姿勢で虹彩の中央を測ります。正面と左右の 30 度、45 度から、同じフレームの髪なしと髪ありで緑にした眼球が何画素見えるか比べます。`bare` は髪なしの最小値、`covered` は髪で欠けたフレーム数、`max` は最も多く欠けた画素数です。髪を描いて目が 1 画素でも減れば検査を不合格にします。
- `inspection.ears` は耳を囲う [X の絶対値の下限, Y の下限, Y の上限, Z の下限, Z の上限] です。耳を見せる髪型ではこの項目を省きます。

髪で耳を隠す人は、配布用の GLB を入れた後に Vite を起動したまま [耳の検査](check-coverage.mjs) を実行します。35 番は耳輪が頭の中心から最大約 85 mm まで出ます。耳の中央で `hair.ear_clearance` を 0.092 m にし、頬と襟足に向けて緩やかに戻しました。耳の横で終わる短い束には、肩で外へはねる動きを付けません。

```sh
node scripts/mitaka-passenger/study/check-coverage.mjs 35 http://localhost:5317
```

[検査用の描画](coverage.js) は変形前の耳とそのまわりの肌を赤、髪を黒にします。まず髪を隠し、耳が画面に入ることを確かめます。髪の透明度を戻し、立ち止まり、歩行、90 度の旋回、停止を含む 176 フレームを、頭に追従する左右の耳をそれぞれ正面と 15 度、45 度、90 度から描きます。正面からだけ耳垂が見えることがあるので、耳ごとにカメラの中心を移します。`bare` は髪を隠したときの赤い画素数、`exposed` は赤が残ったフレーム数、`max` は 1 フレームの最大露出画素数です。露出があれば検査を不合格にします。頭の形が違うときは耳の範囲を見直します。耳を見せる髪型には使いません。最後に通常の材質と駅の照明でも確認します。

#### 頬の色を合わせる

高解像度の設定画と、主改札で正面から撮った画像を同じ sRGB の 8 ビット値で比べます。[cheeks.py](cheeks.py) は設定画の瞳の中心を設定ファイルから読みます。駅の画像は左上を原点として、画面左の瞳の X、Y、右の瞳の X、Y を順に指定します。下の値は 35 番を 1180 角、頭の高さで縦 535 mm が写る画角で撮ったときの例です。

```sh
uv run --with pillow scripts/mitaka-passenger/study/cheeks.py 35 .work/head0.jpg --eyes 518 325 665 325
```

瞳の間隔を 1 とし、それぞれの瞳から外へ 0.19、下へ 0.46 の位置を測ります。一辺約 0.19 の正方形で各色の中央値を取り、左右を平均します。出力した範囲に髪や鼻の反射が入っていないか確認します。照明を除いた後の `skin.albedo` と頬の差分、駅の照明に対する `skin.response` を調整し、目元や唇まで一様に明るくなっていないか正面と斜めで見直します。

この条件での 35 番の左右平均は、設定画で RGB (237, 205.25, 197.5)、主改札で調整前 (217.5, 181, 166)、調整後 (236.5, 206, 197.5) でした。肌の色や照明は人や場所で変わるので、ほかの人はその設定画から測り直します。

### 駅用の画像を分ける

`install` が [配布用の処理](../distribute.mjs) を呼びます。新しい人物も `Complexion`、`FlameNormal` を 3072 角で作り、主役以外には固有のファイル名を付けます。以前の顔の `Pores` と `SkinGloss` も対象です。

1. 骨、服、髪の輪郭は初めから同じ形を使います。顔の色と法線は主人公が 1536 角、乗客が 384 角から始まります。カメラから身長倍率で補正した距離が 2.7 m 未満で 1536 角、1.15 m 未満で 3072 角まで読みます。ソフトウェア描画では初期の解像度を使います。
2. 近づいたら、KTX2 の索引と足りない段だけを取ります。縮小段は元のまま使い、展開が終わるまで手元の画像を描きます。髪の透明度や骨の姿勢は切り替えません。回線を絞って近づき、輪郭や立ち位置が飛ばないことを見ます。離れて再度近づいたときに同じ画像を取り直さないことも確認します。
3. 共通の bin と近景用の bin は `public/mitaka-station/passengers/` に出ます。ファイル名のハッシュは中身から決まります。法線は同じ大きさでも顔ごとに異なります。部品のテストで全段を復元し、使い終えた古い bin を片付ける前に、参照が残っていないことを全員の GLB で確かめます。

### R6 から R14 で分かったこと

- 正面のテクスチャだけでは輪郭の違いが残ります。先に中立形状に合わせ、各表情の同じ面から色を読みます。笑顔のしわは無表情の横顔を優先し、3 方向とも無表情なら頬の正面の色を残します。
- 肌の明暗をそのまま凹凸にすると元の光が二重に出ます。広い明暗を取り除き、白色灯の下で頬・額・首を測ります。西日だけで決めません。
- 毛の被覆率は記録に使います。形は分け目、前髪の毛先、耳の上と襟足を設定画から読みます。毛の線と板を同じ画角で比べます。
- 目と眉は左右別に測り、頭の変形後にも開口を確認します。涙袋は厚み、上の明るさ、下の陰の 3 つを合わせます。耳輪の外形が合っても耳甲介と外耳道のくぼみが潰れるので横顔で確認します。
- 18 番では Google Drive の転送制限（Too many users）で `uv.ckpt` を取得できませんでした。手順 6 では `uv.ckpt` と `normals.ckpt` を [Pixel3DMM の公開元](https://huggingface.co/SimonGiebenhain/Pixel3dmm/tree/98608f33a2d8af6eed387ac354db6af2030a8f44)から取得し、SHA-256 を照合します。中断や不一致のときは手順 6 を再実行します。前処理用のほかの重みには引き続き Drive を使います。
- PyTorch 2.6 以降の既定では、この手順の Pixel3DMM の重みを読み込めないことがあります。ノートブックでは出所を確認した重みの推定と当てはめの子プロセスでだけ [TORCH_FORCE_NO_WEIGHTS_ONLY_LOAD](https://docs.pytorch.org/docs/main/miscellaneous_environment_variables.html) を 1 にしています。未知の重みには使わないでください。

### 35 番で見つかった入力と実行時の注意

- 32〜35 番は 4096 角です。正方形なら辺の長さを問いません。`crops`、`landmarker` と下地の位置・寸法には、読み込む設定画の実際の画素数を使います。下地の目印は切り出しの左上から測り、1024 角に換算しません。35 番は一辺 680 画素の顔を切り出し、Colab 用のファイルだけを 1024 角にします。
- ノートブックには GPU と L4 の希望を記録しています。アップロード後も CPU で開く場合は、ランタイムのタイプを確認します。GPU の割り当ては利用環境によります。
- CPU では `nvidia-smi` 自体がないことがあります。手順 1 で「GPU がありません」と表示されたら GPU に切り替え、最初から実行します。

### 35 番の服とウェーブ

[顔と髪](../../../src/demos/mitaka-station/progress/m82/head35.webp)、[全身](../../../src/demos/mitaka-station/progress/m82/full35.webp)、[主改札の近景](../../../src/demos/mitaka-station/progress/m82/near35.webp)は上が調整前、下が調整後です。

- `waves` では `crown` で分け目からの高さ、`wave` で肩までのうねり、`curl` で裾の外はねを m 単位で調整します。前髪の一部は頬をかすめて耳へ流します。背面では束ごとに山をずらし、中央の髪を左右に割らないようにします。仕上げの束はカード化した後の正面と横で見ます。
- 長い髪を短髪と同じ幅の画像に詰めると、斜めから見た細い束や縮小した毛先で点状に地肌が抜けました。板の内側だけに下毛を足して根元から先へ薄くし、`longHair` の印があるときだけ異方性フィルターを使います。接写のほか、2〜3 m 離れた背中を明るい服に重ねて確かめます。
- 白い服では、まず反射色の一番明るい成分を 1 以内に置きます。白色灯で灰色に沈む場合は `Ivory` の間接光の強さを調整します。リブの山と谷が残るかを襟と袖の両方で見ます。ツイードは糸の位置と太さに揺れを付け、格子より細かな毛羽を色と法線に加えます。
- 35 番の笑みは両口角と唇中央の転写で残します。肌の光を除いた後で頬と唇を調整します。目は正面と斜めを比べ、開きと `fit.fold` の二重の線を別々に確認します。

- 3 方向とも小さな笑みです。無表情の横顔から色を取れないため、口角から頬にかかるしわの投影を全方向で弱めて地色を残しました。
- 体の表面は MPFB の女性寄りの体型を 95% 混ぜ、頭の当てはめに向けて首から上で変形を戻します。骨は従来の乗客と共通です。[冬服](winter.py)は白いリブ編みのタートルネック、ツイードの台形スカートと黒いロングブーツです。裾は左右で別の太ももに追従し、中央で重みを混ぜます。
- [長い髪](waves.py)は耳の前後、肩口、背中へ流れる束を分けます。頭を振っても襟や背中に毛先が刺さらないよう、首から肩にかけて頭から胸の骨へ重みを移します。カードの両端と服の間隔も確かめます。
- 主改札の北側の列に 1 人追加しました。既存の番号と抽選順を変えないように経路を一覧の最後に追加し、18 番の 5 m 先から秒速 1.33 m で歩き始めます。身長の資料はないので駅では基準体の 0.955 倍としました。

[35 番の顔と髪](../../../src/demos/mitaka-station/progress/m81/head35.webp)、[全身](../../../src/demos/mitaka-station/progress/m81/full35.webp)、[近くを歩く場面](../../../src/demos/mitaka-station/progress/m81/near35.webp)を主改札の光で撮りました。18 番は [4 方向](../../../src/demos/mitaka-station/progress/m81/heads18.webp)と[上まぶたと前髪](../../../src/demos/mitaka-station/progress/m81/eyes18.webp)を見比べられます。上が R15、下が R16 です。

### 18 番で手順を確かめたときに直した点

主改札での [18 番の顔](../../../src/demos/mitaka-station/progress/m80/heads18.webp)、[全身](../../../src/demos/mitaka-station/progress/m80/full18.webp)、[主人公の近くにいる場面](../../../src/demos/mitaka-station/progress/m80/near.webp)は、上が以前のモデル、下が共通手順で書き出したモデルです。11 番は [4 方向](../../../src/demos/mitaka-station/progress/m80/heads11.webp)と [下まぶたと耳](../../../src/demos/mitaka-station/progress/m80/detail11.webp)で比べられます。

- 3 枚の表情が同じ場合にも笑顔の補正をかけると、正面の頬の色が薄れます。笑っている方向だけを指定できるようにしました。肌の法線は転写時の縮尺と位置で焼き、別人の頭の寸法を使い回しません。
- まぶたの開きは頭を変形したあとに測り直します。18 番は最初に右目が約 1.7 mm 開きすぎました。`eyes` の左右それぞれの `lid_scale` で、測定した最大の開きに対する差を 0.2 mm 未満に収めます。
- [耳の検査](check_ears.py)で、同じ頂点を共有しない三角形の交差を調べます。転写で耳の付け根が頬に入る場合は、その周囲だけ元の形へ少しずつ戻します。仕上げ後にも調べ、交差が残っていれば書き出しを止めます。
- 袖をまくった服では前腕も肌です。部品名で顔とまぶただけを選ぶと、前腕に古い材質が残り、画像も二重になります。肌の材質を参照している面をまとめて差し替えます。

## 設定画 11 での検討記録

以下は開発時の各段階の記録です。現在の配布モデルを作る場合は上の手順を使います。

[顔の 4 方向](../../../src/demos/mitaka-station/progress/m74/heads.webp)・[全身](../../../src/demos/mitaka-station/progress/m74/full.webp)・[目と眉](../../../src/demos/mitaka-station/progress/m74/eyes.webp)・[肌の条件比較](../../../src/demos/mitaka-station/progress/m74/skin.webp)を Cycles で描きました。ここでは [従来の頭部](../hero/fit.py)を使っています。R11 までは手元のシーンだけで比べ、R12 で駅の主人公を書き換えます。

## 目と眉

設定画の正面から MediaPipe で 478 点を検出し、両瞳の傾きを除いてから、瞳間が既存の頭の 62 mm になるように換算しました。片目につき上下 16 点（目頭と目尻を共有）、眉は上下 5 点ずつを [11 番の設定](profiles/11.json) に収めています。撮影時の笑顔で細くなった目も含む推定です。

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

## 3 方向で共有した中立形状に合わせる（R10）

[顔の比較](../../../src/demos/mitaka-station/progress/m75/heads.webp)と[全身の比較](../../../src/demos/mitaka-station/progress/m75/full.webp)の上段は R9、下段は R10 です。元の中立形状、表情付きの形状、カメラ、設定画は配布しません。

1. [頭の移し替え](transfer.py)では、Y が上、鼻先が +Z のメートル単位として読み、頭頂から顎までが従来の約 230 mm になるように拡大しました。耳の外周は左右別に合わせ、鼻孔や口の中など対応面を取りにくい部分では、近くの皮膚の移動量を使います。首へ向けて変位を弱めます。
2. [肌の投影](projection.py)では、中立形状上の三角形と重心座標から各表情の同じ点を求めます。表情付きの座標には別に保存された 6 次元回転と平行移動が必要です。各カメラから最初に見える面を選び、顔の切り出し座標を拡大版の画素に戻して色を読みます。笑顔の影を弱めるため、頬と口元では横顔に重みを置き、写っていない側の頬にも反転して使っています。
3. 生え際は前側だけを上げ、もみあげと襟足は R7c と同じ方位ごとの境界を使います。額に残っていた下毛の色も新しい境界に合わせます。眉は毛の幅と毛束の厚みを減らし、色を明るくしました。

上記の手順で作った R9 の `body.blend` から始めます。撮影は前回と同じ照明、画角、姿勢です。

```sh
study=scripts/mitaka-passenger/study
out="$PWD/.work/r10"
mkdir -p "$out"
blender -b --factory-startup .work/r9/body.blend --python-exit-code 1 -P "$study/transfer.py" -- .work/colab/out-flame/x "$out" "$PWD/.work/people-sheets/hires/11.jpg"
blender -b --factory-startup "$out/body.blend" --python-exit-code 1 -P "$study/assemble.py" -- --raised "$out"
blender -b --factory-startup "$out/strands.blend" --python-exit-code 1 -P "$study/render.py" -- "$out/heads" --size 1280 --samples 256 --save
blender -b --factory-startup "$out/strands.blend" --python-exit-code 1 -P "$study/render.py" -- "$out/full" --size 2048 --samples 96 --full
```

## 肌色と目の開き、刈り上げの調整（R11）

[顔と髪](../../../src/demos/mitaka-station/progress/m76/heads.webp)、[目と眉](../../../src/demos/mitaka-station/progress/m76/eyes.webp)、[全身](../../../src/demos/mitaka-station/progress/m76/full.webp)は上が R10、下が R11 です。[肌の比較](../../../src/demos/mitaka-station/progress/m76/skin.webp)は左が R10、右が R11 です。R10 と同じ手順で、出力先を `.work/r11` に替えて描画します。R10 のコードは `083d95d` です。

- 3 方向で共通に見える頬の色をチャンネルごとに中央値で合わせ、反射で白くなった部分の影響を抑えてから混ぜます。顎から首へ下地の色が続くようにしました。
- 正面から瞳付近（中心から左右に 31 mm）へ 0.1 mm 刻みで光線を送り、肌・まぶた・まつげ・涙の縁より眼球が手前に来る高さを測りました。R10 は本人の右 5.7 mm、左 5.6 mm でした。転写時に目の開きが狭くなるため、眼球、角膜とまぶたを一緒に調整しました。R11 は右 7.5 mm、左 7.4 mm です。眉は元の帯の数を保ち、短い毛を眉の中にも配置しました。
- 追加の頭部資料は、こめかみ付近の幅を中立形状に合わせてから、髪の輪郭だけを参照しました。頭頂から前髪にガイドを追加し、Clump と Noise で束の先を散らしました。耳の後ろでは毛を短く、まばらにして地肌がのぞくようにしました。

## 駅で使う主人公に書き出す（R12）

R11 の頭部を撮るときに `--save` で保存した、照明とカメラ付きの正面のシーンを使います。元のシーンは残し、`cards.blend` と圧縮前の GLB を別のフォルダに書き出します。[圧縮](../compress.mjs)には `basisu` が必要です。実行ファイルの場所は `BASISU` で指定できます。駅で使うときは現在の `person.py` の手順に従います。

```sh
out=.work/r12
blender -b --factory-startup .work/r11/heads/portrait.blend --python-exit-code 1 -P scripts/mitaka-passenger/study/export.py -- .work/passenger .work/colab/out-flame/x "$out"
node scripts/mitaka-passenger/compress.mjs "$out" --hero-cards
node --test scripts/mitaka-passenger/outfit.test.mjs
```

### 髪の曲線と画像

[毛束の変換](cards.py)では Clump と Noise を適用したあとの根元・中間・先端が近い束をまとめます。長さ方向に 12 区間、幅方向に 2 区間の板を曲げ、毛先が離れる場所ほど細かく束を分けます。耳のまわりや襟足の短い毛は頭皮にも投影します。どの画素も透過判定を通らない板を省いた結果、下毛 542 枚、中間 1,136 枚、輪郭 343 枚の計 2,021 枚になりました。近くで 97,008 三角形です。従来の 143,174 三角形から約 32% 減りました。遠くでは頂点の `_BUNDLE` を使って板ごとに間引きます。

- `Strands-Cards` は 1 束 32 × 80 画素の色と透明度です。評価後の毛の太さから画素に占める面積を積算し、端は徐々に薄くします。縮小時の色移りを防ぐため周囲に 4 画素の余白を設けました。透明度を色と一緒に KTX2 へ変換し、MSAA と alpha-to-coverage で描きます。
- `Strands-ID` は 1 束 1 画素です。8 ビット整数で R + 256 × G が束番号、B が下毛から順に 0、1、2 です。未使用の画素は白です。
- `BundleFlow` の RG は板の上での毛の向き、B は板からの深さ、A は根元から毛先までの位置です。RG は各値を 2 倍して 1 を引き、B は 0.5 を引いて 24 mm を掛けて戻します。

### 顔と目

[肌の法線](surfaces.py)には R11 と同じ縮尺で中立形状の法線を補間し、肌の UV に合わせて接空間に移したものを使います。目や口のように両者の面が合わない場所では効きを弱め、写真の明るさを使わずに作った毛穴と重ねます。白目と角膜の位置やまぶたの開きは R11 のまま、左右の瞳の中心を基準に虹彩の模様を投影します。

次の描画の検討に使う画像は、材質の `extras` から glTF の `images` 配列を引けます。髪の `bundleId` と `bundleFlow`、肌のくぼみの `cavity` と細かい法線の `microNormal` を同梱しました。R12 の時点では描画に使わず、R13 で毛流れとくぼみを読み始めます。

### 比較

[顔と髪](../../../src/demos/mitaka-station/progress/m77/heads.webp)と[全身](../../../src/demos/mitaka-station/progress/m77/full.webp)は上段が R11 の Cycles、下段が駅のブラウザ表示です。正投影の Cycles に対し、ブラウザでは同じ高さが収まるように透視投影の画角を狭めました。[駅での変更前後](../../../src/demos/mitaka-station/progress/m77/browser.webp)と[歩行動画](../../../src/demos/mitaka-station/progress/m77/walk.mp4)では、額を出した前髪と短くした襟足を確認できます。

[同じ照明の Cycles で毛の線と板を比べる](../../../src/demos/mitaka-station/progress/m77/cards.webp)と、板では後頭部の細い毛の流れが少しまとまります。駅ではさらに後頭部が暗く、前髪の先端と襟足の境が硬く見えます。鼻の反射は強く、目のまわりの影は濃く、耳の縁に光が透けません。毛の向きに沿った反射と影、肌の中での光の広がり、角膜の映り込みは次の描画の検討に残します。

## 駅での肌、髪、目の描画（R13）

[主人公専用の材質](../../../src/demos/mitaka-station/people/hero-material.ts)を、R12 の GLB を読み込んだときにだけ適用します。駅の照明や露出、乗客の材質は共通の設定を保ちます。重い計算は近くで使い、透視投影では髪と肌の細部を 4.4 m までに弱め、角膜も近くでだけ描きます。

- [髪](../../../src/demos/mitaka-station/people/hero-hair.ts)は [Brian Karis の講演資料](https://blog.selfshadow.com/publications/s2016-shading-course/karis/s2016_pbs_epic_hair.pdf)を参考に、表面反射 R、内部反射 TRT、透過 TT を毛流れに沿って計算します。光源側に少しずらした画素との深さの差で、束の中の反射を弱めます。隣の板が落とす影までは扱いません。襟足は変形前の座標で透過率を調整し、MSAA のある環境では alpha-to-coverage で輪郭を抜きます。
- [肌](../../../src/demos/mitaka-station/people/hero-skin.ts)は粗さの違う 2 つの GGX 反射を重ね、くぼみと法線の傾きで反射を抑えます。肌の中での光の散乱は、円弧の曲率と光の入射角ごとに赤・緑・青の広がりを積分した 96 × 32 画素の表で近似します。全画面を縦横にぼかす方式に比べ、処理が主人公の肌の画素に限られ、白目や髪の色も混ざりません。一方、別の部位が落とす影の縁を越えて光を広げる効果は再現しません。
- [目](../../../src/demos/mitaka-station/people/hero-eyes.ts)では、駅で撮った環境マップを角膜と涙の縁に映し、視線に応じて虹彩をずらします。虹彩の奥行きは約 1 mm、角膜の反射に使う曲率半径は 8 mm と仮定しました。まぶたや眼球の形は変えていません。

[顔](../../../src/demos/mitaka-station/progress/m78/heads.webp)と[全身](../../../src/demos/mitaka-station/progress/m78/full.webp)は上から R11 の Cycles、R12 と R13 の駅です。[改札内とホーム](../../../src/demos/mitaka-station/progress/m78/lights.webp)、[後頭部と襟足](../../../src/demos/mitaka-station/progress/m78/hair.webp)、[目元](../../../src/demos/mitaka-station/progress/m78/eyes.webp)、[画面サイズ別の輪郭](../../../src/demos/mitaka-station/progress/m78/edges.webp)は上が R12、下が R13 です。[歩行動画](../../../src/demos/mitaka-station/progress/m78/walk.mp4)は改札内で歩いて止まり、カメラを横に回すところまでです。

`node --test scripts/mitaka-passenger/portrait.test.mjs` で、KTX2 の色の指定、散乱の表、three.js のシェーダーに主人公用の処理が入っていることを確かめます。

## 耳、肌色、眉と下まぶた（R14）

R11 のシーンから R12 の手順で書き出す際、最後に `--finish` を加えると、[主人公専用の仕上げ](finish.py)を加えたモデルになります。R13 の出力を読み直して重ねる必要はありません。

```sh
out=.work/r14
blender -b --factory-startup .work/r11/heads/portrait.blend --python-exit-code 1 -P scripts/mitaka-passenger/study/export.py -- .work/passenger .work/colab/out-flame/x "$out" --finish
node scripts/mitaka-passenger/compress.mjs "$out" --hero-cards
node --test scripts/mitaka-passenger/outfit.test.mjs scripts/mitaka-passenger/portrait.test.mjs
```

- [耳の接写](../../../src/demos/mitaka-station/progress/m79/ears.webp)では、耳輪と対輪の間、耳甲介、外耳道の入口が分かるようにしました。中立形状で見えていたくぼみが、耳の外周に合わせた段階で浅くなっていたためです。対輪が枝分かれするところで裏の面と交差しないように、頂点の移動量を隣同士で一度だけならしました。[耳の上](../../../src/demos/mitaka-station/progress/m79/temple.webp)は短い下毛を残し、長い毛の板は先端に向かって薄くしています。
- [肌の比較](../../../src/demos/mitaka-station/progress/m79/lights.webp)は、左から改札内、ホームの西日、屋根の下です。設定画を投影した色を線形に戻し、髪や唇が混じりにくい肌色の範囲で周囲の光を推定しました。広い明暗を割り引き、額と左右の頬、首の色をもとに反射色を決めました。改札内の白色灯で見た色を基準に、主人公の頭部に限って暖色と寒色の照明に対する反応を調整しています。照明の推定には限界があり、ホームでは西日の色が残ります。
- [眉と涙袋](../../../src/demos/mitaka-station/progress/m79/brows.webp)は正面と斜めの比較です。瞳の間隔を 62 mm と仮定し、傾きを除いた設定画の眉の上縁と下縁を左右別に読みました。眉頭は毛を立て、中央から眉尻は寝かせています。下まぶたのすぐ下に約 0.7 mm のふくらみを付け、その下の細いくぼみをわずかに暗くしました。

[顔の 4 方向](../../../src/demos/mitaka-station/progress/m79/heads.webp)と[全身の 4 方向](../../../src/demos/mitaka-station/progress/m79/full.webp)も上が R13、下が R14 です。ほかの乗客には適用していません。
