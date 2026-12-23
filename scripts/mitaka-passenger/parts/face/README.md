# 乗客の顔と手

[基準体](../../../../src/demos/mitaka-station/people/passenger.md)を含めて、架空の通勤客の顔を 10 種類作ります。[R47 の正面と斜めの一覧](../../../../src/demos/mitaka-station/progress/r47-faces/lineup.webp)は各段の左が男性、右が女性です。[20 代の顔と首の比較](../../../../src/demos/mitaka-station/progress/r49-hair/faces.webp)では、左が R48、右が R49 です。

| 設定した年代 | 男性                                           | 女性                                                          |
| ------------ | ---------------------------------------------- | ------------------------------------------------------------- |
| 20 代        | `base` は下顎の角を残した細長い輪郭            | `round` は頬に丸みを残し、顎先を穏やかに絞った形              |
| 30 代        | `broad` は幅のある顎と低い眉                   | `oval` は顎を絞り、上まぶたに深い折り目                       |
| 40 代        | `angular` は頬骨の下を絞り、張った顎を残した形 | `heart` は目尻と口角が上がり、顎先の細い形                    |
| 50 代        | `full-older` は口元と下顎の脇に厚みのある形    | `fine-older` は頬が薄く、鼻筋の長い形                         |
| 60 代        | `lean-older` は細長い輪郭と頬骨の下のくぼみ    | `soft-older` は少し下がった目尻と口角の外側に残る頬のふくらみ |

## 作り方

[marks.json](marks.json) の値はこのデモ用に決めた寸法と色です。写真や設定画、個別の人物のモデルは入力に使いません。主人公と専用の乗客 3 人には[別の手順](../../study/README.md)があります。

- [face.py](../face.py) は、共通の頭のうち、頬骨、下顎、顎先、喉を別々に動かします。額から鼻根、鼻先にかけて奥行きを変え、上唇の山と下唇の丸みを整えます。年齢に応じて頬の厚みを口角の脇へ移し、目の下や耳たぶの位置を下げます。
- `pupil` は瞳の中心の間隔、`eyeWidth` は目頭から目尻までの幅、`opening` は目の縦の開きです。単位は mm です。目とまぶたを同じ式で動かし、まぶたの外側を変形後の肌の色と法線になじませます。実際に描く範囲は、目尻の傾き、表情、立体の重なり、視点によっても変わります。
- `chin` は顎先を持ち上げる量、`drop` は眼窩を下げる量、`neck` は首の半幅です。顎を下げると襟との間が狭くなるので、[着せ替え](../../../../src/demos/mitaka-station/people/wardrobe-loader.ts)で `round` の頭の骨を 16 mm、`base` を 8 mm 上げます。身長を反映する前の値で、顔と髪が一緒に上がります。
- [skin.py](../skin.py) で血色、しみ、剃り跡、しわ、毛穴を描きます。頬や鼻の赤みには毛穴より広い間隔で濃淡を付けます。鼻筋や額、唇の反射を狭く、頬の反射を広くするために、色と同じ座標で粗さと起伏を決めます。肌の色と法線は 3072 × 3072、粗さは 768 × 768 です。眉は縮小しても毛流れが残るように画像と立体を重ねます。
- [耳の形](../../study/finish.py)と[周囲の面で遮られる光の計算](../../study/ambient.py)は専用の人物とも共通です。乗客は髪型を取り替えるので、髪型に固有の影は肌に焼き込みません。生え際には[髪](../hair/README.md)の共通の輪郭に沿って陰を付けます。
- 頭、首、手は同じ `Skin` の面です。顔の変位は首から上だけに適用し、手は共通の位置を保ちます。体型や服を替えても手と前腕、首と顔の肌色をそろえます。共通の 56 本の骨に割り当てる重みは、細分割後も頂点ごとに 4 本以内に収めます。

[基準体の入力](../../README.md#glb-を作り直す)を用意したら、リポジトリのルートで実行します。次の例は比較用に基準体の顔と全ての顔部品を書き出します。

```sh
blender -b --factory-startup --python-exit-code 1 --python scripts/mitaka-passenger/export.py -- .work/passenger
blender -b --factory-startup --python-exit-code 1 --python scripts/mitaka-passenger/export-crowd.py -- .work/passenger \
  --part face/base --part face/oval --part face/round --part face/soft-older \
  --part face/lean-older --part face/broad --part face/angular --part face/heart \
  --part face/full-older --part face/fine-older --out .work/parts
```

頭皮や耳の位置を変えたときは髪も書き出します。比較用の `face/base.glb` は配布用の一覧に加えません。配布するときは[部品を書き出す](../../README.md#部品を書き出す)手順を使います。基準体の顔と髪は `passenger.glb` に入ります。

## 駅での見え方

[配役](../../../../src/demos/mitaka-station/people/outfit.ts)は、まず体型、顔、髪、服、持ち物を選びます。`variantOf` は同じ性別・年代の区分で組み合わせが可能な別の顔を指定します。同じ顔と髪型が再び選ばれると、顔だけが順に入れ替わります。髪や肌の色もこのときに決まります。

[目の描画](../../../../src/demos/mitaka-station/people/hero-eyes.ts)では、虹彩と角膜の反射を視線に合わせ、目頭の赤みとまぶたの影は目の縁に残します。[表情](../../../../src/demos/mitaka-station/people/expression.ts)は左右の角膜から閉じ目を求め、上まぶたは下まぶたより長い距離を動かします。涙の膜は下まぶたに沿って閉じ目の奥へ収めます。

[肌の画像](../../../../src/demos/mitaka-station/people/skin-detail.ts)は、初回は色と法線を 384 × 384 で読みます。近くの人だけ 1536 × 1536、3072 × 3072 の順に細かい段を追加します。正面、斜め、横から、まぶたの縁、顎と喉の境目、こめかみから耳までの毛の密度を確認してください。

## 出所と許諾

頭、首、手、変形用の重みには MakeHuman Community の [MPFB 2.0.18 のコア素材](https://github.com/makehumancommunity/mpfb2/tree/0bf1118c5918b60c6f86c7ad7f05fa3cf1012613/src/mpfb/data)を使いました。[コア素材の許諾](https://static.makehumancommunity.org/mpfb/faq/can_i_sell_models.html)は [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) です。顔の造形、肌の画像、目、眉、まつ毛、涙の縁はこのデモ用に作りました。
