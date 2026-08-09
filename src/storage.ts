import type { FighteriumState } from './types.ts'

export const FIGHTERIUM_STORAGE_KEY = 'fighterium.state'
const LEGACY_NAME_STORAGE_KEY = 'fighterium.fighterName'

export const EMPTY_STATE: FighteriumState = {
  version: 1,
  profile: null,
  dojoSessions: [],
  activeExperiment: null,
  weeklyProtocol: null,
}

type StorageReader = Pick<Storage, 'getItem'>
type StorageWriter = Pick<Storage, 'setItem'>

function isFighteriumState(value: unknown): value is FighteriumState {
  if (!value || typeof value !== 'object') {
    return false
  }

  const candidate = value as Partial<FighteriumState>
  return (
    candidate.version === 1 &&
    (candidate.profile === null || typeof candidate.profile === 'object') &&
    Array.isArray(candidate.dojoSessions) &&
    (candidate.activeExperiment === null ||
      typeof candidate.activeExperiment === 'object') &&
    (candidate.weeklyProtocol === null ||
      typeof candidate.weeklyProtocol === 'object')
  )
}

export function loadAppState(
  storage: StorageReader = window.localStorage,
): FighteriumState {
  try {
    const serialized = storage.getItem(FIGHTERIUM_STORAGE_KEY)
    if (serialized) {
      const parsed: unknown = JSON.parse(serialized)
      if (isFighteriumState(parsed)) {
        return parsed
      }
    }

    const legacyName = storage.getItem(LEGACY_NAME_STORAGE_KEY)?.trim()
    if (legacyName) {
      return {
        ...EMPTY_STATE,
        profile: {
          name: legacyName,
          primaryMartialArt: 'Brazilian Jiu-Jitsu',
          experienceLevel: 'Beginner',
          stance: 'Orthodox',
          performanceFocus: 'Conditioning',
          complementaryActivities: [],
        },
      }
    }
  } catch {
    return { ...EMPTY_STATE }
  }

  return { ...EMPTY_STATE }
}

export function saveAppState(
  state: FighteriumState,
  storage: StorageWriter = window.localStorage,
): boolean {
  try {
    storage.setItem(FIGHTERIUM_STORAGE_KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}
