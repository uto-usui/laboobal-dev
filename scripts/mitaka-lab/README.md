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

このテストはページを開きません。以下は Chrome を開くため、作者が操作していないときに、`uptime` の 1 分の負荷が 40 以下なら実行します。40 を超えたら 10 分後に見直し、まだ超えていたら CPU を多く使う処理をリーダーに伝えます。ほかの処理は止めません。動きだけを試すときは保存先を毎回新しくします。

```sh
python3 scripts/mitaka-lab/lock.py gpu -- node scripts/mitaka-lab/live.mjs http://localhost:4321 test-results/live-trial --once toward stop directions
python3 scripts/mitaka-lab/lock.py gpu --limit 1200 -- node scripts/mitaka-lab/live.mjs http://localhost:4321 test-results/live-all
```

1600 × 900、画素の倍率 2、歩く速さ 1.4 m/s で、新しい光、動き、上着、ズボン、髪を使います。場面名を省くと、ホームを西へ歩く `west`、カメラに向かって歩く `toward`、歩いて止まり電車を見る `stop`、カメラを東へ向けて前進する `east` と後退する `east-back`、階段の `up` と `down`、コンコースの `hall` を各 10 秒ずつ 3 回、8 方向の歩きと引き返しの `directions` を 1 回試します。`--once` は各場面を 1 回だけ試します。以前の `east` と同じ操作を再現するときは `east-back` を使います。

動きの検査では、カメラを南へ向けた `cross` も試します。北へ 4 秒歩き、6 秒止まります。西を向いた画面だけでは、体が反転しても頭の位置がほとんど変わらないことがあるためです。描く速さの合否には使いません。

最初の 60 コマは GPU が 1 コマずつ描き終わるのを待ち、それ以降は描き終わっていないコマを 2 つまで許します。計測は 60 コマが終わってから始めます。`meta.warmup` の `submitted` は最初の 60 コマを送った時刻、`readyAt` はその完了を確認した時刻です。どちらもページを開いてからのミリ秒です。

電車が画面に写る時間をそろえるため、準備にかかる約 3 秒を見込んで、駅の時計を `stop` は 94 秒、ほかの操作と前後の基準は 95 秒から始めます。実際に最初のキーを押したときの駅の時刻は、各記録の `inputs[0].stationTime`（秒）で確認できます。

各回の JSON にキー操作と、画面に描く瞬間の時刻、更新番号、補間の割合、根元の向きと傾き（度）、頭の位置（画面の左上からの画素）、根元の位置（m）を残します。`summary.json` の `motion` は補間の有無、根元の傾き、向きの反転、頭のずれを調べた結果です。

頭のずれは、前後のコマの位置から対象のコマの時刻に合わせて求めた位置との差です。時刻の差は更新番号と補間の割合の合計の差を 60 で割って求めます。`toward` と `cross` の歩行中は最大 12 画素以内（`towardPx`）、キーを離して 2 秒後からは最大 2 画素以内（`idlePx`）とします。

各コマの `contact` には、右足、左足の順に接地状態を記録します。停止後の頭の速さは毎秒 120 画素までです。`stop` では、足を踏み直さずに体重を移す動きもあるので、速さを測る 2 コマとその前後 0.5 秒の記録で両足がずっと着いていれば、毎秒 200 画素まで認めます。接地の記録が足りないときは毎秒 120 画素のままです。`idlePxPerSecond` は停止後の最高速度です。上限は区間ごとに変わるため、判定は `failures` で確認してください。

`stop` では最後のコマのあとも 0.5 秒間、接地状態を `contactTail` に記録します。この間の描画間隔や頭の動きは集計に含めません。

### 描く速さの判定

通常の操作では動きの検査に落ちると終了コードが 1 になります。描く速さを判定するときは、次のコマンドを同じ保存先で 3 回実行します。1 回ごとにロックを解放し、終了から次の開始まで 10 分以上あけます。処理名を含むため、保存先は `.work/` の中にします。

```sh
python3 scripts/mitaka-lab/lock.py gpu cpu -- node scripts/mitaka-lab/live.mjs http://localhost:4321 .work/live-rounds --round --control http://localhost:4468 --reference .work/previous/decision-3.json
```

この例では、検査対象を 4321 番、合格済みの `e1b195c5` を別の作業場所で 4468 番に起動し、以前の基準 48.80 ms を記録した判定ファイルを使います。目的に応じて、次の指定を一つだけ `--round` に追加します。指定を変えるときは新しい保存先を使います。

| 指定            | 測る内容                                                                                                                                              |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--integration` | 取り込み後の確認。通常の 3 操作が最初の有効な回で条件を満たせば合格です。満たさなければ、あと 2 回測って 3 回分で決めます。`--reference` が必要です。 |
| `--east-only`   | 東向きの描画を軽くしたあと、前後の基準と東への前進だけを測ります。                                                                                    |
| `--with-east`   | 作者に見せる直前の確認。通常の 3 操作のあとに東への前進を加え、4 操作すべてを同じ条件で判定します。                                                   |

東へ進む操作は x = −66、z = 3.6 から始め、↑ を 10 秒押します。東を加えても前後の基準は従来どおり西向きです。

1 回につき現行の西向き（`shadow=full&wait=1`）、新しい `west`、`toward`、`stop`、現行の西向きの順に 10 秒ずつ測ります。この前後に、`--control` のサーバーでカメラに向かって歩く操作を 10 秒ずつ加えます。`round-N.json` に各コマと前後の負荷、`decision-N.json` に判定と採用した回、除いた回と理由が残ります。最初の 3 回で得た現行の平均 6 個の中央値が `normal` です。基準の描き方、Chrome、macOS が変わったときだけ、`--reference` を外して通常の 3 操作で基準を決め直します。

現行の西向きの平均が基準より 15% を超えて遅いか、合格済みのページで 35 ms 超の割合が 10% を超えたら、前後の片方だけでもその回を除きます。両方に当てはまっても 1 回と数えます。`pending` の間は 1 回ずつ追加します。除外が 3 回に達すると `unknown` です。リーダーに伝え、日を改めて同じ保存先で続けます。

`stats` は場面ごとに採用した全コマを合わせた値で、`over35` と `over20` はそれぞれ 35 ms と 20 ms を超えた割合（0〜1）、`max` は最長の間隔です。全場面で平均 34.2 ms 以下、`over35` が 5% 以下なら `pass`、通常の判定では 3 回で条件を満たさず全場面で 10% 以下なら 6 回まで測ります。最終的に条件を満たさなければ `fail` です。`fail` と `unknown` は終了コード 1 です。`fps60` は平均 17.5 ms 以下、`over20` が 5% 以下かを示します。動きの検査結果は各回の `results` に別に残します。

## 描画に時間がかかる原因を調べる

`live.mjs --round` で不合格になった操作を、変更前、変更後、変更前の 3 ページで再現します。変更前を 4468 番、変更後を 4321 番で起動した例です。操作は `west`、`toward`、`stop`、`east` から選び、毎回新しい保存先を指定します。同じサーバーの機能を切り替えて比べるときは、変更前の URL に `?skin=old` などを付けます。

```sh
python3 scripts/mitaka-lab/lock.py gpu cpu -- node scripts/mitaka-lab/cause.mjs http://localhost:4468 http://localhost:4321 toward .work/cause-toward
```

操作できるまでの待ち時間を 3 秒にそろえ、同じ 10 秒の操作を 12 コマずつ、ページの順を入れ替えながら進めます。`frames.json` に 1 コマの更新開始から描画命令を出し終わるまで（`js`）と、画面の 1 画素を読み戻すまで（`total`）の時間をミリ秒で記録します。毎回描き終わるのを待つので、この時間は実際に操作するときの描画間隔とは異なります。

`result.json` の `total.difference` は、各組の変更後の平均から変更前 2 ページの平均を引いた値の中央値です。変更前同士の差の中央値（`total.noise`）がどちら向きでも 1 ms を超えれば `repeat` で測り直します。それ以外で `difference` が 1 ms を超えれば `increase`、残りは `keep` です。`keep` だけ終了コードが 0 になります。この比較で 30 コマの合否は変えません。

## 場所と操作を指定する

[見本の 10 秒](http://localhost:4321/lab/mitaka-platform/?mode=sample)では、デモの 98 秒から西へ約 8 m 歩いて止まり、106.5 秒から東へ引き返します。カメラは西を向いたままです。途中で移動キーを押すと自分の操作に切り替わります。開始時点の乗客は指定時刻から動き始めます。開始前の移動は再現しません。

| URL の引数                                            | 内容                                                                                                                                 |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `x=-52&y=0&z=3.6&heading=-1.5707963267948966&time=98` | 初期位置（m）、体の向き（+z から +x へラジアン）、開始時刻（秒）です。                                                               |
| `yaw=3.141592653589793&pitch=0.12&fov=55`             | 追従カメラの向き（+x から +z へラジアン）、俯角（ラジアン）、縦の画角（度）です。                                                    |
| `camera=-52,1.6,-1.2,-62,1.35,-5.2`                   | カメラの位置と見る点を x, y, z の順で指定するとカメラを固定します。                                                                  |
| `speed=1.7`                                           | 歩く速さを 1.4 m/s から 1.7 m/s に変えます。                                                                                         |
| `wait=1`                                              | GPU が直前のコマを描き終わるまで、次の描画を待ちます。                                                                               |
| `shadow=full`                                         | 西日の影と主人公のまわりの影を、軽くする前の方法で毎コマ描き直します。                                                               |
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

[作業計画の測り方](../../docs/mitaka-platform-plan.md#描く間隔の測り方)に従い、同じ保存先を使って表の 1 行ずつ順番に測ります。ほかの処理は止めません。まず `noise` と `all` を続けて測り、残りの 3 行は `--last` を付けて別々に並びます。

```sh
python3 scripts/mitaka-lab/lock.py gpu cpu -- node scripts/mitaka-lab/run.mjs http://localhost:4321 --suite .work/mitaka-timing --row noise
python3 scripts/mitaka-lab/lock.py gpu cpu -- node scripts/mitaka-lab/run.mjs http://localhost:4321 --suite .work/mitaka-timing --row all
python3 scripts/mitaka-lab/lock.py gpu cpu --last -- node scripts/mitaka-lab/run.mjs http://localhost:4321 --suite .work/mitaka-timing --row light
```

1920 × 1080、1.4 m/s、10 秒の見本で、素材の読み込みと初回描画を済ませてから測ります。現行と今回を 6 組、順番を 1 組ごとに入れ替えて測ります。GPU の使用率は記録だけに使います。布は上着とズボンそれぞれの収録区間の本数、データと索引の SHA-256 を記録します。肌を含む比較では新しい保存先を使い、各コマンドに `--skin` を付けます。肌が新しくなるのは `all` の今回側だけです。

| ファイル      | 今回の側に使う処理           |
| ------------- | ---------------------------- |
| `noise.json`  | すべて現行                   |
| `all.json`    | 光、動き、服と髪をすべて変更 |
| `light.json`  | 光だけ変更                   |
| `motion.json` | 動きだけ変更                 |
| `cloth.json`  | 服と髪だけ変更               |

`summary.md` に機種、日時、コミット、描画間隔の平均と上位 5% の境目、現行との差（ms と %）、各回の平均と前後の負荷を出します。合否には `all.json` の全描画間隔から求めた平均と上位 5% の境目だけを使います。GPU 時間と描画を待った回数は記録に残します。

現行同士の平均の差の絶対値が 5% を超えたら `repeat` です。時間をあけ、同じ保存先で `noise` と `all` をもう一度実行します。`noise-12.json` と `all-12.json` に 12 組分を保存し、まだ 5% を超えていれば `unknown`（見分けられない）です。差が 5% 以内なら平均と上位 5% のそれぞれで増加量を現行同士の差の絶対値と比べます。両方ともその範囲内なら `pass`、どちらかが超えたら `increase` です。

### 作業中の確認

```sh
python3 scripts/mitaka-lab/lock.py gpu cpu -- node scripts/mitaka-lab/run.mjs http://localhost:4321 --smoke > .work/smoke.json
python3 scripts/mitaka-lab/lock.py gpu cpu -- node scripts/mitaka-lab/run.mjs 'http://localhost:4321/?speed=1.7' > .work/timing.json
node --test scripts/mitaka-lab/comparison.test.mjs
```

`--smoke` は現行と今回を 12 コマずつ動かします。引数なしの個別比較は指定した URL の条件で 6 組測ります。どちらも合否の判定を行いません。単体テストには模擬データを使います。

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
