# 三鷹駅の乗客の上着

[上着の作り方](../top.py)は、腕を下ろした基準体に合わせています。4 月中旬を想定し、既存の白い長袖シャツ（`top/base`）に次の 8 着を加えます。

| 部品           | 分類   | 形の違い                                                                       |
| -------------- | ------ | ------------------------------------------------------------------------------ |
| `top/blouson`  | light  | 胸まで閉めたファスナー、立ち襟、斜めのポケット、短い裾                         |
| `top/cardigan` | light  | 開いた前身頃、編み地の前立てと長い袖口                                         |
| `top/blouse`   | shirt  | 折り襟、肘の下でまとめた袖、ボトムに入れる裾                                   |
| `top/tee`      | shirt  | 丸首、ゆったりした半袖、外に出す裾                                             |
| `top/suit`     | suit   | 腰を絞った二つボタンのジャケット、白いシャツ、丸く開いた前裾                   |
| `top/knit`     | knit   | 薄い編み地、細い長袖、裾と手首のリブ                                           |
| `top/coat`     | coat   | 膝上までの前開き、広い下襟、脚に合わせて開く裾                                 |
| `top/blazer`   | blazer | 三つボタンの短いジャケット、白いシャツ、えんじのネクタイ。校章は付けていません |

## 書き出し

[乗客の素材の準備](../../README.md#glb-を作り直す)と同じ入力を使います。リポジトリのルートで実行します。

```sh
blender -b --factory-startup --python-exit-code 1 \
  --python scripts/mitaka-passenger/export-crowd.py -- .work/passenger \
  --part top/blouson --part top/cardigan --part top/blouse --part top/tee \
  --part top/suit --part top/knit --part top/coat --part top/blazer --out .work/parts
```

型紙の寸法は mm で指定し、頂点は m に直して共通の 56 本の骨に結び付けます。身頃の腕ぐりと袖山は 72 辺で合わせ、脇と肩で両側の曲率をならします。肘を覆う袖には `Elbow_l` と `Elbow_r` の補正を付けます。コートは前裾の左右でそれぞれの太腿に追従し、背中の中央では両脚の動きを混ぜます。布と手や荷物の衝突は再生時に計算していません。

前開きの中の服は胸から腰に見える範囲だけを作り、袖は一重にしています。色替えの対象は表地と縁に使う `Shell` です。ボタンやファスナー、内側の服、ネクタイの色は固定しています。半袖とブラウスには手首から袖の内側までの腕を付けます。腕の `Skin` は標準の手の下地色です。組み合わせる顔の手に合わせて肌色を変える場合は、前腕にも手と同じ材質を使えるよう、手の領域に UV を割り当てています。

## 出所と許諾

衣服の形、しわ、編み目と織り目の法線マップ、ボタン、ファスナー、ポケット、ネクタイの形と柄はこのデモのために作りました。既存の白シャツの [tailor.py](../../tailor.py) と同じ骨の重みと肩の調整処理を使い、[anatomy.py](../../anatomy.py) の首の断面に襟を合わせました。外部の服のモデルや画像は使っていません。

基準体、骨格の元になる関節と、露出する腕の面と重みには MakeHuman Community の [MPFB 2.0.18 のコア素材](https://github.com/makehumancommunity/mpfb2/tree/0bf1118c5918b60c6f86c7ad7f05fa3cf1012613/src/mpfb/data)（[コア素材の許諾](https://static.makehumancommunity.org/mpfb/faq/can_i_sell_models.html)、[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)）を使いました。[body.py](../../body.py) で体型と腕の向きを調整した後、袖から出る腕の面を取り出して細分割しました。歩行などの素材と加工については[白シャツの乗客のクレジット](../../../../src/demos/mitaka-station/people/passenger.md)を参照してください。
