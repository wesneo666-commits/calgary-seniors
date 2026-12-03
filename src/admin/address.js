// The editor splits a listing's address into street, city, province and
// postal code, so nothing gets left out. The public site still reads one
// combined `address` line, which is rebuilt from the parts on save.
//
// Existing addresses were typed by hand. About two-thirds are a single street
// address and split cleanly. The rest list several locations or describe one
// ("held at community hubs throughout the city"), so they open in the
// "Several locations or no fixed address" box with their text unchanged.

export const PROVINCES = [
  { value: 'AB', label: 'Alberta' },
  { value: 'BC', label: 'British Columbia' },
  { value: 'MB', label: 'Manitoba' },
  { value: 'NB', label: 'New Brunswick' },
  { value: 'NL', label: 'Newfoundland and Labrador' },
  { value: 'NS', label: 'Nova Scotia' },
  { value: 'NT', label: 'Northwest Territories' },
  { value: 'NU', label: 'Nunavut' },
  { value: 'ON', label: 'Ontario' },
  { value: 'PE', label: 'Prince Edward Island' },
  { value: 'QC', label: 'Quebec' },
  { value: 'SK', label: 'Saskatchewan' },
  { value: 'YT', label: 'Yukon' },
]

const PROVINCE_NAMES = Object.fromEntries(PROVINCES.map((p) => [p.label.toLowerCase(), p.value]))

const CITIES = ['Calgary', 'Airdrie', 'Cochrane', 'Chestermere', 'Okotoks', 'Strathmore', 'High River', 'Edmonton', 'Red Deer']

const POSTAL_RE = /^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z] ?\d[ABCEGHJ-NPRSTV-Z]\d$/i

// Text that means this isn't one street address.
const NOT_ONE_ADDRESS = /\n|;|:|https?:|www\.|\b(?:unknown|throughout|various|varies|vary|locations|depending|see |online|virtual|n\/a)\b|\bor\b/i

export const EMPTY_ADDRESS = {
  addressStreet: '',
  addressCity: 'Calgary',
  addressProvince: 'AB',
  addressPostal: '',
  addressMultiple: false,
  addressNotes: '',
}

export function formatPostal(value) {
  const compact = value.replace(/\s+/g, '').toUpperCase()
  return compact.length === 6 ? `${compact.slice(0, 3)} ${compact.slice(3)}` : value.trim().toUpperCase()
}

export function isValidPostal(value) {
  return value.trim() === '' || POSTAL_RE.test(value.trim())
}

// Form fields for a listing: saved parts if it has them, else parsed from
// the old single line.
export function addressToForm(listing) {
  if (listing.addressParts) return { ...EMPTY_ADDRESS, ...listing.addressParts }
  return parseAddress(listing.address ?? '')
}

export function parseAddress(raw) {
  const text = raw.trim()
  if (!text) return { ...EMPTY_ADDRESS }
  if (NOT_ONE_ADDRESS.test(text) || !/\d/.test(text)) {
    return { ...EMPTY_ADDRESS, addressMultiple: true, addressNotes: text }
  }

  let rest = text.replace(/,?\s*\bCanada\b\.?/gi, '')
  let postal = ''
  let province = ''
  let city = ''

  rest = rest.replace(/[,\s]*([A-Z]\d[A-Z])\s*(\d[A-Z]\d)\s*\.?$/i, (_, a, b) => {
    postal = `${a} ${b}`.toUpperCase()
    return ''
  })
  rest = rest.replace(/[,\s]+(AB|BC|SK|MB|ON|QC|Alberta|British Columbia|Saskatchewan)\.?\s*$/i, (_, p) => {
    province = p.length === 2 ? p.toUpperCase() : PROVINCE_NAMES[p.toLowerCase()]
    return ''
  })
  const cityRe = new RegExp(`[,\\s–-]+(${CITIES.join('|')})\\s*$`, 'i')
  rest = rest.replace(cityRe, (_, c) => {
    city = CITIES.find((name) => name.toLowerCase() === c.toLowerCase())
    return ''
  })
  const street = rest.replace(/[,\s]+$/, '').trim()

  // Anything else left over (a sentence after the address) means the split
  // could lose words, so keep the text as it was.
  if (!street || /\.\s+\S/.test(street) || new RegExp(`\\b(${CITIES.join('|')}|Alberta)\\b`, 'i').test(street)) {
    return { ...EMPTY_ADDRESS, addressMultiple: true, addressNotes: text }
  }

  return {
    ...EMPTY_ADDRESS,
    addressStreet: street,
    addressCity: city || 'Calgary',
    addressProvince: province || 'AB',
    addressPostal: postal,
  }
}

// The one line the public site shows: "4620 Manilla Rd SE, Calgary, AB T2G 4B7"
export function composeAddress(form) {
  if (form.addressMultiple) return form.addressNotes.trim()
  const street = form.addressStreet.trim()
  if (!street) return ''
  const region = [form.addressProvince, formatPostal(form.addressPostal)].filter(Boolean).join(' ')
  return [street, form.addressCity.trim(), region].filter(Boolean).join(', ')
}

export function addressPartsFrom(form) {
  return {
    addressStreet: form.addressStreet.trim(),
    addressCity: form.addressCity.trim(),
    addressProvince: form.addressProvince,
    addressPostal: form.addressPostal.trim() ? formatPostal(form.addressPostal) : '',
    addressMultiple: form.addressMultiple,
    addressNotes: form.addressNotes.trim(),
  }
}

export const ADDRESS_FIELDS = Object.keys(EMPTY_ADDRESS)
