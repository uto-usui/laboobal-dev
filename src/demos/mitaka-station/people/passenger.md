# 主人公と白い長袖シャツの基準体

[主人公 11](hero.glb)、[青いシャツの乗客 18](sheet18.glb)、[ワンピースの乗客 33](sheet33.glb)、[白いニットの乗客 35](sheet35.glb) は、作者が用意した架空の成人の設定画をもとに作りました。それぞれの高解像度版から正面・斜め・横の顔を直接切り出し、目や眉の重複を避けて頭部に投影しました。髪、目、角膜、眉、衣服は立体で作りました。下記の MPFB コアと 100STYLE の同じ区間を使い、骨と歩行・走行の記録は共通です。[生成手順](../../../../scripts/mitaka-passenger/README.md#設定画-11-の主人公)に加工方法を記載しています。主人公の上着、パンツ、T シャツ、髪は、その後 MPFB の基準体（CC0）と計算で作った画像だけで[作り直しました](../../../../scripts/mitaka-passenger/hero/wardrobe/README.md)。元の設定画は配布しません。

11、18、33、35 は、正面・斜め・横で共有する FLAME の中立形状に MPFB の頭を沿わせました。肌の色は 3 方向の投影から、法線は中立形状と手続き的な毛穴から作りました。髪は Blender のヘアカーブを毛束ごとに板に焼き、11 は額を出して前髪を立ち上げ、18 は眉の近くまで下ろし、33 は斜めの前髪と背中までのストレート、35 は中央で分けた髪を肩の下まで伸ばしました。[頭部の加工と書き出し](../../../../scripts/mitaka-passenger/study/README.md)に手順を記載しています。元の中立形状と表情付きの形状は配布しません。

[passenger.glb](passenger.glb) は白い長袖シャツを着た乗客の基準体です。[passenger.json](passenger.json) には元の区間、水平移動の累積距離（m）、接地の目安、旋回時の上体の角度、何も持たないときの手首の位置を入れました。[入力ファイルと SHA-256](../../../../scripts/mitaka-passenger/SHA256SUMS) は書き出し手順と一緒に管理しています。

駅の乗客は白いシャツの人物と同じ骨格とモーションを使います。[部品一覧](../assets/passengers/index.json)には、基準体に加えて使う顔 9 種類と髪型 15 種類を収めました。基準体の顔と短髪は `passenger.glb` に含まれます。各部品の素材と加工については、[顔と手](../../../../scripts/mitaka-passenger/parts/face/README.md)、[髪](../../../../scripts/mitaka-passenger/parts/hair/README.md)、[体型](../../../../scripts/mitaka-passenger/parts/shape/README.md)、[上着](../../../../scripts/mitaka-passenger/parts/top/README.md)、[下半身と靴](../../../../scripts/mitaka-passenger/parts/lower/README.md)、[鞄](../../../../scripts/mitaka-passenger/parts/bag/README.md)にまとめています。

基準体と顔の部品では、[架空の成人 10 人の寸法と肌色](../../../../scripts/mitaka-passenger/parts/face/marks.json)をもとに、共通の頭の頬骨、顎、鼻筋、目の開き、首の太さを変えています。肌の色、毛穴、しわや眉の毛流れは数式で描きます。目、眉、髪は立体で重ね、駅では視線と瞬きに合わせてまぶたや涙の膜を動かします。[顔の作り方](../../../../scripts/mitaka-passenger/parts/face/README.md)と[駅での比較](../progress/r47-faces/README.md)を記録しています。[髪型の一覧と歩行中の比較](../progress/r48-hair/README.md)では、分け目や毛先、照明の反射を見比べられます。

## 素材と変更点

- 体と頭は MakeHuman Community の [MPFB 2.0.18 のコア素材](https://github.com/makehumancommunity/mpfb2/tree/0bf1118c5918b60c6f86c7ad7f05fa3cf1012613/src/mpfb/data) を使いました。[コア素材の許諾](https://static.makehumancommunity.org/mpfb/faq/can_i_sell_models.html) は [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) です。ベースメッシュに体型、顎、頭の形のターゲットを重ね、腕と手を下ろしました。肌の変形に game_engine の重みを使い、服で隠れる面を省きました。
- 歩行と走行のモーションには [The 100STYLE Dataset](https://www.ianxmason.com/100style/)（Ian Mason、Sebastian Starke、Taku Komura、[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）を使用しました。[Zenodo の配布データ](https://zenodo.org/records/8127870) の 100STYLE.zip から下表の区間を切り出し、骨格に合わせて回転を調整しました。水平移動と向きは駅側で決め、歩行と静止は glTF、走行は JSON に上下動と関節の回転を保存しました。接地点は再生後に足を動かして合わせます。モーションや加工したデータを再配布するときは出典、作者、ライセンス、変更点を引き継いでください。
- 旧版の試作では Codex の画像生成で作った[架空の成人の顔](../../../../scripts/mitaka-passenger/complexion-source.png)を肌の下地に使いました。生成画像の SHA-256 は `1351faead5e61c7c7e5d5e8d3d723502bdff68cff80bf3ebb4c04faf45907262` です。画像の扱いは [OpenAI の利用規約](https://openai.com/policies/terms-of-use/)の出力に関する条項を参照してください。現在の基準体と顔の部品はこの画像を読みません。
- 目、眉、まぶたの縁、短髪、衣服、ベルト、靴はこの試作用に作りました。制作には Blender 5.2.2 LTS を使いました。
- [配布用の圧縮](../../../../scripts/mitaka-passenger/README.md#配布用の圧縮)には [meshoptimizer](https://github.com/zeux/meshoptimizer)（MIT）と [Basis Universal](https://github.com/BinomialLLC/basis_universal)（Apache 2.0）を使いました。three.js 同梱の MeshoptDecoder、KTX2Loader と Basis の変換プログラムを使って表示します。[ライセンスと著作権表示](../../../../public/mitaka-station/passengers/LICENSES.txt)を同梱しています。
- 表示には three.js 0.187.0 と同梱の GLTFLoader、SkeletonUtils を使いました。以下に [MIT ライセンス](https://github.com/mrdoob/three.js/blob/r187/LICENSE) を掲載します。

| 入力（60 fps、先頭を 0 とし両端を含む） | 出力                                                                                                |
| --------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Neutral_FW.bvh の 571〜650              | FW。左足から始まる 1 周期。元の水平移動は JSON の distance に保存                                   |
| Neutral_FR.bvh の 496〜544              | FR。[run.json](run.json) に走行時の水平距離、腰の上下、全身の回転を取り出し、前傾と関節の曲げを調整 |
| Neutral_ID.bvh の 640〜820              | ID。静止中の姿勢の揺れ。片脚に重心を寄せるように調整                                                |
| Neutral_TR1.bvh の 456〜516             | JSON の turn。胸と首の相対角の平均から、曲がる向きに合わせて上体を回す量を決める                    |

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
