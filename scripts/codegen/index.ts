import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { generateIcons } from './generate.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

generateIcons({ assetsDir: join(ROOT, 'assets'), outDir: join(ROOT, 'src', 'icons') }).catch(
  (err) => {
    console.error(err instanceof Error ? err.message : err)
    process.exit(1)
  },
)
