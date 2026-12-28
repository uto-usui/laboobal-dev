import { defineConfig } from 'astro/config'

export default defineConfig({
  integrations: [
    {
      name: 'mitaka-lab',
      hooks: {
        'astro:config:setup'({ command, injectRoute }) {
          if (command !== 'dev') return
          for (const page of ['platform', 'compare']) {
            injectRoute({
              pattern: `/lab/mitaka-${page}/`,
              entrypoint: `./scripts/mitaka-lab/${page}.astro`,
            })
          }
        },
      },
    },
  ],
  site: 'https://labobal.dev',
  trailingSlash: 'always',
  build: { format: 'directory' },
  compressHTML: true,
  prerenderConflictBehavior: 'error',
  // デモの隅に重なって邪魔なうえ、依存の事前バンドルがやり直されると 504 を返して E2E のコンソールのエラーになる
  devToolbar: { enabled: false },
  vite: {
    plugins: [
      {
        name: 'nagame-shader-whitespace',
        apply: 'build',
        enforce: 'pre',
        transform(source, id) {
          if (!id.endsWith('/nagame-train/shaders.ts')) return
          // 残した行の改行は保ち、前処理の指示や文字列の連結を壊さない。
          return source.replace(
            /(\/\* glsl \*\/ `)([^`]*)/g,
            (_, open, body) =>
              open +
              body
                .replace(/^[ \t]*(?:\/\/[^\r\n]*)?\r?\n/gm, '')
                .replace(/^[ \t]+/gm, ''),
          )
        },
      },
    ],
    optimizeDeps: {
      // 開発中に誰かが初めて import したときに事前バンドルがやり直され、開いているページが古い依存を読んで 504 になる。
      // 使う見込みのものを起動時にまとめて済ませておく
      include: [
        'three',
        'gsap',
        'gsap/Draggable',
        'gsap/InertiaPlugin',
        'gsap/MotionPathPlugin',
        'gsap/ScrollTrigger',
        'gsap/SplitText',
        'gsap/Flip',
        'gsap/CustomEase',
        'lil-gui',
        'locomotive-scroll',
      ],
    },
  },
})
