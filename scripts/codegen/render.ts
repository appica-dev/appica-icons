import type { IconRecord } from './generate.js'

const DEFAULT_VIEWBOX = '0 0 24 24'

function buildOptionsLiteral(record: IconRecord): string {
  const entries: Array<[string, string]> = []
  if (record.viewBox !== DEFAULT_VIEWBOX) {
    entries.push(['viewBox', JSON.stringify(record.viewBox)])
  }
  // Skip the default fill (createIcon defaults to "currentColor"). All other present
  // root presentation attrs are emitted verbatim so line icons render correctly.
  const { fill, stroke, strokeWidth, strokeLinecap, strokeLinejoin, strokeMiterlimit } =
    record.rootAttrs
  if (fill !== undefined && fill.toLowerCase() !== 'currentcolor') {
    entries.push(['fill', JSON.stringify(fill)])
  }
  if (stroke !== undefined) entries.push(['stroke', JSON.stringify(stroke)])
  if (strokeWidth !== undefined) entries.push(['strokeWidth', JSON.stringify(strokeWidth)])
  if (strokeLinecap !== undefined) entries.push(['strokeLinecap', JSON.stringify(strokeLinecap)])
  if (strokeLinejoin !== undefined) entries.push(['strokeLinejoin', JSON.stringify(strokeLinejoin)])
  if (strokeMiterlimit !== undefined) {
    entries.push(['strokeMiterlimit', JSON.stringify(strokeMiterlimit)])
  }
  if (entries.length === 0) return ''
  return `, { ${entries.map(([k, v]) => `${k}: ${v}`).join(', ')} }`
}

/** One component file: the bare export, its `...Icon` alias, and the default. */
export function renderIconFile(record: IconRecord): string {
  const { componentName, aliasName, innerSvg } = record
  const optionsArg = buildOptionsLiteral(record)
  return (
    `import { createIcon } from "../../createIcon.js";\n` +
    `const ${componentName} = createIcon(${JSON.stringify(componentName)}, ${JSON.stringify(
      innerSvg,
    )}${optionsArg});\n` +
    `export { ${componentName}, ${componentName} as ${aliasName} };\n` +
    `export default ${componentName};\n`
  )
}

/** The barrel behind the package root, re-exporting every icon. */
export function renderRootBarrel(records: IconRecord[]): string {
  return (
    records
      .map(
        (record) =>
          `export { ${record.componentName}, ${record.aliasName} } from "./${record.category}/${record.name}.js";`,
      )
      .join('\n') + '\n'
  )
}
