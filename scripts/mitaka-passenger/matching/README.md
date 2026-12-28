# 歩きのつなぎに使う収録を書き出す

主人公の動きを、操作に合う収録を探してつなぐ方法（motion matching）に置き換えるための試しです。まだデモには組み込んでいません。

- [retarget.py](retarget.py): BVH の収録を主人公の 24 本の骨に移し、進んだ道のり、向き、足の接地を付ける
- [export.py](export.py): [clips.json](clips.json) の区間を 30 コマ/秒の表にして、`src/demos/mitaka-station/next/motion/` の `matching.bin` と `matching.json` に書き出す

書き出した表は 61 区間、315 秒、1.49 MB です。読み込んだときに左右を反転したものも作るので、実際に探す長さは倍になります。

`clips.json` の `clip` は収録の名前で、`Neutral_` で始まるものが 100STYLE、ほかは CMU です。`from` と `to` は秒で、`to` のコマは含みません。CMU の時刻は、先頭の T ポーズの 1 コマを除いて数えます。

## 入力と許諾

| 収録                                                                                   | 使い道                         | 秒数 |
| -------------------------------------------------------------------------------------- | ------------------------------ | ---- |
| CMU 07_01、08_01、16_24、16_25、16_26                                                  | 速めの直進                     | 10   |
| CMU 15_03、15_09、15_14、40_02、82_10、82_12、82_13、82_14、82_15、83_37、83_38、83_39 | 歩き、歩き出し、停止           | 101  |
| CMU 16_29、16_33、104_27                                                               | 直角の旋回、停止               | 12   |
| CMU 36_03、38_04、39_11、69_06、69_10、69_11、69_12、69_16、69_23                      | 折り返しと旋回                 | 107  |
| CMU 40_10、40_11                                                                       | 立って待つ姿                   | 30   |
| 100STYLE Neutral_FW、Neutral_ID、Neutral_TR1                                           | 歩き、立ち姿、歩きながらの旋回 | 55   |

**CMU Graphics Lab Motion Capture Database**: 複製、改変、再配布が自由で、製品に含めることもできます。変換したものも含めて、データそのものを売ることはできません。Bruce Hahne が BVH に変換したものを、[GitHub の配布](https://github.com/una-dinosauria/cmu-mocap)から取得しました。変換による追加の制限はありません（[変換データの説明](https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/master/READMEFIRST.txt)）。

> The data used in this project was obtained from [mocap.cs.cmu.edu](http://mocap.cs.cmu.edu/). The database was created with funding from NSF EIA-0196217.

**100STYLE**: Ian Mason、Sebastian Starke、Taku Komura、[100STYLE Dataset](https://zenodo.org/records/8127870)、[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。使う区間を切り出し、主人公の骨に移して、次の節のとおりに変えました。

## 元の収録から変えたところ

- 主人公の脚の長さに合わせて大きさを変え、60 コマ/秒にそろえてから 30 コマ/秒で書き出す
- 被写体ごとの体幹と靴の傾きの癖を引く。靴の左右の傾き、手首、肩の動きは小さくする
- 進む道のりと向きをならし、その分のずれは骨盤に戻す
- 歩く速さで両足とも離れたと判定した間は、遅いほうの足を着いているとみなす
- 読み込むときに、左右を反転したものを加える
- 回転と位置を 16 ビットの整数に丸める
- 手を高く上げる、しゃがむ、体を大きく傾けるなど、駅の歩きに合わない区間を外す

## 手順

Python 3 と NumPy を使います。Blender に付いている Python でも動きます。

```sh
input=.work/input
mkdir -p "$input/cmu" "$input/100style"
awk '{print $2}' scripts/mitaka-passenger/matching/SHA256SUMS | grep ^cmu/ | xargs -n 1 basename -s .bvh | while read -r n; do
  curl -fL "https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/master/data/$(printf %03d "$((10#${n%_*}))")/$n.bvh" -o "$input/cmu/$n.bvh"
done
curl -fL https://zenodo.org/api/records/8127870/files/100STYLE.zip/content -o "$input/100STYLE.zip"
for s in FW ID TR1; do
  unzip -j "$input/100STYLE.zip" "100STYLE/Neutral/Neutral_$s.bvh" -d "$input/100style"
done
(cd "$input" && shasum -a 256 -c ../../scripts/mitaka-passenger/matching/SHA256SUMS)
python scripts/mitaka-passenger/matching/export.py "$input" scripts/mitaka-passenger/matching/clips.json src/demos/mitaka-station/next/motion
pnpm exec biome format --write scripts/mitaka-passenger/matching src/demos/mitaka-station/next/motion
```
