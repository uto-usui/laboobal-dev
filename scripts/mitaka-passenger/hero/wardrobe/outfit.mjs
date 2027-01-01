// 差し替える部品と材質の一覧。材質は部品の JSON の material から名前で引く。
export const drop = [
  'Outer',
  'Bindings',
  'Fasteners',
  'Jeans',
  'PocketSeams',
  'Waistband',
  'WaistButton',
]

// 作者が決める値。asset.extras に足し、実行時に手の姿勢が読む。
export const extras = { hands: { turn: 0.5, curl: 1.2 } }
export const portrait = {
  trim: [0.62, 0.8],
  sheen: [0.6, 0.95],
  complexion: { body: [1.1, 1.24, 1.52], flush: [0.45, 0.9] },
}

const cloth =
  (name) =>
  ({ texture }) => ({
    doubleSided: true,
    normalTexture: { index: texture(`${name}Normal`, { fine: true }) },
    occlusionTexture: { index: texture(`${name}Surface`, {}) },
    pbrMetallicRoughness: {
      // 軽い圧縮では 4 画素ごとに色相がずれ、暗い布に茶と青のむらが出る
      baseColorTexture: {
        index: texture(`${name}Color`, { srgb: true, fine: true }),
      },
      metallicRoughnessTexture: { index: texture(`${name}Surface`, {}) },
    },
  })

export const materials = {
  HeroShell: cloth('HeroShell'),
  HeroTrouser: cloth('HeroTrouser'),
  HeroTee: cloth('HeroTee'),
  HairCards: ({ texture, image, old }) => ({
    ...old,
    pbrMetallicRoughness: {
      ...old.pbrMetallicRoughness,
      baseColorTexture: {
        index: texture('Strands-Cards', { srgb: true, fine: true }),
      },
    },
    extras: { ...old.extras, bundleFlow: image('BundleFlow', { fine: true }) },
  }),
}
