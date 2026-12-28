# 作者に見せるページの準備

`pnpm dev` で [比較ページ](http://localhost:4321/lab/mitaka-compare/) を開きます。ポートは起動時の表示に合わせてください。最初は新しいホームを操作できます。画面下で今のデモと切り替えられます。

[scenes.ts](scenes.ts) に場面と見るところの一文を置きます。空の項目は目次にも画面にも出ません。まずホームを歩き、光と動きを見比べてから、歩く速さを試します。そのあとで見本と見比べ、最後に気になるところを確認します。今は光までを見せます。操作画面も光だけを替え、動きと服は現行のままです。アートディレクターが確認したら `preview` の該当する値を `new` に変えます。

## 光を撮り直す

[計画](../../docs/mitaka-platform-plan.md#gpu-と-cpu-を順番に使うためのルール)に従い、ブラウザでの撮影は GPU のロックを取ってから行います。撮影ごとに別のフォルダ名を使います。前に撮ったものは残します。次の例では `session-a` を未使用の名前に変えてください。

```sh
L="$(git rev-parse --path-format=absolute --git-common-dir)"
lockf -k "$L/mitaka-gpu.lock" node scripts/mitaka-lab/shoot.mjs --url http://localhost:4321 --old S1 L3 E1 --out .work/session-a/before
lockf -k "$L/mitaka-gpu.lock" node scripts/mitaka-lab/shoot.mjs --url 'http://localhost:4321/?motion=old&cloth=old&hair=old&skin=old' S1 L3 E1 --out .work/session-a/after
```

同じ画角の左右で、光以外の設定をそろえます。電車が停まるホーム、向かいのホーム、日なたに立つ人の順に、今のデモと新しいホームを並べます。画像を押すと大きく表示でき、拡大中も左右の絵を切り替えられます。

作者に見せる自作の静止画 6 枚は `scripts/mitaka-lab/assets/light/` から読み込みます。比較ページと一緒にコミットし、別の作業環境でも同じ画像を開けるようにします。撮り直したときは、確認した 6 枚だけを `old/` と `new/` に反映します。公開用の `public/` には置きません。進捗の記録に使う画像はアートディレクターに渡します。

## 動画を用意する

遊ぶときと同じ追従カメラを使い、同じ操作で 10 秒以内の録画を 2 本用意します。光をそろえて動きだけを比べる例です。G3 はホームで歩き、止まり、振り返る 10 秒です。G1 は歩いて止まり、反対へ歩く場面、G2 は走って引き返す場面です。カメラを固定した横からの映像は使いません。

```sh
L="$(git rev-parse --path-format=absolute --git-common-dir)"
lockf -k "$L/mitaka-gpu.lock" node scripts/mitaka-lab/shoot.mjs --url 'http://localhost:4321/?light=new&motion=old&cloth=old&hair=old&skin=old' --video G3 --out .work/session-a/walk-before
lockf -k "$L/mitaka-gpu.lock" node scripts/mitaka-lab/shoot.mjs --url 'http://localhost:4321/?light=new&motion=new&cloth=old&hair=old&skin=old' --video G3 --out .work/session-a/walk-after
lockf -k "$L/mitaka-gpu.lock" node scripts/mitaka-lab/shoot.mjs --url 'http://localhost:4321/?light=new&motion=old&cloth=old&hair=old&skin=old&silhouette=1' --video G3 --out .work/session-a/outline-before
lockf -k "$L/mitaka-gpu.lock" node scripts/mitaka-lab/shoot.mjs --url 'http://localhost:4321/?light=new&motion=new&cloth=old&hair=old&skin=old&silhouette=1' --video G3 --out .work/session-a/outline-after
```

`motion` に次のように追加します。動画の上には、アートディレクターが決めた見るところを一文だけ出します。最初は普通の速さです。スローとシルエットはボタンを押したときだけ切り替わります。左右とも同じ長さにし、両方にシルエットを用意したときだけ `silhouette` を指定します。

```ts
const motion: Clip[] = [
  {
    id: 'stop',
    kind: 'clip',
    title: '止まったとき',
    focus: '止まったあとの立ち方を見てください。',
    pictures: [
      {
        label: versions[0],
        src: '/.work/session-a/walk-before/G3.mp4',
        silhouette: '/.work/session-a/outline-before/G3.mp4',
      },
      {
        label: versions[1],
        src: '/.work/session-a/walk-after/G3.mp4',
        silhouette: '/.work/session-a/outline-after/G3.mp4',
      },
    ],
  },
]
```

開発用の URL が開けるか、撮影した環境で確かめてから渡します。確認用の動画は撮影した環境に残し、作者と確認した自作の映像のうち制作の経過を残すものを記録の担当に渡します。手元の絶対パスやほかの人の作品の画像・動画はコミットしません。

## 残りの項目を追加する

- `speed` に `{ id: 'pace-test', kind: 'speed', title: '歩く速さ', focus: '両方の速さで歩いてみてください。' }` を入れます。歩く速さを 1.4 m/s と 1.7 m/s に切り替えて、作者自身に歩いてもらいます。
- `references` には `kind: 'still'` とし、`pictures` に「目標の作品」「実際のホーム」「新しいホーム」の順で `label` と `src` を入れます。ほかの人の作品や現地の写真は、利用できる手元の素材をその場で参照します。Cycles の画像は入れません。
- `issues` は `motion` と同じ形式です。1 件につき短い動画と一文に絞り、現象を見て許すか直すかを判断できるようにします。数値の説明は別に残します。
- 各項目の `id` はページ内で重複させません。項目を加えたら、初めて見る人の立場で、操作方法を読まなくても進めるか、どこを見ればよいか、記号やファイル名が出ていないかを確認します。
