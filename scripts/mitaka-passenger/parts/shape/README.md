# 乗客の体型

[shape.py](../shape.py) の `deform(points, key)` は、腕を下ろした基準姿勢の座標を受け取ります。単位は m、上は Y、正面は +Z です。肌・髪・服・持ち物の同じ位置には同じ変位を与えます。入力配列は書き換えません。

| キー         | 体型       | 身長の設定 | 基準体から変えたところ                               |
| ------------ | ---------- | ---------: | ---------------------------------------------------- |
| `standard`   | 男性・標準 |     1.70 m | 白いシャツの乗客のままです。                         |
| `f-petite`   | 女性・小柄 |     1.51 m | 肩と腕を細くし、腰のくびれを深くしました。           |
| `f-standard` | 女性・標準 |     1.60 m | 胸と腰の後ろに厚みを足し、太腿を太くしました。       |
| `m-slim`     | 男性・細身 |     1.75 m | 胸と腹を薄くし、腕と脚を細くしました。               |
| `m-large`    | 男性・大柄 |     1.81 m | 胴と腕を太くし、腹に沿ってベルトの前を下げました。   |
| `f-older`    | 女性・年配 |     1.54 m | 肩と胸の位置を下げ、背中と腹に丸みを付けました。     |
| `m-older`    | 男性・年配 |     1.64 m | 肩先を下げ、背中と腹に厚みを足し、脚を細くしました。 |

身長は架空の乗客ごとに設定しました。`height` は全身の縮尺と歩幅を決めるための値で、`deform` では拡大・縮小しません。骨の位置と長さは共通です。頭と首の付け根、足首から下はそのままにし、手首と袖口に近づくほど腰幅の影響を弱めます。膝と肘の補正用の頂点も、基準姿勢での座標に同じ変形をかけます。

## 体型と服を一緒に作り直す

胸と腹は、それぞれ厚みと最も前に出る高さを決めます。背中は肩甲骨のふくらみと腰の反りを別々に調整し、肩先は上下と前後に動かします。肩幅を決める左右方向の変位とは独立しています。

[基準体の素材を準備](../../README.md#glb-を作り直す)したら、リポジトリのルートで実行します。白シャツとスラックスは基準体に含まれるので、最初に `export.py` で作り直します。次のコマンドは体型と服だけを別の作業用フォルダに出します。

```sh
blender -b --factory-startup --python-exit-code 1 \
  --python scripts/mitaka-passenger/export.py -- .work/passenger
blender -b --factory-startup --python-exit-code 1 \
  --python scripts/mitaka-passenger/export-crowd.py -- .work/passenger \
  --part shape/standard --part shape/f-petite --part shape/f-standard \
  --part shape/m-slim --part shape/m-large --part shape/f-older --part shape/m-older \
  --part top/blouson --part top/cardigan --part top/blouse --part top/tee \
  --part top/suit --part top/knit --part top/coat --part top/blazer \
  --part bottom/denim --part bottom/tapered --out .work/body-parts
```

未圧縮の全身を[確認画面](../../README.md#部品の組み合わせを確かめる)で比べるときは、顔、髪、鞄などもそろえた作業用フォルダに、確認用として `--part top/base --part bottom/base` も書き出します。配布用にはこの 2 点を単独で追加せず、[全体の書き出し手順](../../README.md#部品を書き出す)を使います。

正面と真横は `passengers.lineup` の角度を 0 度と 90 度にして比べます。肘の内側と膝裏のしわは `Elbow_l`、`Elbow_r`、`Knee_l`、`Knee_r` の補正で左右別々に動きます。肩紐と襟の重なりは、たとえば `passengers.pose({shape:"m-older",top:"coat",bottom:"denim",bag:"backpack"},"up",0.69,-60,"strap")` で確認できます。

## 年配の 2 人の立ち姿

`deform` で肩甲骨の高さを中心に背中を丸くします。さらに `VARIANTS` の `posture` に、再生時に各骨のローカル X 軸まわりに加える角度をラジアンで指定しました。背中と首を前に倒し、その合計分だけ頭を起こして進行方向を見せます。バインド姿勢は共通のままです。

- [和歌山での立位の計測（Asai ら、表 2）](https://pmc.ncbi.nlm.nih.gov/articles/PMC5460860/#pone.0178697.t002) では、仙骨に対する第 7 頸椎の前後位置の平均は、70 代が 49 歳以下より男性で 24.9 mm、女性で 43.0 mm 前にあります。この差を目安に、腰を固定したまま首の付け根が前に移る量を `spine_02` と `spine_03` で調整しました。
- [Kuo らの立位の比較（表 1）](https://liberationchiropractic.com/wp-content/uploads/research/2009Kuo.pdf#page=3) では、首の傾きを水平から測った平均が若年群で 47.7°、年配群で 40.7° でした。約 7° の差を目安に、首の後ろと耳を結ぶ線の傾きを横から見て `neck_01` と `head` を調整しました。

このモデルでは骨と体表に置いた目印で測定位置を近似しています。各骨への角度の配分と背中の厚みは、この 2 人のために決めた値です。

## 出所と許諾

変形の式と各体型の係数はこのデモのために作りました。[リポジトリの MIT ライセンス](../../../../LICENSE) が適用されます。体型の部品に外部のメッシュ、画像、モーションは含みません。

寸法の目安には産総研の [AIST/HQL 人体寸法・形状データベース 2003](https://www.airc.aist.go.jp/dhrt/fbodydb/2003_Statistics.pdf) と [AIST 人体寸法データベース 1997–98](https://www.airc.aist.go.jp/dhrt/97-98_Statistics.pdf) の集計値を参照しました。確認に使った基準体は MakeHuman Community の MPFB 2.0.18 のコア素材（CC0 1.0）を加工したものです。基準体と歩行の出典・変更点は[白い長袖シャツの乗客](../../../../src/demos/mitaka-station/people/passenger.md) に記載しています。
