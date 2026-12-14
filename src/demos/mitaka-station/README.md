# 三鷹駅を歩く

## 何をしているか

夕方の三鷹駅で、改札を背に出発する。頭上の案内をたどって三つのホームのどれかに下り、電車を見送ったら、反対側の階段や上りエスカレーターでコンコースに戻れる。歩けるのは改札の内側まで。

WASD か矢印キーで歩き、Shift を押しながら走る。ドラッグで見回す。左下の地図は上が北で、三角の先がカメラの向きを指す。「環境音」を押すと、走行音や人のざわめき、放送前のチャイムが聞こえる。タッチ画面でも視点を動かせる。移動にはキーボードを使う。

## 大事なところ

開けた階段の上では、手すりの先に電車の屋根が見える。下りるにつれて窓が目の高さに来て、最後にホームの端まで見通せる。この間、靴は一段ずつ着地し、視点は坂を滑るように下がる。足と一緒に画面まで上下すると、奥の景色を目で追いにくくなる。

主人公を少し左に寄せ、右肩の先に次の行き先が見えるようにした。柱に背を向けると視点が肩に近づき、柱を過ぎるとゆっくり離れる。人が目の前を横切るときは、主人公を隠す度合いに合わせて、その人の頭から足元まで一緒に薄くする。立ち止まっていても、誰がどちらへ歩いていったかを追えるようにした。

橋の下から西へ歩くと、屋根の切れ目から低い日が差す。足元の石が明るくなるのと一緒に、シャツの袖やズボンにも床からの光が返る。振り向くと、暗い橋の下に発車標と広告の明かりが残る。

## 作り方

### 上下の階を歩き分ける

ホームと改札階を結ぶ[エスカレーター](belt.ts)は階段と別に計算する。[三菱電機の仕様例](https://us.mitsubishielectric.com/sites/us_ssl/en/building-solutions/escalators/brochures/Escalators_for_USA.pdf#page=7)と[KONE の設計図](https://www.kone.co.th/en/Images/planning-guide-kone-transitmaster-140_tcm147-19064.pdf#page=2)を手掛かりに、傾斜 30 度、線速 0.5 m/s、踏段幅 1 m、手すりの中心間隔 1.44 m、外装幅 1.70 m と仮定した。実機の型番や寸法は未確認。手すりの間隔はカタログの外幅を配置の目安にした。

階高 6 m、踏段のピッチ 40 cm、上下端の水平部分各 1 m（2.5 段）、移行部の半径 1.25 m、水平距離は約 13.06 m。裏側の折り返し半径は 34.5 cm。東の1・2番線の自販機脇の柱は下端から 2.1 m 離した。4階行きは高低差 4.67 m、両端の水平部分を各 82 cm と見積もり、北側が上り、南側が下りとした。4階は見える部分だけを描く。

ホームの東に各 1 基、1・2番線の西に 1 基の上りという配置は暫定。下端に入ると乗る段を決め、主人公と乗客を同じ時計で運び、上端では約 60 cm 歩いて降りる。ベルトと手すりは同じ線速で動く。動きを減らす設定では自動運転を止め、キーで上れる。

1・2番線の西階段は、写真に見える両側の明るい壁、下段の梁、額と手すりをもとに囲った。階高 6 m、水平距離 12 m の階段に対し、壁は上端から 11 m、厚さ 10 cm、梁は上端から 8.66 m、下端はホームから 4.63 m と仮定した。額の位置や枚数も推定で、踊り場はまだ省略している。

[駅の部材の仕上げ](finishes.ts)は塗装を基本に、同じ灰色でも床は石、階段の囲いは化粧板、笠木と手すりは金属として光を返す。東通路のエレベーターの側面は乳白ガラス、北通路の売場の背面は木目の板と仮定した。

線路向かいの壁と柱は型枠跡の残るコンクリート、配管は亜鉛めっき、ケーブルはゴム被覆、支持金物と階段脇の点検扉は塗装面と推定した。壁の縦目地は約 1.23 m、横目地は約 87 cm、柱は約 4.9 m 間隔と仮定している。

駅舎、歩ける範囲、地図は [layout.ts](layout.ts) の座標を共有する。同じ平面上の位置にコンコースとホームが重なるので、[movement.ts](movement.ts) では今いる階と、どの階段に入ったかを覚えておく。階段やエスカレーターの両端でだけ床を切り替える。柱や改札に斜めに当たったら、壁に沿う分だけ進む。

[カメラ](camera.ts) はふだん約 3 m 後ろから主人公を追う。肩からカメラまでの間に障害物がないか調べ、階段では下りる先を見渡せるようにカメラを傾ける。動きを減らす設定では視点の追従の遅れと自動の傾きをなくす。電車、乗客、エスカレーターも止まり、キーやドラッグで動かしたときに描き直す。

### 足を置く、乗客とすれ違う

主人公と乗客は[同じ手順で脚を動かす](gait.ts)。靴が着いた場所を駅の座標で覚えておき、そこから股関節までの距離と脚の長さを使って膝の曲がり具合を決める。腰が左右に移っても、靴底は床の同じ場所に残る。踵から着き、つま先を残して蹴り出す。階段では足裏の中央を段の中央に合わせ、低い段にも足が届くように腰を下げる。

日本の成人の日常歩行の計測を参考に、毎秒 1.3 m で進む人の一歩を約 66 cm とした。歩くときは片足の一周期の約 6 割を接地に使う。走るときは約 3 割に短くし、両足が浮く時間を作った。速い足取りほど、踏み出した脚と同じ側の腰を前へ、肩を後ろへ大きく回す。

[移動](control.ts)では、入力から求めた速度と、実際に進んだ向きに別々のバネで追従する。加速で胸を前へ、減速で少し後ろへ傾け、曲がるときは内側に重心を移す。首の回転で視線の揺れを小さくする。

[全身の動き](people/cycle.ts)を収録時の移動距離でそろえ、上体はループの境をまたいで回転をならす。歩くときは踵が着く前から腰を下げ、浮いている脚が伸び切っても腰を引き下げない。減速しても、いったん離した足を次の着地より前に床に固定し直さない。

主人公と[乗客](crowd.ts)は[同じ骨格](people/passenger.ts)を使い、移動距離に合わせて歩行の記録を再生する。主人公には白いシャツの基準体を使う。乗客は[体格、顔、髪、服、靴、鞄の組み合わせ](people/outfit.ts)を一人ずつ決め、同じ部品の形と画像を共有する。遠くから見るときは、骨の動きは残したまま[近くの頂点をまとめる](people/detail.ts)。降りた人は階段に向かい、主人公のそばで少し横によける。曲がり角でもよけた分まで体と一緒に回らないよう、ずらした距離は東西と南北に分けて持つ。

[立ち止まり方と視線](people/commute.ts)は場所で変わる。改札の手前で読み取り面に右手を出し、階段では足元を見る。スマートフォンを手にした人が時々顔を上げ、店先の二人は交互に身振りで応じる。鞄を持つ腕と空いた腕では振り幅が違う。一人ずつ歩幅の平均と変動の幅、周期、腕が返る時期を変える。駅の経路と乗車時刻は保った。

### 床に映る灯りと西日

[駅舎を組み立てたとき](irradiance.ts) に、照明の位置と周りの物の色を 1 m 間隔で記録し、隣の区画に光が伝わる計算を 4 回繰り返す。歩いている間は、保存した明るさと色をその場所で読み出す。

コンコースの床に映る人と看板は、[床の下から上下を反転したカメラ](reflection.ts) でもう一度描く。天井灯の映り込みには、床で反射した視線が天井と交わる位置を使う。改札機の間や階段の上り口は、靴底に磨かれた筋に沿って石のつやを変えた。ソフトウェア描画では負荷の大きい反射用の描画を省く。

ホームでは西日が差す方向から駅を描き、最初に光を遮る面までの距離を記録する。[駅舎](render.ts) と[乗客](people/light.ts)は同じ影を使う。首や襟には駅全体の影だと粗いので、主人公の周囲だけ細かく描き、遠ざかるほど全体の影に戻す。

### 広場から店先へ

南通路の米八と鶏三和は、売場の境を高さ 1 m の木の腰壁と透明板（上端約 1.72 m）にした。奥行き約 3 m の位置に作業台が見える。せいろ、焼き台、丸鉢、折箱の種類、個数、配置と季節札は仮定。値札の品名と金額は陳列のための架空の例で、店の現在の販売情報ではない。

改札から東を見ると、パンの売り場と惣菜のショーケースが階段を挟んで並ぶ。奥へ入ると別の店の正面が見えるように、[店先](interiors.ts) ごとに間口の中心と向きを決め、そこを基準に棚、値札、トレー、照明を置いた。店に沿って進むときは、同じ[区画の寸法](store-layout.ts)でカウンターの手前に止まる。

広場の灰色の床は誘導ブロックを越えた先まで続く。北の通路では黄色い線をたどると東の横通路に出る。南の通路からは、3・4 番線の階段の先に回り込んだ店の正面が見える。店先の柱から奥だけ、茶色い石を半枚ずつずらして敷いた。階段の入口は、東へ下りるときと西へ下りるときで番線の左右が反対になる。写真を見た向きに合わせて、[矢印や数字](wayfinding.ts)を板の面ごとに描き分けた。

### 電車と発車案内を合わせる

[駅の時計](traffic.ts) は 17 時 10 分から始まる。架空のダイヤを使い、各駅停車は三鷹で折り返す。列車の位置、扉の開閉、[乗り降り](exchange.ts)、発車標を同じ時刻から求める。描画に時間がかかっても、扉が開く時刻と人が降り始める時刻がずれにくい。

東の横通路からは、エレベーターの側面に[小さな発車標](lift-displays.ts)が見える。主改札前と同じ運行データから次に発車する 1 本を選び、行き先と時刻の下に途中の停車駅を並べた。隣の丸時計は地図の時刻に合わせて進む。

[環境音](sound.ts) は Web Audio API で合成する。列車の距離と速さに応じて走行音を変え、母音に似た短い響きを重ねて、遠くで話す声を作った。

[構内の配置と寸法の根拠](PLAN.md) と [制作途中の画面](progress/README.md) も残している。

## 参考

- 三鷹駅構内図: https://www.jreast.co.jp/estation/stations/1463.html
- 三鷹駅のホーム別の乗車位置案内: https://wadattsu261.com/content/mitaka-chuorapid-chuoslowhome-info/
- 主改札の写真: https://commons.wikimedia.org/wiki/File:JR_East_Mitaka_Station_Gate%2C_Mitaka_City_20240128.jpg
- コンコースと吹き抜けの写真: https://commons.wikimedia.org/wiki/File:Mitaka_Station_Concourse_2024.JPG
- 1・2番線の写真: https://commons.wikimedia.org/wiki/File:JR_East_Mitaka_Station_Platform_1・2%2C_Mitaka_City_20240127.jpg
- 3・4番線の写真: https://commons.wikimedia.org/wiki/File:JR_East_Mitaka_Station_Platform_3・4%2C_Mitaka_City_20240127.jpg
- 5・6番線の写真: https://commons.wikimedia.org/wiki/File:JR_East_Mitaka_Station_Platform_5・6%2C_Mitaka_City_20240127.jpg
- 日本の成人の日常歩行の計測値: https://pmc.ncbi.nlm.nih.gov/articles/PMC7496516/
- 歩行の接地期と遊脚期: https://pmc.ncbi.nlm.nih.gov/articles/PMC10113840/
- 歩行速度と骨盤・胸郭の回転: https://pubmed.ncbi.nlm.nih.gov/17669652/
- 走行速度と接地時間: https://pmc.ncbi.nlm.nih.gov/articles/PMC3761913/
- 改札から吹き抜けの案内板を見る場面: https://www.youtube.com/watch?v=J3cT56uzwEw&t=37s
- 東西の階段の番線表示と4階の入口: https://www.youtube.com/watch?v=J3cT56uzwEw&t=1171s
- 北側の通路にある出口と化粧室の案内: https://www.youtube.com/watch?v=J3cT56uzwEw&t=1391s
- 精算機からそば店、化粧室、主改札への見通し: https://www.youtube.com/watch?v=pRcjWGZAD_8&t=1246s
- 化粧室とそば店の入口: https://ekimen.seesaa.net/article/464027906.html
- 体格の基準に使った産総研の人体寸法データベース（1997–98年）: https://www.airc.aist.go.jp/dhrt/97-98_Statistics.pdf
- 化粧室の手前にある自販機: https://www.youtube.com/watch?v=pRcjWGZAD_8&t=1247s
- 主改札の南側にある自販機と回収箱: https://www.youtube.com/watch?v=J3cT56uzwEw&t=1475s
- 1・2番線の自販機の正面: https://www.youtube.com/watch?v=pRcjWGZAD_8&t=983s
- アトレヴィ三鷹の改札内3階のフロアガイド: https://www.atre.co.jp/mitaka/floorguide/21/92/
- 改札と店の位置が分かる館内図: https://musashino.goguynet.jp/2025/10/22/beardpapa_mitaka/
- 北側の売り場と通路: https://www.youtube.com/watch?v=pRcjWGZAD_8&t=387s
- 南側の惣菜の売り場と通路: https://www.youtube.com/watch?v=pRcjWGZAD_8&t=770s
- 東の横通路と階段の上の案内: https://www.youtube.com/watch?v=J3cT56uzwEw&t=1350s
- 5・6番線へ下りるエレベーター脇の発車標: https://www.youtube.com/watch?v=J3cT56uzwEw&t=887s
- 中央特快の停車駅: https://timetables.jreast.co.jp/en/2612/train/155/155901.html
- 平日の快速の停車駅: https://timetables.jreast.co.jp/en/2612/train/155/157631.html
- 南の通路の両側の売り場: https://www.youtube.com/watch?v=pRcjWGZAD_8&t=774s
- 東の横通路に出るところの誘導線: https://www.youtube.com/watch?v=pRcjWGZAD_8&t=782s
- 上階行きのエスカレーターを見上げたところ: https://www.youtube.com/watch?v=AevVdDC8bzI&t=1236s
- アトレ口のガラス越しに見える客席: https://www.youtube.com/watch?v=J3cT56uzwEw&t=1426s
- 自販機の横のラックと回収箱: https://www.youtube.com/watch?v=AevVdDC8bzI&t=1169s
- 伊勢丹の島棚と通路から見える陳列: https://www.youtube.com/watch?v=J3cT56uzwEw&t=1375s
- 線路の上の梁と配線棚: https://www.youtube.com/watch?v=pRcjWGZAD_8&t=213s
- 階段の手すりと取付金具: https://www.youtube.com/watch?v=AevVdDC8bzI&t=1188s

### 骨付きの乗客

[人物データの圧縮と再出力](../../../scripts/mitaka-passenger/README.md#配布用の圧縮)には meshoptimizer と Basis Universal を使っています。[デコーダーの許諾と著作権表示](../../../public/mitaka-station/passengers/LICENSES.txt)を同梱しています。

白い長袖シャツの乗客を[単体で確認できます](../../../scripts/mitaka-passenger/README.md)。体と顔には [MPFB のコア素材](https://static.makehumancommunity.org/mpfb/faq/can_i_sell_models.html)（CC0）を使いました。

歩行モーションには [The 100STYLE Dataset](https://www.ianxmason.com/100style/)（Ian Mason、Sebastian Starke、Taku Komura、[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）を使用しました。[配布元](https://zenodo.org/records/8127870) の BVH から歩行、走行、静止、旋回の区間を切り出し、人物の骨格に合わせました。走行は直進する一周期の骨盤の上下と全身の回転を取り出し、速さに応じて前傾と腕の振りを調整しました。歩行と静止は移動を取り除いて glTF に変換し、旋回は胸と首の角度を取り出しました。移動距離と足の接地は駅側で調整します。[素材の出所と変更点](people/passenger.md) に使用区間と許諾を載せています。
