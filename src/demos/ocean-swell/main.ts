import { onResize } from '../../shared/dom'
import { bindBuffers, createGpu, Unsupported } from '../../shared/gpu/device'
import { createUniform } from '../../shared/gpu/uniform'
import { FULLSCREEN } from '../../shared/gpu/wgsl'
import { autoplayLoop } from '../../shared/motion'
import ocean from './ocean.wgsl?raw'

const root = document.querySelector<HTMLElement>('.ocean-swell')!
const canvas = root.querySelector('canvas')!
let stop: (() => void) | undefined
const fail = (error: unknown) => {
  stop?.()
  if (!(error instanceof Unsupported)) {
    console.error(error)
    root.querySelector('p')!.textContent = '海を描画できませんでした'
  }
  root.classList.add('is-unsupported')
}

async function start() {
  const { device, context, format, compile } = await createGpu(canvas, fail)
  const view = createUniform(device, 'View', {
    time: 'f32',
    aspect: 'f32',
    pixel: 'f32',
  })
  const module = await compile(view.wgsl + FULLSCREEN + ocean, 'ocean')
  const pipeline = await device.createRenderPipelineAsync({
    layout: 'auto',
    vertex: { module, entryPoint: 'vsFull' },
    fragment: { module, entryPoint: 'sea', targets: [{ format }] },
  })
  const group = bindBuffers(device, pipeline.getBindGroupLayout(0), [
    view.buffer,
  ])
  let time = 2.4
  function draw() {
    view.set({
      time,
      aspect: canvas.width / canvas.height,
      pixel: 1 / canvas.height,
    })
    view.upload()
    const encoder = device.createCommandEncoder()
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: context.getCurrentTexture().createView(),
          loadOp: 'clear',
          storeOp: 'store',
        },
      ],
    })
    pass.setPipeline(pipeline)
    pass.setBindGroup(0, group)
    pass.draw(3)
    pass.end()
    device.queue.submit([encoder.finish()])
  }
  const resize = onResize(root, ({ width, height }) => {
    if (!width || !height) return
    const scale = Math.min(
      devicePixelRatio,
      1.5,
      Math.sqrt(1200000 / (width * height)),
      device.limits.maxTextureDimension2D / Math.max(width, height),
    )
    canvas.width = Math.max(1, Math.round(width * scale))
    canvas.height = Math.max(1, Math.round(height * scale))
    draw()
  })
  const animate = autoplayLoop((dt) => {
    time += dt
    draw()
  }, draw)
  stop = () => {
    resize()
    animate()
  }
}
start().catch(fail)
