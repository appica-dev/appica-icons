import { readdir, readFile, writeFile, mkdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { extractName } from './extractName.js'
import { renderIconFile, renderRootBarrel } from './render.js'
import { transformSvg } from './transformSvg.js'
import type { RootPresentationAttrs } from './transformSvg.js'

export interface IconRecord {
  category: string
  name: string
  componentName: string
  aliasName: string
  innerSvg: string
  viewBox: string
  rootAttrs: RootPresentationAttrs
}

export interface CodegenOptions {
  /** Source SVG directory, with one subdirectory per category. */
  assetsDir: string
  /** Output directory. Wiped before every run. */
  outDir: string
}

async function listCategories(assetsDir: string): Promise<string[]> {
  const entries = await readdir(assetsDir, { withFileTypes: true })
  return entries
    .filter((e) => e.isDirectory() && !e.name.startsWith('.'))
    .map((e) => e.name)
    .sort()
}

async function listSvgFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir)
  return entries.filter((f) => f.endsWith('.svg')).sort()
}

async function processCategory(assetsDir: string, category: string): Promise<IconRecord[]> {
  const categoryDir = join(assetsDir, category)
  const files = await listSvgFiles(categoryDir)
  const records: IconRecord[] = []
  const errors: string[] = []

  for (const file of files) {
    try {
      const { name, componentName, aliasName } = extractName(file)
      const source = await readFile(join(categoryDir, file), 'utf-8')
      const { innerSvg, viewBox, rootAttrs } = transformSvg(source, name)
      records.push({
        category,
        name,
        componentName,
        aliasName,
        innerSvg,
        viewBox,
        rootAttrs,
      })
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      errors.push(`  - ${category}/${file}: ${message}`)
    }
  }

  if (errors.length > 0) {
    throw new Error(`Failed to process icons in "${category}":\n${errors.join('\n')}`)
  }

  return records
}

async function emitCategory(
  outDir: string,
  category: string,
  records: IconRecord[],
): Promise<void> {
  const categoryDir = join(outDir, category)
  await mkdir(categoryDir, { recursive: true })
  await Promise.all(
    records.map((record) =>
      writeFile(join(categoryDir, `${record.name}.tsx`), renderIconFile(record), 'utf-8'),
    ),
  )
}

export async function generateIcons({ assetsDir, outDir }: CodegenOptions): Promise<void> {
  const startedAt = Date.now()
  console.log(`→ Reading source SVGs from ${assetsDir}`)

  await rm(outDir, { recursive: true, force: true })
  await mkdir(outDir, { recursive: true })

  const categories = await listCategories(assetsDir)
  console.log(`→ Found ${categories.length} categories`)

  const allRecords: IconRecord[] = []
  const componentNames = new Map<string, string>() // componentName → "category/name"
  const errors: string[] = []

  for (const category of categories) {
    const records = await processCategory(assetsDir, category)
    for (const record of records) {
      const existing = componentNames.get(record.componentName)
      const slug = `${record.category}/${record.name}`
      if (existing) {
        errors.push(`  - "${record.componentName}" defined by both ${existing} and ${slug}`)
        continue
      }
      componentNames.set(record.componentName, slug)
      allRecords.push(record)
    }
    await emitCategory(outDir, category, records)
  }

  if (errors.length > 0) {
    throw new Error(
      `Component name collisions across categories — rename one of each pair:\n${errors.join(
        '\n',
      )}`,
    )
  }

  await writeFile(join(outDir, 'index.ts'), renderRootBarrel(allRecords), 'utf-8')

  const elapsed = ((Date.now() - startedAt) / 1000).toFixed(2)
  console.log(
    `✓ Generated ${allRecords.length} icons across ${categories.length} categories in ${elapsed}s`,
  )
}
