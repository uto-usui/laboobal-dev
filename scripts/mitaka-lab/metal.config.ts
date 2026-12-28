import { defineConfig } from '@playwright/test'
import defaults from '../../playwright.config'
import { resolve } from 'node:path'

import { loadDemos } from '../../e2e/meta'

const webgl = new RegExp(
  `\\b(${loadDemos()
    .filter((demo) => demo.webgl)
    .map((demo) => demo.slug)
    .join('|')})\\b`,
)

export default defineConfig({
  ...defaults,
  testDir: resolve('e2e'),
  outputDir: resolve('test-results/mitaka-lab'),
  webServer:
    defaults.webServer && !Array.isArray(defaults.webServer)
      ? {
          ...defaults.webServer,
          cwd: process.cwd(),
        }
      : undefined,
  projects: [
    {
      name: 'metal',
      grep: webgl,
      use: { launchOptions: { args: ['--use-angle=metal'] } },
    },
    { name: 'default', grepInvert: webgl },
  ],
})
