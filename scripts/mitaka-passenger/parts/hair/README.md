# 乗客の髪

[hair.py](../hair.py) の `build(ctx, key)` は、選んだ顔の頭皮に沿って髪を作ります。キーによって、分け目、耳の周りの毛流れ、襟足の長さ、色を変えています。

| キー          | 髪型                                                                   |
| ------------- | ---------------------------------------------------------------------- |
| `base`        | 基準体の短髪。本人の右から額を横切らせ、耳の上で後ろへ流します。       |
| `bob`         | 前髪を少し左で分けた黒髪のボブ。耳の外を通る毛先を顎に向けて曲げます。 |
| `ponytail`    | 後頭部の低い位置でひとつに結び、耳の手前に後れ毛を残します。           |
| `fade`        | 黒い直毛を前と横に流し、耳の上と襟足に向けて少しずつ短く刈り上げます。 |
| `side-part`   | 本人の左で分けて右に流す短髪です。                                     |
| `center-part` | 中央の分け目から左右へ長さの違う束を重ね、襟足は毛先をばらします。     |
| `salt-pepper` | 額の両端で生え際が後退し、こめかみに白髪の多い短髪です。               |

毛束は地肌に沿う短い下毛、髪型ごとに流れを変えた束、輪郭から浮く細い毛を重ねています。髪の部品は肌の頂点色を変えません。顔を作るときに共通の生え際に沿って地肌に陰を付け、髪の側では短い毛をこめかみと額に重ねます。ひとつ結びの前髪は、分け目から耳へ流れる長い房と、額の途中で終わる細い毛を分けています。材質は `HairCards` で、UV の V 方向に根元から毛先へ髪を描きます。書き出し時のアルファのしきい値は 0.185 です。頭には共通骨格の `head` を使い、ボブとひとつ結びの長い毛先には `neck_01` の重みも少しずつ加えます。駅では [hair-motion.ts](../../../../src/demos/mitaka-station/people/hair-motion.ts) が歩幅と旋回に応じて毛先を遅らせます。ボブは耳の下、ひとつ結びは結び目の先から揺れます。髪と服の衝突は計算しません。

## 作り直す手順

[基準体の書き出し](../../README.md#glb-を作り直す)で `portrait.py` の `locks` が基準体の髪を作ります。頭皮の形が変わったら、同じ入力から残りの 6 種も作り直してください。下の例では確認用に基準体の髪と、ボブやひとつ結びに合わせる顔と体型も書き出します。

```sh
blender -b --factory-startup --python-exit-code 1 \
  --python scripts/mitaka-passenger/export-crowd.py -- .work/passenger \
  --out .work/hair-preview --part face/oval --part shape/f-standard \
  --part hair/base --part hair/bob --part hair/ponytail \
  --part hair/fade --part hair/side-part --part hair/center-part --part hair/salt-pepper
```

[確認画面](../../README.md#部品の組み合わせを確かめる)を `crowd.html?source=hair-preview` で開き、ブラウザのコンソールで `passengers.pose({hair:"bob"}, "idle", 0, 60, "face")` などを実行します。配布時の `base` は基準体に含め、単独の部品は加えません。

[距離に応じた間引き](../../../../src/demos/mitaka-station/people/detail.ts)では、書き出した GLB の V が 0.98 を超えるところを毛束の始まりとみなします。下毛の面は全ての毛束より先に並べ、8 列の画像の左から 5 列目を使います。V は 0.04〜0.94 に収め、どの距離でも残します。毛束の V は根元が 0.996、毛先が 0.09 です。ボブの長い毛と前髪の内側は 26 段で、浮かせた細い毛を除いて間引いても残ります。表側の前髪は 13 段で、遠くでは束の数を減らします。長い毛束は少し離れたときに 2 段ずつまとめます。さらに遠くの 2 段階では、同じ帯を長さ方向に 3 段または 5 段ずつまとめます。根元と毛先を残し、別の束にはつなぎません。

## 素材と許諾

毛束の形と、毛の色と透け具合を収めた画像はこのデモ用の自作です。外部の髪のモデルや写真、ゲームの素材は使っていません。

毛根を置く位置は共通の顔の表面から求めます。標準の頭部は MakeHuman Community の [MPFB 2.0.18 のコア素材](https://github.com/makehumancommunity/mpfb2/tree/0bf1118c5918b60c6f86c7ad7f05fa3cf1012613/src/mpfb/data) をもとに形を調整したものです。[コア素材の許諾](https://static.makehumancommunity.org/mpfb/faq/can_i_sell_models.html) は [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) です。髪の部品には頭部のメッシュも肌の画像も含めません。
