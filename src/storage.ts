import {
  ACTIVITY_CATEGORIES,
  AFTER_SESSION_OPTIONS,
  TRAINING_INTENSITIES,
  TRAINING_ORIGINS,
  WEEKDAYS,
  type ActivityCategory,
  type AfterSession,
  type AthleteActivity,
  type FighteriumState,
  type TrainingIntensity,
  type TrainingLog,
  type TrainingOrigin,
  type WeeklyAdjustment,
} from './types.ts'
import {
  addLocalDays,
  isLocalDate,
  localDateForWeekday,
  normalizeTrainingSessionId,
  startOfLocalWeek,
} from './training.ts'

export const FIGHTERIUM_STORAGE_KEY = 'fighterium.state'
const LEGACY_NAME_STORAGE_KEY = 'fighterium.fighterName'

export const EMPTY_STATE: FighteriumState = {
  version: 2,
  profile: null,
  dojoSessions: [],
  activeExperiment: null,
  weeklyProtocol: null,
  athleteActivities: [],
  trainingLogs: [],
  weeklyAdjustments: [],
}

type StorageReader = Pick<Storage, 'getItem'>
type StorageWriter = Pick<Storage, 'setItem'>

type FighteriumStateV1 = Pick<
  FighteriumState,
  'profile' | 'dojoSessions' | 'activeExperiment' | 'weeklyProtocol'
> & { version: 1 }

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function hasActivationStateShape(
  candidate: Record<string, unknown>,
): boolean {
  return (
    (candidate.profile === null || isRecord(candidate.profile)) &&
    Array.isArray(candidate.dojoSessions) &&
    (candidate.activeExperiment === null ||
      isRecord(candidate.activeExperiment)) &&
    (candidate.weeklyProtocol === null || isRecord(candidate.weeklyProtocol))
  )
}

function isAthleteActivity(value: unknown): value is AthleteActivity {
  if (!isRecord(value)) return false
  return (
    typeof value.id === 'string' &&
    ACTIVITY_CATEGORIES.includes(value.category as ActivityCategory) &&
    typeof value.sport === 'string' &&
    isLocalDate(value.date) &&
    (value.startTime === null || typeof value.startTime === 'string') &&
    typeof value.expectedDurationMinutes === 'number' &&
    value.expectedDurationMinutes > 0 &&
    typeof value.expectedLoad === 'number' &&
    value.expectedLoad >= 0 &&
    TRAINING_INTENSITIES.includes(value.intensity as TrainingIntensity) &&
    isRecord(value.details) &&
    value.details.category === value.category &&
    typeof value.createdAt === 'string' &&
    typeof value.updatedAt === 'string'
  )
}

function isTrainingLog(value: unknown): value is TrainingLog {
  if (!isRecord(value)) return false
  return (
    typeof value.id === 'string' &&
    value.status === 'completed' &&
    typeof value.sessionId === 'string' &&
    isLocalDate(value.date) &&
    TRAINING_ORIGINS.includes(value.origin as TrainingOrigin) &&
    ACTIVITY_CATEGORIES.includes(value.category as ActivityCategory) &&
    typeof value.sport === 'string' &&
    typeof value.sessionType === 'string' &&
    typeof value.actualDurationMinutes === 'number' &&
    value.actualDurationMinutes > 0 &&
    typeof value.rpe === 'number' &&
    Number.isInteger(value.rpe) &&
    value.rpe >= 1 &&
    value.rpe <= 10 &&
    AFTER_SESSION_OPTIONS.includes(value.afterSession as AfterSession) &&
    isRecord(value.details) &&
    value.details.category === value.category &&
    typeof value.sessionLoad === 'number' &&
    value.sessionLoad >= 0 &&
    typeof value.loggedAt === 'string'
  )
}

function isWeeklyAdjustment(value: unknown): value is WeeklyAdjustment {
  if (!isRecord(value)) return false
  return (
    typeof value.id === 'string' &&
    typeof value.triggerLogId === 'string' &&
    typeof value.targetSessionId === 'string' &&
    ['proposed', 'accepted', 'declined'].includes(String(value.status)) &&
    typeof value.summary === 'string' &&
    typeof value.reason === 'string' &&
    isRecord(value.change) &&
    value.change.kind === 'reduce-duration' &&
    typeof value.change.sessionId === 'string' &&
    typeof value.change.sport === 'string' &&
    WEEKDAYS.includes(value.change.weekday as (typeof WEEKDAYS)[number]) &&
    (value.change.targetDate === undefined ||
      isLocalDate(value.change.targetDate)) &&
    typeof value.change.fromDurationMinutes === 'number' &&
    typeof value.change.toDurationMinutes === 'number' &&
    typeof value.createdAt === 'string' &&
    (value.decidedAt === null || typeof value.decidedAt === 'string')
  )
}

function isFighteriumStateV1(value: unknown): value is FighteriumStateV1 {
  return (
    isRecord(value) &&
    value.version === 1 &&
    hasActivationStateShape(value)
  )
}

function isFighteriumState(value: unknown): value is FighteriumState {
  if (!isRecord(value) || value.version !== 2) return false

  return (
    hasActivationStateShape(value) &&
    Array.isArray(value.athleteActivities) &&
    value.athleteActivities.every(isAthleteActivity) &&
    Array.isArray(value.trainingLogs) &&
    value.trainingLogs.every(isTrainingLog) &&
    Array.isArray(value.weeklyAdjustments) &&
    value.weeklyAdjustments.every(isWeeklyAdjustment)
  )
}

function freshEmptyState(): FighteriumState {
  return {
    ...EMPTY_STATE,
    dojoSessions: [],
    athleteActivities: [],
    trainingLogs: [],
    weeklyAdjustments: [],
  }
}

function normalizeRecommendationIds(state: FighteriumState): FighteriumState {
  const trainingLogs = state.trainingLogs.map((log) => ({
    ...log,
    sessionId:
      log.origin === 'recommendation'
        ? normalizeTrainingSessionId(log.sessionId)
        : log.sessionId,
  }))
  const weeklyAdjustments = state.weeklyAdjustments.map((adjustment) => {
    const triggerLog = trainingLogs.find(
      (log) => log.id === adjustment.triggerLogId,
    )
    let targetDate = adjustment.change.targetDate
    if (!targetDate && triggerLog) {
      targetDate = localDateForWeekday(
        startOfLocalWeek(triggerLog.date),
        adjustment.change.weekday,
      )
      if (targetDate <= triggerLog.date) {
        targetDate = addLocalDays(targetDate, 7)
      }
    }

    return {
      ...adjustment,
      targetSessionId: normalizeTrainingSessionId(
        adjustment.targetSessionId,
      ),
      change: {
        ...adjustment.change,
        ...(targetDate ? { targetDate } : {}),
        sessionId: normalizeTrainingSessionId(adjustment.change.sessionId),
      },
    }
  })
  const legacyAcceptedAdjustments = weeklyAdjustments
    .filter(
      (adjustment, index) =>
        adjustment.status === 'accepted' &&
        state.weeklyAdjustments[index]?.change.targetDate === undefined,
    )
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt))

  return {
    ...state,
    weeklyProtocol: state.weeklyProtocol
      ? {
          ...state.weeklyProtocol,
          sessions: state.weeklyProtocol.sessions.map((session) => {
            const id =
              session.source === 'complementary'
                ? normalizeTrainingSessionId(session.id)
                : session.id
            let durationMinutes = session.durationMinutes
            for (const adjustment of legacyAcceptedAdjustments) {
              if (
                adjustment.targetSessionId === id &&
                durationMinutes === adjustment.change.toDurationMinutes
              ) {
                durationMinutes = adjustment.change.fromDurationMinutes
              }
            }
            return { ...session, id, durationMinutes }
          }),
        }
      : null,
    trainingLogs,
    weeklyAdjustments,
  }
}

export function migratePersistedState(
  value: unknown,
): FighteriumState | null {
  if (isFighteriumState(value)) return normalizeRecommendationIds(value)
  if (!isFighteriumStateV1(value)) return null

  return {
    ...value,
    version: 2,
    athleteActivities: [],
    trainingLogs: [],
    weeklyAdjustments: [],
  }
}

export function loadAppState(
  storage: StorageReader = window.localStorage,
): FighteriumState {
  try {
    const serialized = storage.getItem(FIGHTERIUM_STORAGE_KEY)
    if (serialized) {
      const parsed: unknown = JSON.parse(serialized)
      const migrated = migratePersistedState(parsed)
      if (migrated) return migrated
    }

    const legacyName = storage.getItem(LEGACY_NAME_STORAGE_KEY)?.trim()
    if (legacyName) {
      return {
        ...freshEmptyState(),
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
    return freshEmptyState()
  }

  return freshEmptyState()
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
