// Choices for the listing form's checkbox fields. Cost, format and areas use
// the public site's filter lists, and how often is a fixed list, so staff only
// pick values the directory is built around. "Who it's meant for" still lists
// the values already in the data until its categories are settled.
import seedPrograms from '../data/programs.json'
import { COST_TYPES, FORMAT_TYPES, QUADRANTS, SERVICE_AREA_GROUPS } from '../utils/constants.js'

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

export const COST_OPTIONS = COST_TYPES
export const FORMAT_OPTIONS = FORMAT_TYPES

export const CADENCE_OPTIONS = [
  'Year-round', 'Seasonally', '24/7', 'Weekly', 'Biweekly', 'Monthly', 'Bimonthly',
].map((value) => ({ value, label: value }))

export const POPULATION_OPTIONS = valuesInData('intendedPopulation')
