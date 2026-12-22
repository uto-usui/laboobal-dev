# 乗客の髪

[女性 7 型](../../../../src/demos/mitaka-station/progress/r48-hair/women.webp)と[男性 9 型](../../../../src/demos/mitaka-station/progress/r48-hair/men.webp)を、正面、斜め、後ろから見られます。髪型と毛流れはこのデモ用に数式で作りました。実在の人物や写真、他の作品のキャラクターは使っていません。

| キー          | 形と流れ                                                   |
| ------------- | ---------------------------------------------------------- |
| `long`        | 顔の脇を短く残し、耳の後ろから背へ長く下ろす               |
| `lob`         | 肩の高さで外へはね、毛先を少しずつ別の向きに逃がす         |
| `low-bun`     | 襟足からすくい、低い結び目に巻き込む                       |
| `pixie`       | 耳を出すショート。片側の眉に細い束を下ろす                 |
| `half-up`     | 耳より上だけを後ろで束ね、下ろした髪の上に小さな尾を重ねる |
| `bob`         | 襟足を短くし、頬の側で内に返す前下がりのボブ               |
| `ponytail`    | 額から耳へ流してひとつに結び、こめかみに後れ毛を残す       |
| `two-block`   | 耳の上を短く刈り、長い前髪と頭頂の束をかぶせる             |
| `comb-over`   | 七三に分け、広い側をいったん立ち上げて横へ払う             |
| `thinning`    | 額の両端とつむじの毛を減らし、地肌の上を細い毛が横切る     |
| `brush-up`    | 額から立ち上げ、上で斜め後ろへ寝かせる                     |
| `salt-pepper` | 生え際が少し後退し、こめかみに白髪が多い短髪               |
| `side-part`   | 本人の左から斜めに分け、前髪の一部を額に下ろす             |
| `center-part` | 中央の分け目から、長さの違う束を両側へ流す                 |
| `base`        | 本人の右から短い前髪を流す。基準体に含まれる               |
| `fade`        | 頭頂から前へ寝かせ、耳の上と襟足を短く刈り上げる           |

## 毛束を作る

[hair.py](../hair.py) の `PassengerHair` が、選んだ顔の頭皮に毛根を置きます。額を 0、本人の左耳を π/2 とする方位と、頭の中心から測った仰角で毛の向きを決めます。太い芯から外へ枝分かれする毛には、芯と同じ曲がり方を渡してから長さと開きをずらします。頬や耳の近くでは、帯の両端も頭の外から地肌へ線を戻して沿わせています。

[hair_texture.py](../hair_texture.py) は根元から先までの色と透明度を 2048 × 1024 px の画像にまとめます。内側の束、表面の束、細い房、浮き毛を左から順に入れ、5 列目は地肌が透ける短い下毛に使います。残り 3 列は白い毛が混ざる表面の束、細い房、浮き毛です。全 16 型で同じ画像を使い、[着せ替え](../../../../src/demos/mitaka-station/people/wardrobe-loader.ts)のときに色と白髪の量を人ごとに決めます。

## 駅で描く

- [髪の材質](../../../../src/demos/mitaka-station/people/crowd-hair.ts)は、毛の接線に対して天井灯と視線の向きが作る角度から、白い反射と暖色の反射を少しずらして返します。[額に落ちる影](../../../../src/demos/mitaka-station/people/face-material.ts)は太い前髪の下端から求めます。
- 書き出し順は下毛、太い芯、表面の束、細い房、浮き毛です。GLB の V は毛根で 0.996、毛先で 0.09 です。下毛は V が 0.98 を超えないようにします。[距離に応じた間引き](../../../../src/demos/mitaka-station/people/detail.ts)では、V が 0.98 を超える段を束の始まりとみなし、同じ束の根元と先端を残します。遠くでは細い毛から減らします。
- 近くでは下毛と太い束を先に描いて奥を隠し、外側の毛だけを服や地肌に重ねます。長い髪は肩に近いところほど首と胸の動きに合わせ、[毛先の揺れ](../../../../src/demos/mitaka-station/people/hair-motion.ts)は歩幅と旋回、加減速に二段階で追従させます。リュックを背負う人には持ち手より下に伸びる髪を割り当てません。実行時に毛と布の衝突を解く処理はありません。

## 作り直す手順

[基準体を書き出す](../../README.md#glb-を作り直す)とき、`portrait.py` の `locks` が `base` の髪を作ります。配布するときは同じ入力で[部品を書き出し](../../README.md#部品を書き出す)、残り 15 型とほかの部品を一緒に[圧縮](../../README.md#配布用の圧縮)します。髪の画像を更新すると、画像を含む共通ファイルの名前が変わります。共通ファイルを読む他の GLB の参照も更新してください。

次の例は外はねとロングを試すための書き出しです。

```sh
blender -b --factory-startup --python-exit-code 1 \
  --python scripts/mitaka-passenger/export-crowd.py -- .work/passenger \
  --out .work/hair-preview --part face/oval --part shape/f-standard \
  --part hair/lob --part hair/long
```

[確認画面](../../README.md#部品の組み合わせを確かめる)を `crowd.html?source=hair-preview` で開き、ブラウザのコンソールで `passengers.pose({hair:"lob"}, "turn", 1.3, 70, "face")` などを実行します。配布用データは `node --test scripts/mitaka-passenger/*.test.mjs` で検査します。

## 素材と許諾

毛根を置く位置は共通の顔の表面から求めます。標準の頭部は MakeHuman Community の [MPFB 2.0.18 のコア素材](https://github.com/makehumancommunity/mpfb2/tree/0bf1118c5918b60c6f86c7ad7f05fa3cf1012613/src/mpfb/data) をもとに形を調整したものです。[コア素材の許諾](https://static.makehumancommunity.org/mpfb/faq/can_i_sell_models.html) は [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) です。髪の部品には頭部のメッシュも肌の画像も含めません。
