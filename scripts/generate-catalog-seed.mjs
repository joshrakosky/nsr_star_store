/**
 * Reads the Northstar estimate workbook and writes migrations/02-nsr-catalog-seed.sql
 * Apparel sheet only — rows with a SKU + Star Allowance.
 */
import fs from 'fs'
import path from 'path'
import { createRequire } from 'module'
import { fileURLToPath } from 'url'

const require = createRequire(import.meta.url)
const XLSX = require('xlsx')

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const root = path.join(__dirname, '..')

const DEFAULT_XLSX =
  process.env.NSR_CATALOG_XLSX ||
  path.join(
    process.env.USERPROFILE || '',
    'Downloads',
    'Copy of Northstar_Client Estimate_Updated NSR Edits.xlsx'
  )

const outPath = path.join(root, 'migrations', '02-nsr-catalog-seed.sql')

const LADDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL', '6XL']

function expandSizes(raw) {
  if (!raw) return []
  const s = String(raw).trim().replace(/[–—]/g, '-').replace(/\s+/g, ' ')
  if (!s) return []
  if (/one\s*size|osfa/i.test(s)) return ['One Size']
  if (/infant|newborn/i.test(s)) return ['Newborn', '6M', '12M', '18M', '24M']
  if (/youth/i.test(s)) return ['YS', 'YM', 'YL', 'YXL']
  const m = s.match(/\b(XXS|XS|S|M|L|XL|2XL|3XL|4XL|5XL|6XL)\s*-\s*(XXS|XS|S|M|L|XL|2XL|3XL|4XL|5XL|6XL)\b/i)
  if (m) {
    const i0 = LADDER.indexOf(m[1].toUpperCase())
    const i1 = LADDER.indexOf(m[2].toUpperCase())
    if (i0 >= 0 && i1 >= i0) return LADDER.slice(i0, i1 + 1)
  }
  if (/[,/]/.test(s)) {
    return s
      .split(/[,/]/)
      .map((x) => x.trim())
      .filter(Boolean)
  }
  return [s]
}

function parseStars(raw) {
  if (raw == null || raw === '') return null
  const m = String(raw).match(/(\d+)/)
  return m ? parseInt(m[1], 10) : null
}

function sqlStr(v) {
  if (v == null || v === '') return 'NULL'
  return `'${String(v).replace(/'/g, "''")}'`
}

function sqlTextArray(arr) {
  if (!arr || !arr.length) return 'NULL'
  return `ARRAY[${arr.map((x) => sqlStr(x)).join(', ')}]::text[]`
}

function main() {
  if (!fs.existsSync(DEFAULT_XLSX)) {
    console.error('Workbook not found:', DEFAULT_XLSX)
    process.exit(1)
  }

  const wb = XLSX.readFile(DEFAULT_XLSX)
  const sheet = wb.Sheets['CLIENT_Apparel']
  if (!sheet) {
    console.error('Missing sheet CLIENT_Apparel')
    process.exit(1)
  }

  const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' })
  const products = []
  let sort = 10

  for (const row of rows) {
    const name = String(row['Item'] || '').trim()
    const sku = String(row['Sku Number'] || '').trim()
    const stars = parseStars(row['Star Allowance'])
    if (!name || !sku || !stars) continue
    // Skip note / suggestion rows without real product data
    if (/discuss|suggestions/i.test(name)) continue

    const category = String(row['Item Type'] || '').trim() || 'Other'
    const gender = String(row['W/M/Unisex'] || '').trim() || null
    const brand = String(row['Brand'] || '').trim() || null
    const deco = String(row['Logo / Embroidered vs Printed'] || '').trim() || null
    const price = Number(row['Price'])
    const unitCost = Number.isFinite(price) ? Math.round(price * 100) / 100 : 0
    const sizes = expandSizes(row['Sizing'])

    products.push({
      name,
      sku,
      category,
      gender,
      brand,
      deco,
      star_cost: stars,
      unit_cost: unitCost,
      sizes,
      sort_order: sort,
    })
    sort += 10
  }

  const lines = [
    '-- Auto-generated from Northstar estimate workbook (CLIENT_Apparel).',
    '-- Re-run: npm run seed:catalog',
    '',
    'INSERT INTO nsr_products (name, sku, category, gender, brand, deco, star_cost, unit_cost, available_sizes, sort_order, active)',
    'VALUES',
  ]

  const valueRows = products.map((p, i) => {
    const comma = i < products.length - 1 ? ',' : ''
    return (
      `  (${sqlStr(p.name)}, ${sqlStr(p.sku)}, ${sqlStr(p.category)}, ${sqlStr(p.gender)}, ` +
      `${sqlStr(p.brand)}, ${sqlStr(p.deco)}, ${p.star_cost}, ${p.unit_cost}, ` +
      `${sqlTextArray(p.sizes)}, ${p.sort_order}, TRUE)${comma}`
    )
  })

  lines.push(...valueRows)
  lines.push(
    'ON CONFLICT (sku) DO UPDATE SET',
    '  name = EXCLUDED.name,',
    '  category = EXCLUDED.category,',
    '  gender = EXCLUDED.gender,',
    '  brand = EXCLUDED.brand,',
    '  deco = EXCLUDED.deco,',
    '  star_cost = EXCLUDED.star_cost,',
    '  unit_cost = EXCLUDED.unit_cost,',
    '  available_sizes = EXCLUDED.available_sizes,',
    '  sort_order = EXCLUDED.sort_order,',
    '  active = TRUE;',
    ''
  )

  fs.writeFileSync(outPath, lines.join('\n'), 'utf8')
  console.log(`Wrote ${products.length} products → ${outPath}`)
}

main()
