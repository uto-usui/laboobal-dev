# 作者に見せるページの準備

`pnpm dev` で [比較ページ](http://localhost:4321/lab/mitaka-compare/) を開きます。ポートは起動時の表示に合わせてください。最初は新しいホームを操作できます。画面下で今のデモと切り替えられます。

## 最初に光と動きを見てもらう

上着、髪、肌は今のデモと同じです。作者が操作している間は撮影、計測、Blender での計算を止めます。重さはまだ聞きません。

1. 新しいホームで歩きます。初めの速さは 1.4 m/s です。
2. 立ち止まって電車を見る場面と、歩いて引き返す場面で「駅を歩く人に見えるか」を聞きます。光と速さはそろえ、「今の動き」と「新しい動き」を並べます。「顔を拡大」を押すと両方の顔を大きく見られます。
3. 「ゆっくり歩く」（1.4 m/s）と「速めに歩く」（1.7 m/s）を自分で試してもらいます。同じ位置から続けて歩けるように、その場で速さを変えます。
4. 走って引き返す途中で体が起きるところを動画で見ます。「止まってからの一歩」では ↑ を離し、止まってから ↓ を押して動き出しを試します。次に階段で向き直るときの足の滑りを横から見ます。「足元をスローで見る」を押すと、向き直るところだけを拡大して再生します。秒数は元の動画の再生位置です。
5. 「操作の手ごたえ」では、歩いている途中に ↑ から ↓ へすぐに切り替えます。反対へ進み始めるまでの間を長く感じるか、両方の動きで試してもらいます。
6. [直せていない点](http://localhost:4321/lab/mitaka-compare/#notes)を一覧で確認できます。動画や操作を見直すときは一覧のリンクを開き、ブラウザの「戻る」で一覧に戻ります。階段の下り始めは文章だけで伝えます。

光についてはすでに感想をもらったので、光の 3 場面は上のメニューと一覧の下の「光の比較を見る（任意）」から開けます。場面の順番と一文は [scenes.ts](scenes.ts) にあります。空の項目は目次にも画面にも出ません。服と髪、見本の作品との比較は次の回で扱います。

## 光を撮り直す

[計画](../../docs/mitaka-platform-plan.md#gpu-と-cpu-を順番に使うためのルール)に従い、ブラウザでの撮影は GPU のロックを取ってから行います。撮影ごとに別のフォルダ名を使います。前に撮ったものは残します。次の例では `session-a` を未使用の名前に変えてください。

```sh
python3 scripts/mitaka-lab/lock.py gpu --first -- node scripts/mitaka-lab/shoot.mjs --url http://localhost:4321 --old S1 L3 E1 --out .work/session-a/before
python3 scripts/mitaka-lab/lock.py gpu --first -- node scripts/mitaka-lab/shoot.mjs --url 'http://localhost:4321/?motion=old&cloth=old&hair=old&skin=old' S1 L3 E1 --out .work/session-a/after
```

同じ画角の左右で、光以外の設定をそろえます。電車が停まるホーム、向かいのホーム、日なたに立つ人の順に、今のデモと新しいホームを並べます。画像を押すと大きく表示でき、拡大中も左右の絵を切り替えられます。

作者に見せる自作の静止画 6 枚は `scripts/mitaka-lab/assets/light/` から読み込みます。比較ページと一緒にコミットし、別の作業環境でも同じ画像を開けるようにします。撮り直したときは、確認した 6 枚だけを `old/` と `new/` に反映します。公開用の `public/` には置きません。進捗の記録に使う画像はアートディレクターに渡します。

## 動画を撮り直す

[motion-scenes.json](motion-scenes.json) に操作、時刻、カメラをまとめました。すべて 1280 × 720、毎秒 60 コマ、光だけ新しくし、上着、髪、肌を現行にそろえます。`--old` を付けると光も元に戻るので、動きだけを比べるときは使いません。

| 撮影名  | 場面                         | 長さ | 視点                                                |
| ------- | ---------------------------- | ---- | --------------------------------------------------- |
| face    | 東へ歩いて止まり、電車を見る | 9 秒 | 遊ぶ視点で西向き                                    |
| turn    | 西へ歩いて引き返す           | 5 秒 | 遊ぶ視点で西向き                                    |
| runback | 走って引き返す               | 5 秒 | 遊ぶ視点で西向き                                    |
| half    | 上りの途中で引き返す         | 3 秒 | 横から。開始位置を東へ 0.18 m ずらし、3〜6 秒を使う |
| down    | 1 段目で足が浮くか調べる     | 4 秒 | 横から。階段の上端から 2.2 m 手前で開始。判定用のみ |

実行ごとに新しい保存先を作ります。撮影が長引く場合は場面ごとに GPU のロックを取り直します。

```sh
base='http://localhost:4321/?speed=1.4&light=new&cloth=old&hair=old&skin=old'
out=.work/session-b
python3 scripts/mitaka-lab/lock.py gpu --first -- node scripts/mitaka-lab/shoot.mjs --url "${base}&motion=old" --video face turn --out "$out/before"
python3 scripts/mitaka-lab/lock.py gpu --first -- node scripts/mitaka-lab/shoot.mjs --url "${base}&motion=new" --video face turn runback --out "$out/after"
python3 scripts/mitaka-lab/lock.py gpu --first -- node scripts/mitaka-lab/shoot.mjs --url "${base}&motion=old&silhouette=1" --video face turn --out "$out/outline-before"
python3 scripts/mitaka-lab/lock.py gpu --first -- node scripts/mitaka-lab/shoot.mjs --url "${base}&motion=new&silhouette=1" --video face turn runback --out "$out/outline-after"
python3 scripts/mitaka-lab/lock.py gpu --first -- node scripts/mitaka-lab/shoot.mjs --url "${base}&motion=new&solo=1" --video half down --out "$out/stairs"
node scripts/mitaka-lab/check-video.mjs "$out"/*/*.mp4
```

撮影時に各コマの更新番号を `.frames.json` に残します。検査では、更新番号が指定どおりに進むこと、MP4 のコマ数・長さと全コマの表示時刻が合うこと、連続する 2 コマが同じ画像になっていないことを確かめます。FFmpeg と ffprobe が必要です。同じ画像が続いた場合は元の JPEG と照合し、動きそのものが止まっていたか、録画の問題かを切り分けます。

検査後、動画を `assets/motion/` へ、例えば `before/face.mp4` は `face-before.mp4`、`outline-after/face.mp4` は `face-outline-after.mp4` として反映します。`stairs/half.mp4` は `half-after.mp4` にします。`down.mp4` はアートディレクターに渡し、ページには入れません。元の記録は消しません。

作者に渡す前に、[計画の見せ方](../../docs/mitaka-platform-plan.md#見せ方)で最新の条件を確認します。足の跳びと、向きを変えてすぐに止まったときの足の間隔の修正がそろっているかを確かめてください。直した動きで撮った動画を人の担当のアートディレクターに見てもらい、コマの検査結果を添えます。初めて見る人にはページの URL だけを渡し、見るところが分かるかも確かめます。通常の再生では等速で、スローとシルエットは押したときだけ有効になります。階段は足と段の位置関係が必要なので、床の消えるシルエットは使いません。
