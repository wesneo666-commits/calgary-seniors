// Choices for the listing form's checkbox fields. Fixed lists come from the
// public site's constants; the rest are the values already used in the data,
// so the form never offers a value the public filters don't understand.
import seedPrograms from '../data/programs.json'
import { QUADRANTS, SERVICE_AREA_GROUPS } from '../utils/constants.js'

function valuesInData(field) {
  const counts = new Map()
  seedPrograms.forEach((p) => p[field].forEach((v) => counts.set(v, (counts.get(v) ?? 0) + 1)))
  // Most-used first, so the common choices sit at the top of the list.
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([value]) => ({ value, label: value }))
}

export const SERVICE_AREA_OPTIONS = SERVICE_AREA_GROUPS.map((g) => ({
  group: g.group,
  options: g.items,
}))

// Each service area belongs to one service type; the listing's service types
// follow from the areas picked.
const PARENT_TYPE = Object.fromEntries(
  SERVICE_AREA_GROUPS.flatMap((g) => g.items.map((item) => [item.value, g.group]))
)
export function serviceTypesFor(serviceAreas) {
  return [...new Set(serviceAreas.map((area) => PARENT_TYPE[area]).filter(Boolean))]
}

export const QUADRANT_OPTIONS = [
  { value: 'City-wide', label: 'City-wide' },
  ...QUADRANTS,
]

export const COST_OPTIONS = [
  { value: 'Free', label: 'Free' },
  { value: 'At-cost', label: 'Paid' },
  { value: 'Unknown', label: 'Not known' },
]

export const FORMAT_OPTIONS = valuesInData('format')
export const CADENCE_OPTIONS = valuesInData('cadence')
export const POPULATION_OPTIONS = valuesInData('intendedPopulation')
export const SOURCE_OPTIONS = valuesInData('source')
