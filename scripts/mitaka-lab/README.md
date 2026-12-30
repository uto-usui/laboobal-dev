# 三鷹駅のホームを比べる

`pnpm dev` で表示された URL を使います。以下はポートが 4321 の場合です。公開ビルドにはこの 2 ページを含めません。

- [ホーム](http://localhost:4321/lab/mitaka-platform/)では WASD か方向キーで歩きます。Shift を押すと走り、ドラッグするとカメラが回ります。
- [作者に見せるページ](http://localhost:4321/lab/mitaka-compare/)では、自分で歩いたあと、同じ操作の動画を見比べ、歩く速さと引き返したときの手ごたえを試します。[撮影と場面の追加方法](presentation.md)を参照してください。
- [作業用の比較](http://localhost:4321/lab/mitaka-compare/?tools=1)では現行と変更後を 1 枚ずつ切り替えます。「見本の操作」を外すと最初から自分で操作できます。「録画を並べる」で同じ操作の動画を 2 本選び、再生位置と速さをそろえて見ます。

撮影や計測では[共通のロック](../../docs/mitaka-platform-plan.md#gpu-と-cpu-を順番に使うためのルール)を使います。以下のコマンドは、リポジトリのルートで実行します。

## キー操作中の震えと描く間隔を確かめる

録画用の `manual` では更新の途中の姿勢を描きません。操作中に限って起きる反転は、次のテストと `live` の記録で確かめます。

```sh
E2E_BASE_URL=http://localhost:4321 pnpm exec playwright test e2e/mitaka-station.spec.ts -g '向きの補間' --output test-results/mitaka-interpolation
```

このテストはページを開きません。以下は Chrome を開くため、作者が操作していないときに、`uptime` の 1 分の負荷が 18 以下になってから実行します。保存先は毎回新しくします。

```sh
python3 scripts/mitaka-lab/lock.py gpu -- node scripts/mitaka-lab/live.mjs http://localhost:4321 test-results/live-trial --once toward stop directions
python3 scripts/mitaka-lab/lock.py gpu --limit 1200 -- node scripts/mitaka-lab/live.mjs http://localhost:4321 test-results/live-all
```

1600 × 900、画素の倍率 2、歩く速さ 1.4 m/s で、新しい光、動き、上着、ズボン、髪を使います。場面名を省くと、ホームを西へ歩く `west`、カメラに向かって歩く `toward`、歩いて止まり電車を見る `stop`、階段の `up` と `down`、コンコースの `hall` を各 10 秒ずつ 3 回、8 方向の歩きと引き返しの `directions` を 1 回試します。`--once` は各場面を 1 回だけ試します。

各回の JSON にキー操作と、画面に描く瞬間の時刻、更新番号、補間の割合、根元の向きと傾き（度）、頭の位置（画面の左上からの画素）、根元の位置（m）を残します。`summary.json` の `motion` は補間の有無、根元の傾き、向きの反転、キーを離して 2 秒後からの頭の移動を調べた結果です。カメラへ歩くときの頭のずれ `towardPx` は前後のコマの中間からの最大距離です。修正前後の実測で上限を決めるまでは記録だけに使います。

ホームの 3 場面を 3 回ずつ測った場合のみ、それぞれの描画間隔を 3 回分まとめて、[計画の条件](../../docs/mitaka-platform-plan.md#描く速さの目標)で `fps30` と `fps60` を判定します。動きの検査に落ちるか、30 コマの条件を満たさないと終了コードは 1 です。動きの検査結果と描画速度は別々に確認してください。

## 場所と操作を指定する

[見本の 10 秒](http://localhost:4321/lab/mitaka-platform/?mode=sample)では、デモの 98 秒から西へ約 8 m 歩いて止まり、106.5 秒から東へ引き返します。カメラは西を向いたままです。途中で移動キーを押すと自分の操作に切り替わります。開始時点の乗客は指定時刻から動き始めます。開始前の移動は再現しません。

| URL の引数                                            | 内容                                                                                                                                 |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `x=-52&y=0&z=3.6&heading=-1.5707963267948966&time=98` | 初期位置（m）、体の向き（+z から +x へラジアン）、開始時刻（秒）です。                                                               |
| `yaw=3.141592653589793&pitch=0.12&fov=55`             | 追従カメラの向き（+x から +z へラジアン）、俯角（ラジアン）、縦の画角（度）です。                                                    |
| `camera=-52,1.6,-1.2,-62,1.35,-5.2`                   | カメラの位置と見る点を x, y, z の順で指定するとカメラを固定します。                                                                  |
| `speed=1.7`                                           | 歩く速さを 1.4 m/s から 1.7 m/s に変えます。                                                                                         |
| `motion=old&light=old&cloth=old&hair=old&skin=old`    | 指定した処理に現行のものを使います。省略時と `new` は追加した処理を使います。未実装の処理は現行のままです。                          |
| `silhouette=1`                                        | 白い背景に主人公だけを黒で描きます。                                                                                                 |
| `mode=live`                                           | ホームでの初期設定です。`sample` は見本、`bench` は計測、`manual` は録画に使います。作業用の比較ではチェックボックスで切り替えます。 |

`cloth=old` で `hair` を省いたときは、髪も現行に戻ります。髪だけ新しくするには `cloth=old&hair=new` を指定します。

`solo=1` を付けると乗客を外します。`test=walk` などで見本の代わりに計測用の操作を再生できます。

操作中は毎秒 60 回更新し、描く直前に直近 2 回の姿勢とカメラから表示位置を求めます。画面に出る姿勢は最大 1 コマ（約 16.7 ms）遅れます。足元の影と電車は描画時刻に合わせ、乗客は更新時の位置を使います。端末の「動きを減らす」が有効な間は補間せず、速度と向きをすぐ操作に合わせます。

固定時間の録画では更新後の姿勢をそのまま描きます。`mode=manual` で途中の姿勢を調べるときは、`window.lab.step()` で進め、`window.lab.view(0.5)` で中間に合わせてから `window.lab.settle(1)` で描きます。`view(0)` は前回、`view(1)` は今回の更新後の姿勢です。

## 名前で画角を指定する

`scripts/mitaka-review/` の撮影条件と測光スクリプトを使います。別のフォルダにあるときは `--review` でパスを指定します。静止画の測光には uv、動画の作成には ffmpeg が必要です。

```sh
python3 scripts/mitaka-lab/lock.py gpu -- node scripts/mitaka-lab/shoot.mjs --url http://localhost:4321 --old L1 L3 S1 S4 W1 E1 --out .work/before
python3 scripts/mitaka-lab/lock.py gpu -- node scripts/mitaka-lab/shoot.mjs --url http://localhost:4321 L1 L3 S1 S4 W1 E1 --out .work/after
python3 scripts/mitaka-lab/lock.py gpu -- node scripts/mitaka-lab/shoot.mjs --url 'http://localhost:4321/?speed=1.4' --video G3 --out .work/walk
```

各画角を別のページで撮ります。主人公を隠す画角では足元の影も消します。人物を追う相対カメラは操作から求めた向きを基準にします。開始位置を変える場合は、例えば `--url 'http://localhost:4321/?z=3.2'` と指定します。静止画では駅と人の時計を止めたまま 120 コマ描きます。画像を幅 640 px に縮め、線形に直した輝度の 5% 目、中央値、95% 目と明暗差の段数を表示します。W1 と E1 は 108 秒の同じ場所を西向きと東向きで撮ります。G3 は見本の 10 秒を 1280 × 720 で録画します。G1、G2、G3 は常に動画です。長さを設定したほかの画角は `--video` で動画にできます。動画を作ったあとも各コマの JPEG は残ります。

## 操作と足のずれを JSON に出す

リポジトリのルートで実行します。Chrome を使います。出力を保存する場合は、例えば `mkdir -p .work` で作ったフォルダに保存してください。

```sh
python3 scripts/mitaka-lab/lock.py gpu -- node scripts/mitaka-lab/measure.mjs http://localhost:4321 1.7 > .work/steps.json
```

駅を描かずに現行の主人公を動かします。第 3 引数に `new` を渡すと `next/motion/index.ts` の `setup()` を操作ごとに呼びます。[過去の計測](../../src/demos/mitaka-station/progress/r50-motion/README.md)と同じ 9 項目に加え、前後と左右を等間隔で切り返す `z0.4`、`x0.4`、`z0.7`、`x0.7` と、ホームの見本 `platform` を出します。過去の `zig` は最後の切り返しまでが 0.9 秒です。`walk` と `run` では最初の 35% を集計から外します。`platform` は駅の壁を考慮します。乗客との衝突も含めるときは下の計測を使います。

各項目は初期値 `origin`、毎秒 60 コマの `frames`、一歩ごとの `steps`、平均 `meanMm` と最大 `maxMm` を持ちます。`frames` の型は [Frame](../../src/demos/mitaka-station/next/types.ts) です。`tick` は 1 から始まり、`time` は移動後の秒数です。`target` は目標速度、`vx` と `vz` は移動結果から求めた速度（m/s）、`travel` は足運びに使う移動距離（m）、`ramp` は階段やエスカレーターの情報です。

`footMeter().read(tick, feet, state.legs)` を骨のワールド行列の更新後に呼びます。連続して接地したコマで踵と母指球の水平移動を比べ、小さいほうを足します。`result().steps` には足の番号 `foot`（右 0、左 1）、接地の開始と終了のコマ `start`、`end`、ずれ `mm` が入ります。左右の接地回数の合計は `contacts`、合計時間は `contactSeconds` です。連続した 2 コマでの接地を一度も測れなければ `valid` は false になり、コマンドは失敗します。

1.7 m/s で等間隔に切り返したときの現行の基準です。最初に 1.2 秒直進し、指定の間隔で 6 回向きを変えます。過去の `zig`、`zag` は入力が異なるので別に比べます。

| 向き | 間隔   | 平均（mm） | 最大（mm） | 接地回数 |
| ---- | ------ | ---------- | ---------- | -------- |
| 前後 | 0.4 秒 | 24.66      | 97.90      | 16       |
| 左右 | 0.4 秒 | 27.56      | 100.63     | 14       |
| 前後 | 0.7 秒 | 29.78      | 103.30     | 22       |
| 左右 | 0.7 秒 | 44.09      | 103.83     | 21       |

## 描画間隔を比べる

### まとめの段階で合否を決める

[作業計画の測り方](../../docs/mitaka-platform-plan.md#描く間隔の測り方)に従い、リーダーと時間を合わせ、ほかの撮影や計算、デモの再生を止めてから実行します。出力先には未使用のフォルダ名を指定します。

```sh
python3 scripts/mitaka-lab/lock.py gpu cpu --limit 2400 -- node scripts/mitaka-lab/run.mjs http://localhost:4321 --suite .work/mitaka-timing
```

Mac で `ioreg` の GPU 使用率を 3 秒おきに 3 回読み、すべて 10% 以下なら始めます。取得できない場合や 10% を超えた場合は止まります。10% は開始時の目安です。測定中は毎回の負荷を記録します。

1920 × 1080、10 秒の見本で、素材の読み込みと初回描画を済ませてから測ります。速さは作者が選んだものを使います。未決定のときや指定がないときは 1.4 m/s です。1.7 m/s にするには URL に `?speed=1.7` を付けます。まとめの計測では肌は常に現行にし、服と髪は同時に切り替えます。各比較で「現行 → 今回」「今回 → 現行」「現行 → 今回」の 3 組を測り、次の順に JSON を保存します。指定した処理を読み込めなかった場合は判定を止めます。

| ファイル      | 今回の側に使う処理           |
| ------------- | ---------------------------- |
| `noise.json`  | すべて現行                   |
| `all.json`    | 光、動き、服と髪をすべて変更 |
| `light.json`  | 光だけ変更                   |
| `motion.json` | 動きだけ変更                 |
| `cloth.json`  | 服と髪だけ変更               |

`summary.md` に機種、日時、コミット、描画間隔の平均と上位 5% の境目、現行との差（ms と %）、各回の平均と前後の負荷を出します。合否には `all.json` の全描画間隔から求めた平均と上位 5% の境目だけを使います。GPU 時間と描画を待った回数は記録に残します。

両方が現行以下なら `verdict` は `pass` です。現行を超えた指標の一つでも増加量が `noise.json` の同じ指標の差の絶対値より大きければ `increase` です。増加がすべて揺れの範囲内なら、今回から始める 3 組を追加して 6 組分で判定し直します。このときはどちらかが現行を超えれば `increase` です。最初の 3 組の差は `firstDifference` に残します。

### 作業中の確認

```sh
python3 scripts/mitaka-lab/lock.py gpu cpu -- node scripts/mitaka-lab/run.mjs http://localhost:4321 --smoke > .work/smoke.json
python3 scripts/mitaka-lab/lock.py gpu cpu -- node scripts/mitaka-lab/run.mjs 'http://localhost:4321/?speed=1.7' > .work/timing.json
node --test scripts/mitaka-lab/comparison.test.mjs
```

`--smoke` は現行と今回を 12 コマずつ動かします。引数なしの個別比較は指定した URL の条件で 3 組測ります。どちらも開始前の負荷の判定と合否の判定を行いません。単体テストには模擬データを使います。

`old` と `new` のそれぞれに、描画間隔 `intervalMs`、GPU 時間 `gpuMs`、前の描画を待って描かなかった回数 `skipped` と、各回の `runs` が入ります。`mean` は平均、`p95` は遅いほうから 5% の境目です。GPU タイマーを使えないとき、各回の `gpuMs` は null になります。

各回の `order` は実行順、`pair` は比較ごとの組番号です。`before` はページを開く直前、`after` は計測結果を受け取った直後の値で、UTC の時刻 `at`、GPU 使用率 `gpuPercent`、CPU の 1 分間の負荷平均 `cpuLoad1m` を含みます。負荷平均はパーセントではありません。

各回の `loaded` は実際に差し替えた処理、`bytes` は取得した GLB、bin、gzip、KTX2、JSON、WebP の圧縮後のバイト数、`decoderBytes` はデコーダーで受け取った量、`encodedBytes` は開発用のコードなども含めたリソースの合計です。`slip` に足のずれ、`frames` に主人公へ渡した各コマの値を記録します。

## 録画する

```sh
python3 scripts/mitaka-lab/lock.py gpu -- node scripts/mitaka-lab/run.mjs 'http://localhost:4321/?motion=old&light=old&cloth=old&hair=old&skin=old' .work/old.mp4 > .work/old.json
python3 scripts/mitaka-lab/lock.py gpu -- node scripts/mitaka-lab/run.mjs 'http://localhost:4321/' .work/new.mp4 > .work/new.json
```

録画には ffmpeg が必要です。出力先の後ろにコマ数を指定できます。省略時は 600 コマです。手動では `mode=manual` で開き、`window.lab` ができてから `window.lab.step()` で 1 コマ進め、canvas を読みます。`step(60)` なら 60 コマ分進めて描きます。`window.lab.report()` でその時点の記録を取得できます。録画は露出補正 0 段から始め、露出も 1/60 秒ずつ更新します。

## 新しい処理を組み込む

`next/` の下で各フォルダの `index.ts` から `setup()` を export します。非同期でも使えます。

- `light` は [PlatformLight](../../src/demos/mitaka-station/render.ts) を返します。`architecture` は駅共通の材質、`place` と `sunMask` はホームの GLB と階段の GLB の床（PlatformStone、Tarmac）の材質、`lights` は描画時のライトを受け取ります。`actor(mesh, material, root, id)` は主人公と乗客の材質ごとに `{ key, compile(program), update(position) }` を返します。主人公の id は undefined です。
- `motion` は [HeroOptions](../../src/demos/mitaka-station/next/hero.ts) の `{ controller, create, motion }` を返します。`select` が返す `current` と `previous` に収録の ID、秒、再生速度、左右反転の有無を入れます。`blend` は現在の収録の割合です。`select` で現行の姿勢を毎コマ更新し、`blend`、`look`、`pin` の順に呼びます。`fallback` は現行の足運びを使っているかを表します。`pin` の戻り値は右、左の順に 2 つの真偽値です。`controller(heading)` は速度と向きの追従処理を返し、`create(createActor)` は主人公を作ります。どちらも省略できます。布の試しを終えるまで MotionFrame は仮の型です。
- `cloth`、`hair`、`skin` は `{ prepare, cloth, hair, view, vertex }` のうち必要な関数を返します。同じ関数が複数あるときは、服、髪、肌の順に呼びます。`view(t, rig)` では描画する時刻の割合を受け取ります。髪を追加するときは材質の登録前に呼ばれる `prepare(root)` を使います。姿勢が決まると `cloth` と `hair` が同じ MotionFrame と rig を受け取ります。`rig.bones` は骨名、`rig.materials` はメッシュをキーにします。`rig.gaze` は目のシェーダーを初めてコンパイルした後に使えます。`rig.shoe` の値は m です。`vertex(mesh)` は対象だけに `{ key, apply(program) }` を返します。変形が異なるシェーダーには別のキーを使います。通常の描画、半透明の深度、反射、西日と床の影に同じ処理が入ります。

## 現行ページへの影響を確かめる

`baseline.mjs` は開発サーバーを起動します。第 2 引数にコミットを指定すると、`src/demos/mitaka-station/` 以下で読み込まれる TypeScript ファイルをその時点の内容に差し替えます。`next/` とモデルや画像などの素材は作業中のファイルを使います。標準では Playwright の Chromium を使います。Mac で GPU を使う場合は `METAL=1` を指定します。現行ページを時刻 0 で開き、乗客を登録してから素材がそろうまで描画を止めます。9 区画のモデルを取得できなかったり、簡易表示が残ったりすると検査に失敗します。HTTP で取得したファイルの一覧からは Vite のキャッシュ用の引数 `t` と `v` を除きます。

```sh
python3 scripts/mitaka-lab/lock.py gpu -- node scripts/mitaka-lab/baseline.mjs .work/before 1d85dc8
python3 scripts/mitaka-lab/lock.py gpu -- node scripts/mitaka-lab/baseline.mjs .work/after
cmp .work/before.json .work/after.json
cmp .work/before.png .work/after.png
```

ホームと人物も確認するときは `--views` を付けます。Chrome で `scripts/mitaka-review/` の撮影ページを開き、L1、S4、L7、P4（2 枚）、C1（6 枚）を撮ります。各画像の名前は `before-L1.jpg`、`before-C1-0001.jpg` などです。画素に差があれば、同じコードをもう一度撮り、撮り直しでも生じる差と比べます。

```sh
python3 scripts/mitaka-lab/lock.py gpu -- node scripts/mitaka-lab/baseline.mjs --views .work/before 1d85dc8
python3 scripts/mitaka-lab/lock.py gpu -- node scripts/mitaka-lab/baseline.mjs --views .work/after
```

## Mac で WebGL の E2E がタイムアウトするとき

マージ時にリーダーが `python3 scripts/mitaka-lab/lock.py gpu --first --limit 1200 -- pnpm test:e2e --config scripts/mitaka-lab/metal.config.ts --workers=5 --retries=2 --timeout=120000` で、WebGL のデモを Playwright の Chromium で Metal を使って描きます。デモの `meta.ts` から WebGL を使う名前を集め、テスト名に含むものと残りを分けます。後者は標準設定で実行します。
