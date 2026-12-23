# 歩行・走行・静止の収録を書き出す

[locomotion.py](locomotion.py) は BVH の収録を基準体の骨に移し、駅のデモが読む 3 つのファイルを作ります。

- `motion.bin` と `motion.json`: 1 周期の関節の回転と腰の位置。左足の着地を 0、右足の着地を 0.5 にそろえています
- `footwork.json`: 靴の角度、足首の高さ、振り出しの進み方、接地の割合

## 入力

| 収録                                                                                 | 使い道                                     |
| ------------------------------------------------------------------------------------ | ------------------------------------------ |
| CMU 104_19                                                                           | ゆっくりした歩き                           |
| CMU 07_01                                                                            | 普通の歩き                                 |
| CMU 07_12、08_01                                                                     | 速い歩き                                   |
| CMU 35_20、35_21                                                                     | 小走り                                     |
| CMU 09_07、09_09、09_11、127_06                                                      | 走り                                       |
| 100STYLE Neutral_ID                                                                  | 静止                                       |
| 100STYLE Old、Heavyset、Rushed、SwingShoulders、Proud、Depressed、WiggleHips の各 FW | 乗客の歩き方の癖。普通の歩きに一部を混ぜる |

CMU の収録は [CMU Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu/) のもので、BVH に変換した[配布](https://github.com/una-dinosauria/cmu-mocap)を使いました。100STYLE は CC BY 4.0 です。許諾と謝辞は[素材と変更点](../../../src/demos/mitaka-station/people/passenger.md#素材と変更点)に書いています。

100STYLE の歩きは収録時の速さが遅く、腕の振りも小さいため、普通の歩きと走りには CMU を選びました。走りは、腰を高く保って弾む 09 の 3 本を中心にしています。127_08 は腰が低く、後ろから見ると沈んで見えたため外しました。

## 手順

Python 3、NumPy、SciPy を使います。

```sh
input=.work/input
mkdir -p "$input/cmu" "$input/100style"
for n in 07_01 07_12 08_01 09_07 09_09 09_11 35_20 35_21 104_19 127_06; do
  curl -fL "https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/master/data/$(printf %03d "$((10#${n%_*}))")/$n.bvh" -o "$input/cmu/$n.bvh"
done
curl -fL https://zenodo.org/api/records/8127870/files/100STYLE.zip/content -o "$input/100STYLE.zip"
for s in Old Heavyset Rushed SwingShoulders Proud Depressed WiggleHips; do
  unzip -j "$input/100STYLE.zip" "100STYLE/$s/${s}_FW.bvh" -d "$input/100style"
done
unzip -j "$input/100STYLE.zip" 100STYLE/Neutral/Neutral_ID.bvh -d "$input/100style"
(cd "$input" && shasum -a 256 -c ../../scripts/mitaka-passenger/locomotion/SHA256SUMS)
python scripts/mitaka-passenger/locomotion/locomotion.py "$input"
pnpm exec biome format --write src/demos/mitaka-station/people/motion.json src/demos/mitaka-station/people/footwork.json
```
