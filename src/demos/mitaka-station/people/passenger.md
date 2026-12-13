# 白い長袖シャツの乗客

[passenger.glb](passenger.glb) は骨と服を一緒に動かす試作です。[passenger.json](passenger.json) には元の区間、水平移動の累積距離（m）、接地の目安、旋回時の上体の角度、何も持たないときの手首の位置を入れました。[入力ファイルと SHA-256](../../../../scripts/mitaka-passenger/SHA256SUMS) は書き出し手順と一緒に管理しています。

## 素材と変更点

- 体と頭は MakeHuman Community の [MPFB 2.0.18 のコア素材](https://github.com/makehumancommunity/mpfb2/tree/0bf1118c5918b60c6f86c7ad7f05fa3cf1012613/src/mpfb/data) を使いました。[コア素材の許諾](https://static.makehumancommunity.org/mpfb/faq/can_i_sell_models.html) は [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) です。ベースメッシュに体型、顎、頭の形のターゲットを重ね、腕と手を下ろしました。肌の変形に game_engine の重みを使い、服で隠れる面を省きました。
- 歩行モーションには [The 100STYLE Dataset](https://www.ianxmason.com/100style/)（Ian Mason、Sebastian Starke、Taku Komura、[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）を使用しました。[Zenodo の配布データ](https://zenodo.org/records/8127870) の 100STYLE.zip から下表の区間を切り出し、骨格に合わせて回転を調整しました。水平移動と向きは駅側で決め、上下動と関節の回転を glTF のクリップにしました。接地点は再生後に足を動かして合わせます。モーションや加工したデータを再配布するときは出典、作者、ライセンス、変更点を引き継いでください。
- 目、眉、まぶたの縁、肌の色と質感、短髪、衣服、ベルト、靴はこの試作用に作りました。人物の写真やゲームのモデルは使っていません。制作には Blender 5.2.2 LTS を使いました。
- 表示には three.js 0.187.0 と同梱の GLTFLoader、SkeletonUtils を使いました。以下に [MIT ライセンス](https://github.com/mrdoob/three.js/blob/r187/LICENSE) を掲載します。

| 入力（60 fps、先頭を 0 とし両端を含む） | 出力                                                                             |
| --------------------------------------- | -------------------------------------------------------------------------------- |
| Neutral_FW.bvh の 571〜650              | FW。左足から始まる 1 周期。元の水平移動は JSON の distance に保存                |
| Neutral_ID.bvh の 640〜820              | ID。静止中の姿勢の揺れ。片脚に重心を寄せるように調整                             |
| Neutral_TR1.bvh の 456〜516             | JSON の turn。胸と首の相対角の平均から、曲がる向きに合わせて上体を回す量を決める |

## three.js

```text
The MIT License

Copyright © 2010-2026 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

```
