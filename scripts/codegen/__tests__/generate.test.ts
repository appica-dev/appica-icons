import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it, expect } from 'vitest'
import { generateIcons } from '../generate'

/** Minimal valid icon body: single path, currentColor only, no root presentation attrs. */
const ICON_BODY = '<path d="M1 1h22v22H1z" fill="currentColor"/>'

function svg(
  body: string,
  attrs = 'xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"',
): string {
  return `<svg ${attrs}>${body}</svg>`
}

interface Fixture {
  root: string
  outDir: string
  assetsDir: string
}

/** Creates tmp/<cat>/<file>.svg trees: svgs[category][filename] = svg source string. */
async function makeFixture(svgs: Record<string, Record<string, string>>): Promise<Fixture> {
  const root = await mkdtemp(join(tmpdir(), 'appica-codegen-'))
  const outDir = join(root, 'icons')
  const assetsDir = join(root, 'assets')
  for (const [category, files] of Object.entries(svgs)) {
    const dir = join(assetsDir, category)
    await mkdir(dir, { recursive: true })
    for (const [file, source] of Object.entries(files)) {
      await writeFile(join(dir, file), source, 'utf-8')
    }
  }
  return { root, outDir, assetsDir }
}

describe('generateIcons', () => {
  it('writes one icon file per SVG, emits only a root barrel, and wipes stale output', async () => {
    const fixture = await makeFixture({
      alpha: { 'sun.svg': svg(ICON_BODY) },
      beta: { 'moon.svg': svg(ICON_BODY) },
    })
    const { outDir } = fixture
    try {
      await mkdir(outDir, { recursive: true })
      await writeFile(join(outDir, 'stale.tsx'), 'stale', 'utf-8')

      await generateIcons(fixture)

      await expect(readFile(join(outDir, 'alpha', 'sun.tsx'), 'utf-8')).resolves.toContain(
        'export { Sun, Sun as SunIcon };',
      )
      await expect(readFile(join(outDir, 'beta', 'moon.tsx'), 'utf-8')).resolves.toContain(
        'export { Moon, Moon as MoonIcon };',
      )
      await expect(readFile(join(outDir, 'alpha', 'index.ts'), 'utf-8')).rejects.toThrow()
      await expect(readFile(join(outDir, 'beta', 'index.ts'), 'utf-8')).rejects.toThrow()
      await expect(readFile(join(outDir, 'index.ts'), 'utf-8')).resolves.toBe(
        'export { Sun, SunIcon } from "./alpha/sun.js";\nexport { Moon, MoonIcon } from "./beta/moon.js";\n',
      )
      await expect(readFile(join(outDir, 'stale.tsx'), 'utf-8')).rejects.toThrow()
    } finally {
      await rm(fixture.root, { recursive: true, force: true })
    }
  })

  it('carries the viewBox and root presentation attributes into the component', async () => {
    const fixture = await makeFixture({
      alpha: {
        'line-star.svg': svg(
          '<path d="M2 2l20 20" stroke="currentColor"/>',
          'xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"',
        ),
      },
    })
    try {
      await generateIcons(fixture)
      const source = await readFile(join(fixture.outDir, 'alpha', 'line-star.tsx'), 'utf-8')
      expect(source).toBe(
        'import { createIcon } from "../../createIcon.js";\n' +
          'const LineStar = createIcon("LineStar", "<path d=\\"M2 2l20 20\\" stroke=\\"currentColor\\"/>", ' +
          '{ viewBox: "0 0 32 32", fill: "none", stroke: "currentColor", strokeWidth: "1.5", strokeLinecap: "round" });\n' +
          'export { LineStar, LineStar as LineStarIcon };\n' +
          'export default LineStar;\n',
      )
    } finally {
      await rm(fixture.root, { recursive: true, force: true })
    }
  })

  it('rejects a category containing an invalid SVG, naming the category and file', async () => {
    const fixture = await makeFixture({
      alpha: {
        'broken.svg':
          '<svg xmlns="http://www.w3.org/2000/svg"><path d="M1 1h22v22H1z" fill="currentColor"/></svg>',
      },
    })
    try {
      await expect(generateIcons(fixture)).rejects.toThrow('Failed to process icons in "alpha"')
      await expect(generateIcons(fixture)).rejects.toThrow(
        'alpha/broken.svg: Source <svg> is missing a viewBox attribute.',
      )
    } finally {
      await rm(fixture.root, { recursive: true, force: true })
    }
  })

  it('rejects component-name collisions across categories', async () => {
    const fixture = await makeFixture({
      alpha: { 'star.svg': svg(ICON_BODY) },
      beta: { 'star.svg': svg(ICON_BODY) },
    })
    try {
      await expect(generateIcons(fixture)).rejects.toThrow(
        '"Star" defined by both alpha/star and beta/star',
      )
    } finally {
      await rm(fixture.root, { recursive: true, force: true })
    }
  })
})
