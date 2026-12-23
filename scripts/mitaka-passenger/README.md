# 三鷹駅の乗客を 1 人ずつ確かめる

4 月中旬の服装で、短髪とオリーブのフード付きジャケット、グレーの T シャツ、黒いカーゴパンツ、グレーのスニーカーの主人公を単体で確認できます。URL の末尾に `?base` を付けると、乗客の基準体である白い長袖シャツの人物に切り替わります。

[個別の人物を一人足す手順](study/README.md)には、設定画の切り出しから顔の当てはめ、組み立て、駅での確認までをまとめています。

## 手元で見る

リポジトリのルートで次のコマンドを実行します。Astro が使う Vite で確認用の HTML を開きます。

```sh
pnpm install --frozen-lockfile
node node_modules/.pnpm/vite@*/node_modules/vite/bin/vite.js --port 5317 --strictPort
```

別の端末で次のように撮影します。正投影の高さは 1.92 m です。単体表示では駅の render.ts にある半球光と平行光 2 灯の初期値を使います。URL の末尾に ?station を付けるとアンチエイリアスを切ります。

```sh
function passenger_browser() { agent-browser --session mitaka-human --webgpu "$@"; }
passenger_browser set viewport 540 960
passenger_browser open http://localhost:5317/scripts/mitaka-passenger/
passenger_browser wait --fn '!!window.testWalk'
passenger_browser eval 'view(135)'
passenger_browser eval 'testWalk(60, "walk")'
passenger_browser eval 'testWalk(30, "turn")'
passenger_browser eval 'step(2.25, "turn", 0)'
passenger_browser eval 'twins()'
```

- `view(角度, 高さ, 注視点の高さ, 透視投影)` は正面 0、左側面 90、背面 180 度です。透視投影を true にすると縦画角は 55 度です。
- `testWalk(fps, "walk")` は 1.3 m/s で 5.25 秒、`"turn"` は発進、90 度の旋回、停止です。slip は踵、足裏、つま先の支点ごとに、同じ足の固定区間の先頭から駅座標で何 m 動いたかの最大値です。サンダルでは設定の `heel` にあるかかとの高さと足首の傾きを使い、靴底の同じ支点を追います。靴底全体の変形量は含めません。dy は腰の 1 フレームあたりの最大上下動です。samples は時刻（秒）、腰、胸、頭の向き（度）、腰の高さ（m）の順です。
- `step(秒, "walk", 90)` で途中の姿勢、`feet(秒, 0.43)` でカメラを Z = 0.43 m に固定した足元を表示します。足元は 900 × 400 px を想定しています。床の目盛りは 10 cm 刻みです。
- `hairLight(-62)`、`hairLight(0)`、`hairLight(62)` の順に実行すると、カメラと姿勢を固定して光源の向きだけを変えられます。生え際の透け方とつやの位置を見比べます。
- `faceStudy("uv")` は眉と眼球を隠し、肌の色だけを表示します。`faceStudy("clay", 0, -1)` と `faceStudy("clay", 0, 1)` は肌の画像を外した状態で左右から光を当てます。元画像の目元が二重に出ていないか、顔に起伏があるかを分けて確認できます。
- `twins()` は同じ人物を 2 人並べて、服の形状を共有し、材質と骨を個別に動かせることを検査します。肘などにモーフがある服ではその独立も調べます。`measure()` は各部の範囲を mm で返します。Shirt は高さ 1.29 m 以上、Skin は 1.48 m 以上に絞っています。

## 改札前とホームの光で比べる

確認ページの URL に `?station&location` を付けると、駅舎と駅の照明、影、反射、露出補正を使います。改札前の座標は (−21, 6, −4.8)、ホームは (−54, 0, 3) です。西日が斜め前から当たるようにホームでは人物を西寄りに向けています。背景に列車や他の乗客は出しません。

```sh
passenger_browser set viewport 960 640
passenger_browser open 'http://localhost:5317/scripts/mitaka-passenger/?station&location'
passenger_browser wait --fn '!!window.atStation'
passenger_browser eval 'atStation("gate", 0, 0.72, 1.461)'
passenger_browser eval 'atStation("platform", 0, 0.72, 1.461)'
```

`atStation(場所, 角度, 距離, 注視点の高さ)` の角度は人物の正面から測った度数、距離と高さは m です。駅のページには影響しません。ホームの西日を確認するため、station-preview.js は乗客を中心とする 3 m 四方の深度を 1536 × 1536 で取り、服や顔に落ちる影を補間します。床からの反射は直射光より彩度を下げ、角膜と涙の縁には駅舎の環境マップを使います。これらは確認用の描画処理です。

## 駅につなぐ

[passenger.ts](../../src/demos/mitaka-station/people/passenger.ts) の読み込みは 1 回です。表示する人ごとに create を呼びます。

```ts
configurePassengerTextures(renderer)
const library = await loadPassenger()
const person = library.create(0.25)
scene.add(person.root)
person.update(x, y, z, yaw, dt, ramp, travel, initialSpeed)
```

- create の引数は最初の歩行周期の位置（0 以上 1 未満）です。update の引数は足元の駅座標（m）、向き（ラジアン）、経過秒数、既存の Ramp、フレーム中の移動距離（m）、初回の速度（m/s）の順です。最後の 3 つは省略できます。経路と進行方向は呼び出し側で決めます。
- 1 単位は 1 m、Y 上、正面 +Z、本人の左が +X です。静止時の靴底は Y = 0 です。feet は右、左の順で足首の Bone を返します。足首から見た踵の支点は (0, −0.078, −0.064)、蹴り出す支点は (0, −0.078, 0.12) です。移動後の位置は localToWorld で変換します。
- 骨はバインド時に全てモデルと同じ軸にそろえました。骨盤から上は pelvis、spine_01〜03、neck_01、head です。左右は末尾の _l と _r で分けます。腕は clavicle、upperarm、lowerarm、hand、指です。upperarm_twist と lowerarm_twist は袖のねじれを分けます。脚は thigh、calf、foot、ball の順です。関節間の長さは子の原点までの距離です。
- gait.ts の歩行周期、踵とつま先の支点、階段の計算を使います。歩行姿勢を再生した後、靴が届く高さまで腰を下げて膝を解きます。左右の肘と膝のしわは曲げ角に応じて動かします。速くなると run.json の全身の走りに切り替わります。
- 退場時には person.dispose() を呼びます。全員を消してから library.dispose() で共有の形状、画像、材質を解放します。

## GLB を作り直す

[素材と許諾](../../src/demos/mitaka-station/people/passenger.md) を参照してください。Blender 5.2.2 LTS と付属の Python、NumPy を使いました。作業用のディレクトリには MPFB コア、BVH、変形前の GLB と編集用の blend が残ります。基準体は作業用の passenger.glb と passenger.json に書き出します。配布用ファイルへの変換は後述の「部品を書き出す」で行います。

基準体を含む 10 種類の顔は、[顔ごとの寸法と肌色](parts/face/marks.json)から作ります。頭の共通の網目には MPFB を使います。写真、設定画、個別の人物の中立形状は不要です。主人公と専用の乗客 3 人は[個別の人物を作る手順](study/README.md)で用意します。

```sh
input=.work/passenger
mkdir -p "$input"
git clone https://github.com/makehumancommunity/mpfb2.git "$input/core"
git -C "$input/core" checkout 0bf1118c5918b60c6f86c7ad7f05fa3cf1012613
curl -fL https://zenodo.org/api/records/8127870/files/100STYLE.zip/content -o "$input/100STYLE.zip"
unzip -j "$input/100STYLE.zip" '100STYLE/Neutral/Neutral_FW.bvh' '100STYLE/Neutral/Neutral_FR.bvh' '100STYLE/Neutral/Neutral_ID.bvh' '100STYLE/Neutral/Neutral_TR1.bvh' -d "$input"
(cd "$input" && shasum -a 256 -c ../../scripts/mitaka-passenger/SHA256SUMS)
blender -b --factory-startup --python-exit-code 1 --python scripts/mitaka-passenger/export.py -- "$input"
blender -b --factory-startup --python-exit-code 1 --python scripts/mitaka-passenger/run.py -- "$input"
pnpm exec biome format --write src/demos/mitaka-station/people/run.json
```

body.py が MPFB の基準体から関節を決めます。portrait.py は肌の面を 2 回細分割し、features.py はまぶた、角膜、まつ毛と涙の縁を作ります。[顔と手](parts/face/README.md)の手順で、頬、顎、目鼻、首を形作り、その頭皮に合わせて毛束を作ります。眉は立体の毛と肌の画像を重ねています。肌の色と法線は 3072 × 3072、粗さは 768 × 768 で焼きます。

anatomy.py では細分割した肌に頬骨、眼窩、鼻唇溝と口元の起伏を付けます。首と肩は [AIST/HQL 人体寸法・形状データベース 2003](https://www.airc.aist.go.jp/dhrt/fbodydb/2003_Statistics.pdf) の青年男性群の平均を参考に、首の付け根幅を 142.3 mm、首の側面の付け根から肩峰までの高低差を 68.1 mm としました。[AIST 人体寸法データベース 1997–98](https://www.airc.aist.go.jp/dhrt/97-98_Statistics.pdf) の全頭高も参考にし、顎先から頭頂までの距離を決めています。胸鎖乳突筋と喉を成形した後、台襟の内側を首の表面に沿わせます。

tailor.py では身頃と袖を縫い、体と衝突させて 14 フレーム布を落とします。袖と身頃は腕ぐりの各点をそろえて曲率をならし、袖口と襟は別に作ります。動かす格子の間隔を 2 倍にし、細かい格子との差を接空間法線に焼きます。服の重みは各関節からの距離に合わせて指定しています。

motion.py で各頂点の重みが 4 骨以内で合計 1 になることを検査し、静止と歩行のクリップを追加します。JSON の contact は歩行周期内の開始と終了フレームの目安です。右足は周期をまたぎます。実際の支持時間は gait.ts が速度から決めます。

run.py は左足の着地から次の左足の着地までの水平移動の累積距離、腰の高さ、全身の回転を 30 fps で取り出します。四元数だけを 1 万倍した整数にして run.json に保存します。歩きも走りも、収録時の速さと移動速度の比から一周期の長さを決め、移動した距離からクリップの時刻を求めます。収録の出典と区間は[素材と変更点](../../src/demos/mitaka-station/people/passenger.md)にあります。

## 設定画 11 の主人公

現在の主人公は、[11 番の設定](study/profiles/11.json)を使い、[共通手順](study/README.md)で作ります。設定画の 3 方向に合わせた頭に肌色を投影し、ヘアカーブを曲がった板に焼きます。書き出し時に `--finish` で耳、眉、目元と肌の調整を行い、`--portrait 11` で圧縮します。設定画の明暗は肌の法線に使いません。

上着、カーゴパンツ、T シャツ、髪は、ここで作った GLB の部品を[服と髪の手順](hero/wardrobe/README.md)で差し替えています。頭、手、靴、骨は共通手順で作ったものをそのまま使います。共通手順で書き出し直すと服と髪も元に戻るので、配布ファイルを更新するときは差し替えまで続けて実行します。

### 従来の主人公を再現する場合（R8 まで）

以下の `--hero-face` は旧版の GLB 専用です。`--hero` は現在の主人公を旧版で上書きします。

作者が用意した架空の成人の全身設定画を使います。顔は拡大版（6144 × 6144）の正面・斜め・横から[直接切り出し](sheet.py)、正面の目鼻と輪郭を基準に、側面に近い頬は斜めと横からも肌の色を取ります。目・角膜・眉と髪は立体で重ねます。肌の凹凸には画素の明暗差と手続き的に加えた細かな起伏を使います。設定画と切り出した原画は配布しません。

11 は[従来の頭の形](hero/fit.py)、[生え際](hero/hair.py)、骨、動きを保ちます。服には 2048 × 2048 の元の設定画を使い、上着の明暗差を頂点色に写しています。[ナイロンの織り](hero/jacket.py)は 16 cm 四方の法線マップで、腰と脇の折れや肘のしわは頂点を動かして表現しました。

上の手順で用意した MPFB と 100STYLE の入力、Blender、圧縮用の `basisu` を使います。`--hero-face` は既存の主人公の肌の色・法線・粗さだけを差し替えます。モデル全体を改めて書き出すときは `--hero` に替えます。

```sh
input=.work/passenger
out=.work/hero
blender -b --factory-startup --python-exit-code 1 --python scripts/mitaka-passenger/export-hero.py -- "$input" "$out" .work/people-sheets/11.jpg --face .work/people-sheets/hires/11.jpg
node scripts/mitaka-passenger/compress.mjs "$out" --hero-face
```

## 設定画 18 の乗客

[18 番の設定](study/profiles/18.json)で [共通手順](study/README.md)を実行します。下の手順は旧モデルの再現用です。`--sheet18` は現在の配布ファイルを上書きします。

### 旧版の 18 番（R8）

[18 の目印](study/profiles/18.json)には全身設定画から読んだ画素座標を使います。瞳間を 62 mm と仮定して正面で幅と高さ、横と斜めで奥行きを合わせ、肌、眼球、まぶた、眉を一緒に変形してから投影し直します。[毛束](sheet18/hair.py)は額の分け目と耳・もみあげ・襟足の位置を 4 方向で見比べて決めます。被覆率は結果の記録です。[服と靴](sheet18/shirt.py)は青いシャツ、白い T シャツ、ワイドパンツ、ベージュのスニーカーです。

```sh
input=.work/passenger
out=.work/sheet18
blender -b --factory-startup --python-exit-code 1 --python scripts/mitaka-passenger/export-hero.py -- "$input" "$out" .work/people-sheets/hires/18.jpg --sheet18
node scripts/mitaka-passenger/compress.mjs "$out" --sheet18
node --test scripts/mitaka-passenger/{outfit,portrait}.test.mjs
```

検査では圧縮したファイルを展開して、左右のまぶたの動き、10 本の指の関節と爪、スマホと指のすき間、33 番の前腕と手首のつなぎ目を調べます。形や色を確認するときは改札前とホームに加え、カメラを 3 m、5 m、7 m、9 m、10 m と離し、縮小画像に切り替わっても顔と首の色が続くかを見ます。

主人公と同じ骨格の単体 GLB を[主改札から歩く一人](../../src/demos/mitaka-station/people/station-passengers.ts)に割り当てます。配役を決めた後でその一人を替えるので、他の人の組み合わせは変わりません。部品テストで骨の名前・階層・初期姿勢・逆バインド行列と動きのトラックを基準体と照合します。

## 駅で複数の乗客を使う

駅の本体と同じカメラ、移動、乗客の経路、照明を使う確認画面です。手元で Vite を立ち上げたら、次のように撮影できます。改札から向かってくる乗客とすれ違うため、出発点を反対側の通路に移しています。

```sh
passenger_browser set viewport 1280 800
passenger_browser open 'http://localhost:5317/scripts/mitaka-passenger/station-crowd.html?cross'
passenger_browser wait --fn '!!window.stationWalk'
passenger_browser eval 'stationWalk.step(1.2)'
passenger_browser eval 'stationWalk.step(2.4)'
```

- `stationWalk.step(秒)` で指定時刻まで進みます。最初に戻るにはページを再読み込みします。比較用に `?cross&base` では全員を基準体にします。
- 計測は再読み込みの直後に `stationWalk.bench(240)` を実行します。距離は m、時間は ms、容量はバイトです。読み込み開始から、人物データを取得して展開するまでを loadMs、駅を組み立てて最初の描画命令を渡すまでを firstMs としています。interval はフレーム間隔、cpu は移動計算から描画命令を渡すまでの時間です。GPU の完了を待つ時間は測っていません。
- この画面では経路を一定にするため、主人公は直進します。駅の HUD、操作と音声は含めていません。

駅の main.ts と確認画面では、最初に描画先を渡して KTX2 の展開形式を決めます。駅では組み合わせに使う部品を先に読み込みます。

```ts
import { configurePassengerTextures } from './people/decoder'
import { loadStationPassengers } from './people/station-passengers'

configurePassengerTextures(renderer)
const library = await loadStationPassengers()
const person = library.create(seed, id)
```

[乗客の読み込み](../../src/demos/mitaka-station/people/station-passengers.ts) は既存の人物と同じ create と dispose を返します。create の第 2 引数は乗客 ID です。ID がないときだけ主人公専用の `hero.glb` を使います。乗客の外見は距離、歩行位相、再表示のタイミングから独立しています。人数が 100 の倍数でないときは次の組を先頭から使います。

## 部品の組み合わせを確かめる

- 4 月中旬の設定では最も外に見える服を数えます。100 人あたり薄い上着とカーディガン 32 人、シャツ類 21 人（半袖 4 人を含む）、スーツ 18 人、薄手のニット 14 人、春のコート 9 人、制服風ブレザー 6 人です。駅の乗客を数えた結果ではありません。
- 顔と体型は性別と年代を合わせます。半袖とブラウスの前腕は手と同じ肌を使います。手提げの側の腕と指、年配の姿勢は歩行クリップを再生した後で補正します。
- 服、鞄、顔を決めた後で女性 7 型、男性 9 型から髪を選びます。[乗客の経路](../../src/demos/mitaka-station/people/passenger-paths.ts)を 1 秒ごとに 300 秒分たどり、同じ顔の人が近くを通るときと乗客 ID が近いときは、[なるべく別の髪型にします](../../src/demos/mitaka-station/people/outfit.ts)。実際に駅を歩かせる人の開始位置や時刻は変わりません。
- [体型](parts/shape/README.md)、[顔](parts/face/README.md)、[髪](parts/hair/README.md)、[上着](parts/top/README.md)、[下半身と靴](parts/lower/README.md)、[鞄](parts/bag/README.md)に出所と使い方があります。基準体の部品は `base`、標準体型は `standard`、手ぶらは `none` です。

```sh
passenger_browser open http://localhost:5317/scripts/mitaka-passenger/crowd.html
passenger_browser wait --fn '!!window.passengers'
passenger_browser eval 'passengers.lineup([0,1,2,3,4],135,.8)'
passenger_browser eval 'passengers.pose({shape:"f-standard",face:"oval",hair:"bob",top:"blouse",bag:"tote"},"idle",0,40,"hand")'
passenger_browser eval 'passengers.inspect(1,60,"quarter")'
node --test scripts/mitaka-passenger/outfit.test.mjs
```

`lineup` は乗客 ID または部品の指定を並べ、角度、時刻、透視投影の有無を指定できます。`pose` と `inspect` には idle、walk、turn、quarter（1 秒で 90 度旋回）、stairs、up を使えます。接写は hand、face、strap、feet です。検査では骨と材質が個々に独立し形状を共有すること、支持脚の踵、足裏、つま先が固定区間中に動いた距離を確認します。

## 部品を書き出す

先に基準体を書き出しておきます。[Basis Universal](https://github.com/BinomialLLC/basis_universal) の `basisu` を PATH に置くか、環境変数 `BASISU` に実行ファイルを指定します。配布用データは basisu 1.16.3 と meshoptimizer 1.1.0 で作りました。

基準体と同じ入力を使います。部品の GLB にモーションは重複して入れません。共通の 56 骨と名前、親子、初期姿勢、逆バインド行列を照合します。体型は各点の変位を X、Y、Z の順で格子に保存し、読み込み後に同じ変形を肌、服、持ち物とモーフに適用します。体型を変更するときは変位の bin と姿勢・身長を含む JSON、一覧の index.json を同時に更新します。

```sh
out=.work/passenger/passengers
blender -b --factory-startup --python-exit-code 1 --python scripts/mitaka-passenger/export-crowd.py -- .work/passenger --out "$out"
node scripts/mitaka-passenger/compress.mjs .work/passenger
node scripts/mitaka-passenger/distribute.mjs
pnpm exec biome format --write src/demos/mitaka-station/{assets/passengers,people/passenger.json}
node --test scripts/mitaka-passenger/outfit.test.mjs
```

`--list` で候補を表示し、`--part bag/tote` などを繰り返すと一部だけを作り直せます。追加の髪を特定の顔に沿わせるには `--part hair/bob --face face/oval` のように指定します。顔専用の髪がある場合はその顔に限って優先します。作業用に `--out .work/parts` へ出した部品は `crowd.html?source=parts` で確認できます。

## 配布用の圧縮

- 未圧縮の基準体と全品の書き出しを作業用ディレクトリにそろえてから、[compress.mjs](compress.mjs) を実行します。入力画像と設定が同じときは作業用の basis フォルダに保存した結果を使います。basisu を替えたら別の作業用ディレクトリを使います。
- 色と法線は元の解像度で KTX2 の UASTC に、粗さは ETC1S にします。髪の色と透明度も UASTC にし、毛束の番号だけは整数を保つため PNG にします。髪の UV は丸めません。
- EXT_meshopt_compression で頂点と三角形を圧縮します。法線と接線の向きは八面体の投影で 14 ビットに丸め、0〜1 に収まる服や肌の UV は 16 ビットにします。体型変形と遠景の間引きが参照する頂点座標は丸めません。体型の格子は gzip で可逆圧縮します。
- [distribute.mjs](distribute.mjs) は個別の人物を含む全 GLB を対象に、内容が一致する画像、頂点属性や三角形の列を `public/mitaka-station/passengers/` の共通 bin にまとめます。基準体と部品の GLB、格子の bin、JSON、共通 bin は一緒に更新してください。共通 bin の名前は内容で変わります。旧版を片付けるときは GLB に残る参照を確認してください。
- 肌は [距離に応じて細かい段を読み足す](../../src/demos/mitaka-station/people/skin-detail.ts)ため、GLB と同時に近景用の bin も更新します。単体の GLB だけを別の場所にコピーすると、共通の部品と近景用の肌を読めません。[近くと遠くの確認手順](study/README.md#駅用の画像を分ける)も参照してください。
- [decoder.ts](../../src/demos/mitaka-station/people/decoder.ts) で three 同梱の MeshoptDecoder と KTX2Loader を使います。Basis の JS と WASM は Vite が同じサイトの `_astro/` に出力します。別のサーバーや CDN の設定は不要です。[デコーダーの許諾](../../public/mitaka-station/passengers/LICENSES.txt)も配布します。
