# 主人公の肌の画像を作る手順

`src/demos/mitaka-station/next/skin/` の `color.webp`（肌の反射率）と `normal.webp`（法線）を作る手順です。素材を選んだ理由、許諾、比較の結果は [docs/mitaka-skin.md](../../../../docs/mitaka-skin.md) にあります。

## 用意するもの

### 頭部のスキャン

[McGuire Computer Graphics Archive](https://casual-effects.com/data/) の「LPS Head」（[zip、約 44 MB](https://casual-effects.com/g3d/data10/research/model/lpshead/lpshead.zip)）を、git の管理外のフォルダに展開します。使うのは次の 3 つです。リポジトリには入れません。

| ファイル         | 中身                                 | SHA-256                                                            |
| ---------------- | ------------------------------------ | ------------------------------------------------------------------ |
| `head.OBJ`       | 頭の形。位置を合わせる計算にだけ使う | `762544f36d38048ac1ea6ff3f2438171d516d32c44d126756664d0fccbbe1553` |
| `lambertian.jpg` | 肌の色。4096 px                      | `4fc7297835e2081cb914d1a8507fc837687102eed7bd3c6bed25b72960a09e08` |
| `bump.png`       | 凹凸。6000 px、16 bit                | `18a3eeff4c3c704e3134282ac3c868ce50cadb6c8f3e27af0e05314b752e2e4b` |

### 主人公の今の画像と形

今の主人公の形と画像を、git の管理外のフォルダに取り出します。KTX2 の画像は PPM に直します。

```bash
node scripts/mitaka-passenger/hero/wardrobe/unpack.mjs src/demos/mitaka-station/people/hero.glb <主人公のフォルダ>
node scripts/mitaka-passenger/hero/skin/ktx.mjs <主人公のフォルダ>/Complexion.ktx2 <主人公のフォルダ>/FlameNormal.ktx2
```

## 実行

```bash
uv run scripts/mitaka-passenger/hero/skin/bake.py <主人公のフォルダ> <スキャンのフォルダ> <出力先>
```

20 秒ほどで終わります（ほかの計算と重なると 1 分を超えます）。出力先の `color.webp` と `normal.webp` を `next/skin/` に写します。最後に、保存した画像を読み直して、頬、額、鼻、顎、首の反射率を表示します。

## 計算の内容

1. `align.py` で 2 つの頭を重ねる。正面の 19 点と、横の 6 点（左右で 12 点）を目印に、滑らかに変形する。目や口の奥の面は除く
2. 主人公の UV の各点について、いちばん近いスキャンの点を探す。18 mm より遠い所と、スキャンの UV が途切れる所では、スキャンの細部を使わない。耳の前がこれに当たるので、まわりの濃淡を広げ、細かい粒と凹凸は同じ側の頬から借りる
3. `bake.py` で色を、広い濃淡（9 mm より大きい）、中くらいの色むら（1.6〜9 mm）、細かい粒に分ける。広い濃淡は、日本人男性の測定値を中心にして、スキャンした人の偏りを弱めて足す。ひげ、眉、ほくろ、首の濃淡、鼻筋の両脇に残った撮影の陰は弱める。目尻と眉間にはしわが出る。目尻は耳の前と同じように埋め、眉間は細かい粒と凹凸を 2 割に弱める
4. 唇、まぶた、鼻の穴は元の画像を残し、まわりの肌に合わせて色をずらす。耳、手、髪の下は、明るさだけをそろえる
5. 凹凸は 1.4 mm より細かい起伏だけを法線にし、元の法線の広い起伏と合わせる。頭の形にある、小鼻の横から口角の外への溝は、逆向きの傾きを足して浅く見せる
