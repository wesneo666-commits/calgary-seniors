import { readFile, writeFile, mkdir } from 'fs/promises'
import { parse } from 'csv-parse'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const CSV_PATH = join(__dirname, '..', 'data-source', 'programs.csv')
const OUT_PATH = join(__dirname, '..', 'src', 'data', 'programs.json')
// Staff-only notes ("Database Notes") go in their own file, which only the
// admin imports, so they never ship in the public site's bundle.
const NOTES_PATH = join(__dirname, '..', 'src', 'data', 'internal-notes.json')

// Columns that contain JSON-encoded arrays in the CSV
const ARRAY_COLUMNS = [
  'Cadence',
  'Format',
  'Cost',
  'Quadrant',
  'Determinant',
  'Service Area',
  'Additional Keywords',
  'Intended Population',
  'Source',
]

function parseArrayField(value) {
  if (!value || value.trim() === '') return []
  try {
    const parsed = JSON.parse(value)
    return Array.isArray(parsed) ? parsed.map((v) => v.trim()).filter(Boolean) : []
  } catch {
    // Fallback: treat as a single string value
    return [value.trim()]
  }
}

function slugify(str, index) {
  return (
    `p-${String(index + 1).padStart(4, '0')}-` +
    str
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40)
  )
}

function mapRow(row, index) {
  return {
    id: slugify(row['Program/Service Name'] || '', index),
    organization: (row['Organization'] || '').trim(),
    programName: (row['Program/Service Name'] || '').trim(),
    orgWebsite: (row['Organization Website'] || '').trim(),
    programWebsite: (row['Program/Service Website'] || '').trim(),
    description: (row['Program/Service Description'] || '').trim(),
    eligibility: (row['Eligibility Criteria'] || '').trim(),
    howToAccess: (row['How to Access'] || '').trim(),
    cadence: parseArrayField(row['Cadence']),
    format: parseArrayField(row['Format']),
    cost: parseArrayField(row['Cost']),
    costDetails: (row['Cost Details'] || '').trim(),
    importantNotes: (row['Important Notes'] || '').trim(),
    phone: (row['Phone'] || '').trim(),
    email: (row['Email'] || '').trim(),
    fax: (row['Fax'] || '').trim(),
    address: (row['Address'] || '').trim(),
    quadrant: parseArrayField(row['Quadrant']),
    determinant: parseArrayField(row['Determinant']),
    serviceArea: parseArrayField(row['Service Area']),
    keywords: parseArrayField(row['Additional Keywords']),
    intendedPopulation: parseArrayField(row['Intended Population']),
    source: parseArrayField(row['Source']),
    // Microsoft Lists calls this "Shortened Description"; older exports
    // used "Short Description". Cards fall back to the full description.
    shortDescription: (row['Shortened Description'] || row['Short Description'] || '').trim(),
    lastUpdated: (row['Last Updated'] || '').trim(),
  }
}

async function run() {
  const records = []
  const errors = []

  // A Microsoft Lists export starts with a one-line "ListSchema=..." blob
  // before the real header row. Drop it so the file can be used as exported.
  let csv = (await readFile(CSV_PATH, 'utf-8')).replace(/^\uFEFF/, '')
  if (csv.startsWith('ListSchema=')) csv = csv.slice(csv.indexOf('\n') + 1)

  const internalNotes = {}

  await new Promise((resolve, reject) => {
    const parser = parse({
          columns: true,
          skip_empty_lines: true,
          bom: true,
          trim: false, // we trim individual fields ourselves
          relax_quotes: true,
          relax_column_count: true,
        })
    parser
      .on('data', (row) => {
        try {
          const mapped = mapRow(row, records.length)
          if (mapped.organization && mapped.programName) {
            records.push(mapped)
            const note = (row['Database Notes'] || '').trim()
            if (note) internalNotes[mapped.id] = note
          }
        } catch (err) {
          errors.push({ row, err: err.message })
        }
      })
      .on('error', reject)
      .on('end', resolve)
    parser.end(csv)
  })

  await mkdir(dirname(OUT_PATH), { recursive: true })
  await writeFile(OUT_PATH, JSON.stringify(records, null, 2), 'utf-8')
  await writeFile(NOTES_PATH, JSON.stringify(internalNotes, null, 2) + '\n', 'utf-8')

  console.log(`✓ Imported ${records.length} programs → src/data/programs.json`)
  console.log(`✓ ${Object.keys(internalNotes).length} staff notes → src/data/internal-notes.json`)
  if (errors.length) {
    console.warn(`  ${errors.length} rows skipped due to errors`)
    errors.forEach((e) => console.warn('  -', e.err))
  }

  // Print taxonomy summary for validation
  const determinants = new Set()
  const serviceAreas = new Set()
  const quadrants = new Set()
  const costTypes = new Set()

  records.forEach((r) => {
    r.determinant.forEach((d) => determinants.add(d))
    r.serviceArea.forEach((s) => serviceAreas.add(s))
    r.quadrant.forEach((q) => quadrants.add(q))
    r.cost.forEach((c) => costTypes.add(c))
  })

  console.log('\nDeterminants found:')
  ;[...determinants].sort().forEach((d) => console.log(' ', d))
  console.log('\nService areas found:')
  ;[...serviceAreas].sort().forEach((s) => console.log(' ', s))
  console.log('\nQuadrants found:', [...quadrants].sort().join(', '))
  console.log('Cost types found:', [...costTypes].sort().join(', '))
}

run().catch((err) => {
  console.error('Import failed:', err.message)
  process.exit(1)
})
