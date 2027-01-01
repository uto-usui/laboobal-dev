import { registerHooks } from 'node:module'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
registerHooks({
  resolve(s, c, n) {
    if (s.startsWith('.') && c.parentURL) {
      const u = new URL(`${s}.ts`, c.parentURL)
      if (existsSync(fileURLToPath(u))) return n(`${s}.ts`, c)
    }
    return n(s, c)
  },
})
