import { deferSkin } from './skin-detail'
import { FileLoader, LoadingManager, type Texture, WebGLRenderer } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import script from 'three/addons/libs/basis/basis_transcoder.js?url'
import wasm from 'three/addons/libs/basis/basis_transcoder.wasm?url'

let renderer: WebGLRenderer | undefined
let invalidate = () => {}
let receive: ((bytes: number) => void) | undefined
export function configurePassengerTextures(
  gl: WebGLRenderer,
  redraw = () => {},
  onBytes?: (bytes: number) => void,
) {
  receive = onBytes
  invalidate = redraw
  renderer = gl
}

// three の FileLoader は fetch のストリームを読むたびに、そのファイルで
// 受け取った累計を返す。圧縮で変わる total は使わず、増えた分だけを足す。
function progress() {
  let previous = 0
  return ({ loaded }: ProgressEvent) => {
    receive?.(loaded - previous)
    previous = loaded
  }
}

export function loadBuffer(url: string) {
  return new FileLoader<ArrayBuffer>()
    .setResponseType('arraybuffer')
    .loadAsync(url, progress())
}

function createTextures() {
  // Vite が変換したファイル名で、three と同じ版の Basis を同じオリジンから読む。
  const manager = new LoadingManager().setURLModifier((url) => {
    if (url === './basis_transcoder.js') return script
    if (url === './basis_transcoder.wasm') return wasm
    return url
  })
  // 単体で読み込む呼び出し元に描画先がまだなければ、対応形式だけを調べる。
  const gl = renderer ?? new WebGLRenderer()
  const textures = new KTX2Loader(manager)
    .setTranscoderPath('./')
    .detectSupport(gl)
  if (!renderer) {
    gl.dispose()
    gl.forceContextLoss()
  }
  return {
    renderer,
    textures,
    users: 0,
    buffers: new Map<string, Promise<ArrayBuffer>>(),
  }
}

let shared: ReturnType<typeof createTextures> | undefined
export type SectionLoader = ReturnType<typeof passengerDecoder>['section']

export function passengerDecoder() {
  // 主人公と乗客を並行で読む。描画先が同じなら Basis のワーカーを共有し、
  // 一方の読み込みに失敗しても、残る側が使い終わるまでは破棄しない。
  if (!shared || shared.renderer !== renderer) shared = createTextures()
  const pool = shared
  pool.users++
  let disposed = false
  const loader = new GLTFLoader()
    .setKTX2Loader(pool.textures)
    .setMeshoptDecoder(MeshoptDecoder)
  // GLTFLoader のキャッシュは GLB ごとに独立している。外部の共通バッファと、
  // 同じ設定で使う画像の展開結果を、同じローダーで読む区画どうしでも共有する。
  const buffers = pool.buffers
  const images = new Map<string, Promise<Texture>>()
  loader.register((parser) => {
    const doc = parser.json
    const read = parser.loadBuffer.bind(parser)
    parser.loadBuffer = (index) => {
      const uri = doc.buffers[index].uri
      if (!uri) return read(index)
      if (!buffers.has(uri))
        buffers.set(uri, loadBuffer(new URL(uri, parser.options.path).href))
      return buffers.get(uri)!
    }
    const decode = parser.loadTextureImage.bind(parser)
    parser.loadTextureImage = (texture, source, decoder) => {
      const view = doc.bufferViews[doc.images[source].bufferView]
      const uri = doc.buffers[view.buffer].uri
      const load = () =>
        decode(texture, source, decoder).then(async (map) => {
          // GLTFLoader は画像の失敗を null にする。肌や服が欠けたまま操作を始めない。
          if (!map) throw new Error('Missing passenger texture')
          const detail = doc.images[source].extras?.detail
          if (detail) {
            // 個々の画像はすでに転送済みなので、元の GLB から縮小分だけ残す。
            const data: ArrayBuffer = await parser.getDependency(
              'buffer',
              view.buffer,
            )
            const start = view.byteOffset ?? 0
            deferSkin(
              map,
              detail,
              data.slice(start, start + view.byteLength),
              pool.textures,
              invalidate,
            )
          }
          return map
        })
      if (!uri) return load()
      const sampler = doc.samplers?.[doc.textures[texture].sampler]
      const key = JSON.stringify([uri, view.byteOffset, sampler])
      if (!images.has(key)) images.set(key, load())
      return images.get(key)!
    }
    return { name: 'PassengerBuffers' }
  })
  return {
    model: (url: string) =>
      loader.loadAsync(new URL(url, document.baseURI).href, progress()),
    // HTTP の転送圧縮が解かれた後、配布用の gzip を展開する前に進捗を数える。
    // 受け取った分から展開し、圧縮前後の全データを同時に持たない。
    async section(url: string) {
      const href = new URL(url, document.baseURI)
      const response = await fetch(href)
      if (!response.ok || !response.body)
        throw new Error(`HTTP ${response.status}`)
      const meter = new TransformStream<
        Uint8Array<ArrayBuffer>,
        Uint8Array<ArrayBuffer>
      >({
        transform(chunk, controller) {
          receive?.(chunk.byteLength)
          controller.enqueue(chunk)
        },
      })
      // 配信側が .gzip に Content-Encoding を付けると、ブラウザが先に展開して GLB のまま届く。
      // 先頭が gzip の印（1f 8b）のときだけ展開する。
      const reader = response.body.pipeThrough(meter).getReader()
      const first = await reader.read()
      const head = first.value
      const received = new ReadableStream<Uint8Array<ArrayBuffer>>({
        start(controller) {
          if (head) controller.enqueue(head)
          if (first.done) controller.close()
        },
        async pull(controller) {
          const { done, value } = await reader.read()
          if (done) controller.close()
          else controller.enqueue(value)
        },
      })
      const gzip = head?.[0] === 0x1f && head[1] === 0x8b
      const body = gzip
        ? received.pipeThrough(new DecompressionStream('gzip'))
        : received
      const glb = await new Response(body).arrayBuffer()
      return loader.parseAsync(glb, new URL('.', href).href)
    },
    // 駅の掲示にも同じ KTX2 ワーカーを使う。静止中も展開後に一度だけ描き直す。
    async texture(url: string) {
      const map = await pool.textures.loadAsync(url, progress())
      invalidate()
      return map
    },
    dispose() {
      if (disposed) return
      disposed = true
      if (--pool.users === 0) {
        buffers.clear()
        pool.textures.dispose()
        if (pool === shared) shared = undefined
      }

      images.clear()
    },
  }
}
