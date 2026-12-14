import type { EngineInterface } from 'claude-code'
import { CHARACTER_ID } from './sheet-layout'

const CAST_FILE = 'cast.json'
export const REST_MOTIONS = [
  'bounce', 'phone', 'selfie', 'snack', 'makeup', 'stretch', 'sulk', 'camera', 'shy',
  'sip', 'craft', 'peek', 'read', 'review', 'sing', 'doze', 'chat', 'share',
] as const
export type RestMotion = typeof REST_MOTIONS[number]
export type CastConfig = {
  motions: ReadonlyMap<string, readonly RestMotion[]>
  /** Bunny turns mixed into the custom rotation; default is one per custom character. */
  bunnies?: number
  /** Custom characters on screen at once; default DEFAULT_MAX_CUSTOM. */
  maxCustom?: number
}

const MAX_MOTIONS = 4
export const MAX_BUNNY_SLOTS = 9
export const DEFAULT_MAX_CUSTOM = 2
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isMotion = (value: unknown): value is RestMotion =>
  typeof value === 'string' && REST_MOTIONS.some(motion => motion === value)
const isCharacterId = (value: unknown): value is string =>
  typeof value === 'string' && value !== 'characters' && CHARACTER_ID.test(value)

export const parseCastConfig = (source: string): CastConfig => {
  const value: unknown = JSON.parse(source)
  if (!isRecord(value)) throw new Error('Expected a cast settings object')
  const motions = new Map<string, readonly RestMotion[]>()
  if (isRecord(value.motions)) {
    for (const [column, list] of Object.entries(value.motions)) {
      if (isCharacterId(column) && Array.isArray(list) && list.length <= MAX_MOTIONS && list.every(isMotion)) {
        motions.set(column, [...new Set(list)])
      }
    }
  }
  const bunnies = typeof value.bunnies === 'number' && Number.isInteger(value.bunnies) && value.bunnies >= 0 && value.bunnies <= MAX_BUNNY_SLOTS ? value.bunnies : undefined
  const maxCustom = typeof value.maxCustom === 'number' && Number.isInteger(value.maxCustom) && value.maxCustom >= 1 && value.maxCustom <= 10 ? value.maxCustom : undefined
  return { motions, ...(bunnies === undefined ? {} : { bunnies }), ...(maxCustom === undefined ? {} : { maxCustom }) }
}

/** Optional settings are local to the sheet. The caller loads these only with a valid PNG. */
export async function loadCastConfig($: EngineInterface, directory: string): Promise<CastConfig | undefined> {
  try {
    const { base64 } = await $.fs.read(`${directory}/${CAST_FILE}`, { as: 'bytes' })
    if (base64.length > Math.ceil(16_384 / 3) * 4) throw new Error('Cast settings are too large')
    const bytes = Uint8Array.from(atob(base64), ch => ch.charCodeAt(0))
    return parseCastConfig(new TextDecoder('utf-8').decode(bytes))
  } catch (error) {
    if (!/ENOENT|not found|no such file/i.test(error instanceof Error ? error.message : String(error))) {
      $.ui.log('pixel-office-codex: invalid cast.json; default rest motions retained')
    }
    return undefined
  }
}
