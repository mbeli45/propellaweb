import { calculateRentPrices } from '@/utils/shareUtils'
import type { PropertyData } from '@/components/PropertyCard'

type T = (key: string, options?: any) => string

/** "45 000 FCFA": one format for every price in the app. */
export const fcfa = (amount: number | null | undefined) =>
  `${Math.round(Number(amount || 0)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} FCFA`

/** Monthly and yearly rent, whatever period the owner entered. */
export function rentPrices(p: Pick<PropertyData, 'price' | 'rent_period'>) {
  return calculateRentPrices(p.price, p.rent_period)
}

export interface AdvanceRange {
  min: number
  max: number
  /** Whole months from 1 to 24 with min <= max. Anything else is not shown as fact. */
  valid: boolean
}

/**
 * Advance in months. When the owner gave only one end it stands for both
 * nothing given returns null rather than a made-up default.
 */
export function advanceRange(p: Pick<PropertyData, 'advance_months_min' | 'advance_months_max'>): AdvanceRange | null {
  const rawMin = Number(p.advance_months_min) || 0
  const rawMax = Number(p.advance_months_max) || 0
  if (!rawMin && !rawMax) return null
  const min = rawMin || rawMax
  const max = rawMax || rawMin
  const ok = (n: number) => Number.isInteger(n) && n >= 1 && n <= 24
  return { min, max, valid: ok(min) && ok(max) && min <= max }
}

/** "12 months" or "6 to 12 months". */
export function advanceLabel(t: T, r: AdvanceRange) {
  // Singular and plural are picked here, not by i18next plural rules, which
  // need Intl.PluralRules and print the raw key where it is missing.
  if (r.min !== r.max) return t('listing.advanceRange', { min: r.min, max: r.max })
  return r.min === 1 ? t('listing.advanceOneMonth') : t('listing.advanceMonthsN', { n: r.min })
}

/** Cash needed up front for the advance alone, at the shortest advance. */
export function moveInFrom(p: PropertyData): number | null {
  if (p.type !== 'rent') return null
  const r = advanceRange(p)
  if (!r?.valid) return null
  return rentPrices(p).monthlyPrice * r.min
}

/** "1 bed · 1 bath · 160 m²", leaving out anything that is 0 or missing. */
export function specParts(t: T, p: Pick<PropertyData, 'bedrooms' | 'bathrooms' | 'area'>): string[] {
  const parts: string[] = []
  if (p.bedrooms) parts.push(t(p.bedrooms === 1 ? 'propertyCard.bedOne' : 'propertyCard.bedMany', { count: p.bedrooms }))
  if (p.bathrooms) parts.push(t(p.bathrooms === 1 ? 'propertyCard.bathOne' : 'propertyCard.bathMany', { count: p.bathrooms }))
  if (p.area) parts.push(`${p.area} m²`)
  return parts
}

const DROP = new Set(
  [
    'cameroon', 'cameroun', 'littoral', 'centre', 'center', 'southwest', 'south-west', 'south west', 'sud-ouest',
    'northwest', 'north-west', 'north west', 'nord-ouest', 'west', 'ouest', 'east', 'est', 'north', 'nord',
    'far north', 'extreme-nord', 'extrême-nord', 'adamawa', 'adamaoua', 'south', 'sud',
  ],
)

/**
 * "Neighbourhood, Town" on one line: no region or country, no repeats.
 * "Douala, Japoma, Littoral, Cameroon" in Douala reads "Japoma, Douala".
 */
export function shortLocation(p: Pick<PropertyData, 'location' | 'town'>): string {
  const town = (p.town || '').trim()
  const seen = new Set<string>(town ? [town.toLowerCase()] : [])
  const parts = (p.location || '')
    .split(',')
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => {
      const k = s.toLowerCase()
      if (!s || DROP.has(k) || seen.has(k)) return false
      seen.add(k)
      return true
    })
  return [parts[0], town].filter(Boolean).join(', ')
}

/** Listing type from the structured field, e.g. "Studio" or "Apartment". */
export function propertyTypeLabel(t: T, type?: string | null) {
  if (!type) return null
  const key = type.toLowerCase().replace(/[\s-]+/g, '_')
  return t(`listing.types.${key}`, type.charAt(0).toUpperCase() + type.slice(1).replace(/_/g, ' '))
}

// Words in a title that name a property type. Order matters: "studio apartment" is a studio.
const TYPE_WORDS: [RegExp, string][] = [
  [/\b(land|terrain|plot|lot)\b/i, 'land'],
  [/\b(shop|boutique|store|magasin)\b/i, 'shop'],
  [/\b(studio)s?\b/i, 'studio'],
  [/\b(single room|chambre|room)\b/i, 'room'],
  [/\b(apartment|appartement|flat)s?\b/i, 'apartment'],
  [/\b(house|maison|villa|duplex|bungalow)s?\b/i, 'house'],
]

const TYPE_FAMILY: Record<string, string> = {
  single_room: 'room', room: 'room', studio: 'studio', apartment: 'apartment', flat: 'apartment',
  house: 'house', villa: 'house', duplex: 'house', land: 'land', shop: 'shop',
}

/** True when the title names a different kind of place than the listing's type. */
export function typeDiffersFromTitle(title: string | undefined, type: string | undefined | null) {
  if (!title || !type) return false
  const family = TYPE_FAMILY[type.toLowerCase().replace(/[\s-]+/g, '_')]
  if (!family) return false
  const hit = TYPE_WORDS.find(([re]) => re.test(title))
  return !!hit && hit[1] !== family
}

// Phone numbers (+237, 6XX XX XX XX, 2XX ...), emails and WhatsApp links.
const PHONE = /(?:\+|00)?(?:237[\s.-]*)?\(?[26]\d(?:[\s.\-()]*\d){7}(?!\s*(?:fcfa|cfa|xaf|f\b|frs?\b|francs?))/gi
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi
const WHATSAPP = /(?:https?:\/\/)?(?:wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com)\/\S*/gi

/**
 * Hides contact details typed into a description, so first contact goes
 * through the app (and the visit fee is not bypassed).
 */
export function maskContacts(text: string, hidden: string): string {
  return text.replace(WHATSAPP, hidden).replace(EMAIL, hidden).replace(PHONE, hidden)
}

/** True when text contains a phone number, email or WhatsApp link. */
export function hasContactDetails(text: string): boolean {
  return maskContacts(text || '', '\u0000') !== (text || '')
}

// Deal words owners put in titles; the For rent / For sale tag already says it.
const DEAL_WORDS = /(^|[\s\-–—,:|(])(à louer|a louer|for rent|to let|for sale|à vendre|a vendre)(?=$|[\s\-–—,:|)!.])/gi
const SEPARATOR = /\s*([-–—|])\s*/

function sentenceCase(part: string) {
  const lower = part.toLowerCase()
  return lower.charAt(0).toUpperCase() + lower.slice(1)
}

/**
 * A listing title as guests should read it: deal words removed ("à louer",
 * "for sale") and SHOUTED titles in sentence case, each part after a dash
 * capitalised ("STUDIO MODERNE À LOUER – MESSASI" reads "Studio moderne – Messasi").
 * Display only: what the owner typed is not changed.
 */
export function cleanTitle(raw: string | undefined | null): string {
  const original = (raw || '').trim()
  if (!original) return ''
  let s = original
    .replace(DEAL_WORDS, '$1')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s\-–—,:|]+|[\s\-–—,:|]+$/g, '')
    .replace(/\s*([-–—|])\s*([-–—|]\s*)+/g, ' $1 ')
    .trim()
  const letters = s.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ]/g, '')
  const capitals = letters.replace(/[^A-ZÀ-ÖØ-Þ]/g, '').length
  if (letters.length >= 6 && capitals / letters.length > 0.6) {
    s = s.split(SEPARATOR).map((part, i) => (i % 2 === 1 ? part : sentenceCase(part.trim()))).join(' ').replace(/\s{2,}/g, ' ')
  }
  return s || original
}

// Above these, a size is more likely a typo (or the plot, not the home).
const SIZE_LIMITS: Record<string, number> = { single_room: 60, room: 60, studio: 60, apartment: 400 }

/** The largest believable size for a property type, if there is one. */
export function sizeLimitFor(propertyType: string | undefined | null): number | null {
  return SIZE_LIMITS[(propertyType || '').toLowerCase()] ?? null
}
