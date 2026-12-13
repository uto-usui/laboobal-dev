# 乗客の顔と手

[face.py](../face.py) は、[白いシャツの乗客](../../../../src/demos/mitaka-station/people/passenger.md)と同じ骨格に合わせて、架空の成人の顔を5種類作ります。

| 部品名            | 年代と性別 | 形の違い                                     |
| ----------------- | ---------- | -------------------------------------------- |
| `face/oval`       | 成人女性   | 顎を細くし、目尻と眉山を上げています。       |
| `face/round`      | 成人女性   | 下顎を短くし、頬に丸みを持たせています。     |
| `face/soft-older` | 年配の女性 | 頬の厚みを残し、目尻と耳たぶを下げています。 |
| `face/lean-older` | 年配の男性 | 鼻筋を高くし、頬骨の下をくぼませています。   |
| `face/broad`      | 成人男性   | 顎と鼻翼の幅を広げ、眉を低くしています。     |

[基準体の入力](../../README.md)を用意したら、リポジトリのルートで次のように書き出します。

```sh
blender -b --factory-startup --python-exit-code 1 --python scripts/mitaka-passenger/export-crowd.py -- .work/passenger \
  --part face/oval --part face/round --part face/soft-older \
  --part face/lean-older --part face/broad --out .work/parts
```

目、まぶた、まつげ、眉、口の内側を肌と一緒に変形します。肌の色、法線、粗さは変形前の面に合わせておき、顔の形が変わっても鼻や唇に模様がついていくようにしています。頭皮には毛の色を付けません。髪を作るときは目的の顔を `--face face/oval` のように指定すると、その人の頭皮、耳、首を含む面に沿わせられます。

首の付け根と手の形は共通です。手の色は顔に合わせ、手の狭い UV 領域には顔のきめを入れません。共通の56本の骨を使い、細分割後の重みを頂点ごとに4本以内に収めています。視線と表情は固定です。

## 出所と許諾

- 頭、首、手、変形用の重みには MakeHuman Community の [MPFB 2.0.18 のコア素材](https://github.com/makehumancommunity/mpfb2/tree/0bf1118c5918b60c6f86c7ad7f05fa3cf1012613/src/mpfb/data)を使いました。[コア素材の許諾](https://static.makehumancommunity.org/mpfb/faq/can_i_sell_models.html)は [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) です。基準体の形を調整し、服で隠れる面を省いています。
- 肌の下地は、このデモ用に Codex の画像生成で作った[架空の成人の顔](../../complexion-source.png)です。画像の扱いは [OpenAI の利用規約](https://openai.com/policies/terms-of-use/)の出力に関する条項に従います。元絵の目や眉を除いた基準体の肌に、顔ごとの血色、細かい色むら、しわ、しみを加えました。
- 目、眉、まぶた、まつげ、涙の縁と顔の変形はこのデモ用に作りました。実在する人の写真やゲーム、駅の画像はモデルに使っていません。
