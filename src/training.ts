import {
  FOOTBALL_SESSION_TYPES,
  GYM_TRAINING_FOCUSES,
  MARTIAL_ARTS,
  MARTIAL_ARTS_SESSION_TYPES,
  OTHER_PHYSICAL_DEMANDS,
  RECOVERY_ACTIVITY_TYPES,
  RUN_TYPES,
  WEEKDAYS,
  type ActivityCategory,
  type AthleteActivity,
  type AthleteActivityInput,
  type DailySession,
  type LocalDate,
  type MuscleGroup,
  type ProtocolSession,
  type SportSpecificDetails,
  type TrainingIntensity,
  type TrainingLog,
  type Weekday,
  type WeeklyAdjustment,
  type WeeklyLoadSummary,
  type WeeklyProtocol,
} from './types.ts'

export type DemandLevel = 'low' | 'moderate' | 'high'

export type SessionDemandProfile = {
  primaryMuscleGroups: MuscleGroup[]
  cardiovascularDemand: DemandLevel
  lowerBodyDemand: DemandLevel
  upperBodyDemand: DemandLevel
  overallDemand: DemandLevel
}

export const ACTIVITY_DEMAND_PROFILES: Record<
  ActivityCategory,
  SessionDemandProfile
> = {
  'Martial arts': {
    primaryMuscleGroups: ['Hips', 'Core', 'Shoulders', 'Full body'],
    cardiovascularDemand: 'high',
    lowerBodyDemand: 'high',
    upperBodyDemand: 'moderate',
    overallDemand: 'high',
  },
  Running: {
    primaryMuscleGroups: ['Quadriceps', 'Hamstrings', 'Glutes', 'Calves'],
    cardiovascularDemand: 'high',
    lowerBodyDemand: 'high',
    upperBodyDemand: 'low',
    overallDemand: 'high',
  },
  Gym: {
    primaryMuscleGroups: ['Full body', 'Core'],
    cardiovascularDemand: 'moderate',
    lowerBodyDemand: 'moderate',
    upperBodyDemand: 'moderate',
    overallDemand: 'moderate',
  },
  Football: {
    primaryMuscleGroups: ['Quadriceps', 'Hamstrings', 'Glutes', 'Calves'],
    cardiovascularDemand: 'high',
    lowerBodyDemand: 'high',
    upperBodyDemand: 'low',
    overallDemand: 'high',
  },
  'Mobility or recovery': {
    primaryMuscleGroups: ['Full body'],
    cardiovascularDemand: 'low',
    lowerBodyDemand: 'low',
    upperBodyDemand: 'low',
    overallDemand: 'low',
  },
  'Other sport': {
    primaryMuscleGroups: ['Full body'],
    cardiovascularDemand: 'moderate',
    lowerBodyDemand: 'moderate',
    upperBodyDemand: 'moderate',
    overallDemand: 'moderate',
  },
}

const SESSION_DEMAND_OVERRIDES: Partial<
  Record<
    ActivityCategory,
    Record<string, Partial<SessionDemandProfile>>
  >
> = {
  'Martial arts': {
    technique: {
      cardiovascularDemand: 'moderate',
      overallDemand: 'moderate',
    },
    pads: { cardiovascularDemand: 'high', overallDemand: 'high' },
    'bag work': { cardiovascularDemand: 'high', overallDemand: 'high' },
    sparring: {
      cardiovascularDemand: 'high',
      lowerBodyDemand: 'high',
      overallDemand: 'high',
    },
    conditioning: {
      cardiovascularDemand: 'high',
      lowerBodyDemand: 'high',
      overallDemand: 'high',
    },
  },
  Running: {
    easy: { overallDemand: 'moderate' },
    recovery: {
      cardiovascularDemand: 'low',
      lowerBodyDemand: 'moderate',
      overallDemand: 'low',
    },
    tempo: { overallDemand: 'high' },
    intervals: { overallDemand: 'high' },
  },
  Gym: {
    'upper body': {
      primaryMuscleGroups: ['Shoulders', 'Chest', 'Back', 'Arms'],
      lowerBodyDemand: 'low',
      upperBodyDemand: 'high',
      overallDemand: 'moderate',
    },
    push: {
      primaryMuscleGroups: ['Shoulders', 'Chest', 'Arms'],
      lowerBodyDemand: 'low',
      upperBodyDemand: 'high',
    },
    pull: {
      primaryMuscleGroups: ['Back', 'Arms', 'Grip'],
      lowerBodyDemand: 'low',
      upperBodyDemand: 'high',
    },
    'lower body': {
      primaryMuscleGroups: ['Quadriceps', 'Hamstrings', 'Glutes', 'Calves'],
      lowerBodyDemand: 'high',
      upperBodyDemand: 'low',
      overallDemand: 'high',
    },
    core: {
      primaryMuscleGroups: ['Core'],
      lowerBodyDemand: 'low',
      upperBodyDemand: 'low',
    },
    strength: { lowerBodyDemand: 'high', overallDemand: 'high' },
    power: {
      cardiovascularDemand: 'high',
      lowerBodyDemand: 'high',
      overallDemand: 'high',
    },
    'strength base': { lowerBodyDemand: 'high', overallDemand: 'high' },
    'strength circuit': {
      cardiovascularDemand: 'high',
      lowerBodyDemand: 'high',
      overallDemand: 'high',
    },
  },
  Football: {
    technical: {
      cardiovascularDemand: 'moderate',
      lowerBodyDemand: 'moderate',
      overallDemand: 'moderate',
    },
    'high running load': {
      cardiovascularDemand: 'high',
      lowerBodyDemand: 'high',
      overallDemand: 'high',
    },
    'high sprint load': {
      cardiovascularDemand: 'high',
      lowerBodyDemand: 'high',
      overallDemand: 'high',
    },
    match: {
      cardiovascularDemand: 'high',
      lowerBodyDemand: 'high',
      overallDemand: 'high',
    },
  },
}

const EXPECTED_RPE: Record<TrainingIntensity, number> = {
  Low: 3,
  Moderate: 5,
  High: 8,
}

const EXPECTED_RPE_BY_DEMAND: Record<DemandLevel, number> = {
  low: EXPECTED_RPE.Low,
  moderate: EXPECTED_RPE.Moderate,
  high: EXPECTED_RPE.High,
}

const DEMAND_WEIGHT: Record<DemandLevel, number> = {
  low: 0.2,
  moderate: 0.6,
  high: 1,
}

function normalized(value: string | undefined): string {
  return value?.trim().toLowerCase() ?? ''
}

export function getSessionTypeFromDetails(
  details: SportSpecificDetails,
): string {
  switch (details.category) {
    case 'Martial arts':
      return details.sessionType
    case 'Running':
      return details.runType
    case 'Gym':
      return details.trainingFocus
    case 'Football':
      return details.sessionType
    case 'Mobility or recovery':
      return details.activityType
    case 'Other sport':
      return details.mainPhysicalDemand
  }
}

function detailOverrideKey(details: SportSpecificDetails | undefined): string {
  if (!details) return ''
  if (details.category === 'Football' && details.physicalEmphasis) {
    return normalized(details.physicalEmphasis)
  }
  if (details.category === 'Other sport') {
    return normalized(details.mainPhysicalDemand)
  }
  return normalized(getSessionTypeFromDetails(details))
}

function otherSportProfile(
  details: SportSpecificDetails | undefined,
): Partial<SessionDemandProfile> | null {
  if (details?.category !== 'Other sport') return null

  switch (details.mainPhysicalDemand) {
    case 'Upper body':
      return {
        primaryMuscleGroups: ['Shoulders', 'Back', 'Arms'],
        lowerBodyDemand: 'low',
        upperBodyDemand: 'high',
      }
    case 'Lower body':
      return {
        primaryMuscleGroups: ['Quadriceps', 'Hamstrings', 'Glutes', 'Calves'],
        lowerBodyDemand: 'high',
        upperBodyDemand: 'low',
      }
    case 'Full body':
      return {
        primaryMuscleGroups: ['Full body'],
        lowerBodyDemand: 'high',
        upperBodyDemand: 'high',
        overallDemand: 'high',
      }
    case 'Cardio':
      return { cardiovascularDemand: 'high', overallDemand: 'high' }
    case 'Mobility':
      return {
        cardiovascularDemand: 'low',
        lowerBodyDemand: 'low',
        upperBodyDemand: 'low',
        overallDemand: 'low',
      }
  }
}

const UPPER_BODY_MUSCLE_GROUPS = new Set<MuscleGroup>([
  'Shoulders',
  'Chest',
  'Back',
  'Arms',
  'Grip',
  'Neck',
])

const LOWER_BODY_MUSCLE_GROUPS = new Set<MuscleGroup>([
  'Hips',
  'Glutes',
  'Quadriceps',
  'Hamstrings',
  'Calves',
])

function gymMuscleProfile(
  details: SportSpecificDetails | undefined,
): Partial<SessionDemandProfile> | null {
  if (details?.category !== 'Gym' || !details.mainMuscleGroups.length) {
    return null
  }

  const primaryMuscleGroups = [...new Set(details.mainMuscleGroups)]
  const includesFullBody = primaryMuscleGroups.includes('Full body')
  const includesUpperBody =
    includesFullBody ||
    primaryMuscleGroups.some((muscle) => UPPER_BODY_MUSCLE_GROUPS.has(muscle))
  const includesLowerBody =
    includesFullBody ||
    primaryMuscleGroups.some((muscle) => LOWER_BODY_MUSCLE_GROUPS.has(muscle))

  return {
    primaryMuscleGroups,
    upperBodyDemand: includesUpperBody
      ? includesLowerBody
        ? 'moderate'
        : 'high'
      : 'low',
    lowerBodyDemand: includesLowerBody
      ? includesUpperBody
        ? 'moderate'
        : 'high'
      : 'low',
  }
}

export function getSessionDemandProfile(
  category: ActivityCategory,
  sessionType?: string,
  details?: SportSpecificDetails,
): SessionDemandProfile {
  const base = ACTIVITY_DEMAND_PROFILES[category]
  const overrides = SESSION_DEMAND_OVERRIDES[category]
  const detailKey = detailOverrideKey(details)
  const override =
    overrides?.[detailKey] ?? overrides?.[normalized(sessionType)] ?? null
  const otherOverride = otherSportProfile(details)
  const gymOverride = gymMuscleProfile(details)

  return {
    ...base,
    ...override,
    ...otherOverride,
    ...gymOverride,
    primaryMuscleGroups: [
      ...(gymOverride?.primaryMuscleGroups ??
        otherOverride?.primaryMuscleGroups ??
        override?.primaryMuscleGroups ??
        base.primaryMuscleGroups),
    ],
  }
}

export function inferActivityCategory(
  sport: string,
  origin?: 'dojo' | 'athlete' | 'recommendation',
): ActivityCategory {
  const normalizedSport = normalized(sport)
  if (
    origin === 'dojo' ||
    MARTIAL_ARTS.some((martialArt) => normalized(martialArt) === normalizedSport)
  ) {
    return 'Martial arts'
  }
  if (normalizedSport.includes('run')) return 'Running'
  if (normalizedSport.includes('gym') || normalizedSport.includes('strength')) {
    return 'Gym'
  }
  if (
    normalizedSport.includes('football') ||
    normalizedSport.includes('soccer')
  ) {
    return 'Football'
  }
  if (
    normalizedSport.includes('mobility') ||
    normalizedSport.includes('recovery') ||
    normalizedSport.includes('yoga') ||
    normalizedSport.includes('stretch') ||
    normalizedSport.includes('physio')
  ) {
    return 'Mobility or recovery'
  }
  return 'Other sport'
}

function matchingOption<T extends string>(
  value: string,
  options: readonly T[],
  fallback: T,
): T {
  const normalizedValue = normalized(value)
  return (
    options.find((option) => normalized(option) === normalizedValue) ??
    options.find((option) => normalizedValue.includes(normalized(option))) ??
    fallback
  )
}

function recoveryTypeFromSessionType(
  sessionType: string,
): (typeof RECOVERY_ACTIVITY_TYPES)[number] {
  const normalizedType = normalized(sessionType)
  if (normalizedType.includes('physio') || normalizedType.includes('rehab')) {
    return 'Physiotherapy or rehab'
  }
  if (normalizedType.includes('stretch')) return 'Stretching'
  if (normalizedType.includes('yoga')) return 'Yoga'
  if (normalizedType.includes('walk') || normalizedType.includes('recovery')) {
    return 'Recovery walk'
  }
  return 'Mobility'
}

function protocolGymMuscleGroups(sessionType: string): MuscleGroup[] {
  const profile = getSessionDemandProfile('Gym', sessionType)
  if (
    profile.lowerBodyDemand === 'high' &&
    profile.upperBodyDemand !== 'high'
  ) {
    const lowerBodyGroups = profile.primaryMuscleGroups.filter((muscle) =>
      LOWER_BODY_MUSCLE_GROUPS.has(muscle),
    )
    return lowerBodyGroups.length
      ? lowerBodyGroups
      : ['Quadriceps', 'Hamstrings', 'Glutes', 'Core']
  }
  if (
    profile.upperBodyDemand === 'high' &&
    profile.lowerBodyDemand !== 'high'
  ) {
    const upperBodyGroups = profile.primaryMuscleGroups.filter((muscle) =>
      UPPER_BODY_MUSCLE_GROUPS.has(muscle),
    )
    return upperBodyGroups.length
      ? upperBodyGroups
      : ['Shoulders', 'Back', 'Arms', 'Core']
  }
  return [...profile.primaryMuscleGroups]
}

export function createProtocolSessionDetails(
  session: ProtocolSession,
  category: ActivityCategory,
): SportSpecificDetails {
  switch (category) {
    case 'Martial arts':
      return {
        category,
        sessionType: matchingOption(
          session.sessionType,
          MARTIAL_ARTS_SESSION_TYPES,
          session.source === 'dojo' ? 'Technique' : 'Mixed',
        ),
      }
    case 'Running':
      return {
        category,
        runType: matchingOption(session.sessionType, RUN_TYPES, 'Easy'),
      }
    case 'Gym':
      return {
        category,
        trainingFocus: matchingOption(
          session.sessionType,
          GYM_TRAINING_FOCUSES,
          'Full body',
        ),
        mainMuscleGroups: protocolGymMuscleGroups(session.sessionType),
      }
    case 'Football':
      return {
        category,
        sessionType: matchingOption(
          session.sessionType,
          FOOTBALL_SESSION_TYPES,
          'Training',
        ),
      }
    case 'Mobility or recovery':
      return {
        category,
        activityType: recoveryTypeFromSessionType(session.sessionType),
      }
    case 'Other sport':
      return {
        category,
        activityName: session.sport,
        mainPhysicalDemand: matchingOption(
          session.sessionType,
          OTHER_PHYSICAL_DEMANDS,
          'Full body',
        ),
      }
  }
}

function copySportSpecificDetails(
  details: SportSpecificDetails,
): SportSpecificDetails {
  return details.category === 'Gym'
    ? { ...details, mainMuscleGroups: [...details.mainMuscleGroups] }
    : { ...details }
}

export function calculateSessionLoad(
  durationMinutes: number,
  rpe: number,
  category?: ActivityCategory,
  sessionType?: string,
  details?: SportSpecificDetails,
): number {
  if (
    !Number.isFinite(durationMinutes) ||
    !Number.isFinite(rpe) ||
    durationMinutes <= 0 ||
    rpe < 1
  ) {
    return 0
  }

  const overallDemand = category
    ? getSessionDemandProfile(category, sessionType, details).overallDemand
    : null
  const effectiveRpe =
    overallDemand === 'low' ? Math.min(rpe, 3) : Math.min(rpe, 10)

  return Math.round(durationMinutes * effectiveRpe)
}

export function calculateExpectedActivityLoad(
  activity: AthleteActivityInput | AthleteActivity,
): number {
  const expectedRpe =
    activity.category === 'Mobility or recovery'
      ? Math.min(EXPECTED_RPE[activity.intensity], 3)
      : EXPECTED_RPE[activity.intensity]

  return calculateSessionLoad(
    activity.expectedDurationMinutes,
    expectedRpe,
    activity.category,
    getSessionTypeFromDetails(activity.details),
    activity.details,
  )
}

function padDatePart(value: number): string {
  return String(value).padStart(2, '0')
}

export function toLocalDate(date = new Date()): LocalDate {
  return `${date.getFullYear()}-${padDatePart(date.getMonth() + 1)}-${padDatePart(
    date.getDate(),
  )}`
}

export function isLocalDate(value: unknown): value is LocalDate {
  if (typeof value !== 'string') return false
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return false

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(year, month - 1, day, 12)
  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  )
}

export function formatLocalDate(value: string): string {
  if (!isLocalDate(value)) return value
  const [year, month, day] = value.split('-')
  return `${day}-${month}-${year.slice(-2)}`
}

export function parseDisplayDate(value: string): LocalDate | null {
  const match = /^(\d{2})-(\d{2})-(\d{2})$/.exec(value.trim())
  if (!match) return null

  const localDate = `20${match[3]}-${match[2]}-${match[1]}`
  return isLocalDate(localDate) ? localDate : null
}

function fromLocalDate(localDate: LocalDate): Date {
  if (!isLocalDate(localDate)) {
    throw new Error(`Invalid local date: ${localDate}`)
  }
  const [year, month, day] = localDate.split('-').map(Number)
  return new Date(year, month - 1, day, 12)
}

export function addLocalDays(localDate: LocalDate, days: number): LocalDate {
  const date = fromLocalDate(localDate)
  date.setDate(date.getDate() + days)
  return toLocalDate(date)
}

export function startOfLocalWeek(
  value: Date | LocalDate = new Date(),
): LocalDate {
  const date = typeof value === 'string' ? fromLocalDate(value) : new Date(value)
  date.setHours(12, 0, 0, 0)
  const mondayOffset = (date.getDay() + 6) % 7
  date.setDate(date.getDate() - mondayOffset)
  return toLocalDate(date)
}

export function localDateForWeekday(
  weekStartDate: LocalDate,
  weekday: Weekday,
): LocalDate {
  return addLocalDays(weekStartDate, WEEKDAYS.indexOf(weekday))
}

export function getLocalWeekRange(
  value: Date | LocalDate = new Date(),
): { start: LocalDate; end: LocalDate } {
  const start = startOfLocalWeek(value)
  return { start, end: addLocalDays(start, 6) }
}

export function normalizeTrainingSessionId(sessionId: string): string {
  const legacyRecommendation =
    /^complementary-(?:less|balanced|more)-(\d+)$/.exec(sessionId)
  return legacyRecommendation
    ? `complementary-recommendation-${legacyRecommendation[1]}`
    : sessionId
}

export function trainingOccurrenceKey(
  sessionId: string,
  date: LocalDate,
): string {
  return `${normalizeTrainingSessionId(sessionId)}::${date}`
}

function dailySessionId(sessionId: string, date: LocalDate): string {
  return `${sessionId}@${date}`
}

function compareDailySessions(left: DailySession, right: DailySession): number {
  const dateDifference = left.date.localeCompare(right.date)
  if (dateDifference) return dateDifference
  return (left.startTime ?? '99:99').localeCompare(right.startTime ?? '99:99')
}

export type ResolveSessionOccurrencesInput = {
  protocol: WeeklyProtocol | null
  athleteActivities: AthleteActivity[]
  trainingLogs: TrainingLog[]
  weeklyAdjustments?: WeeklyAdjustment[]
  anchorDate?: Date | LocalDate
  includeNextWeek?: boolean
}

export function resolveSessionOccurrences({
  protocol,
  athleteActivities,
  trainingLogs,
  weeklyAdjustments = [],
  anchorDate = new Date(),
  includeNextWeek = true,
}: ResolveSessionOccurrencesInput): DailySession[] {
  const weekStart = startOfLocalWeek(anchorDate)
  const weekStarts = includeNextWeek
    ? [weekStart, addLocalDays(weekStart, 7)]
    : [weekStart]
  const finalDate = addLocalDays(
    weekStart,
    includeNextWeek ? 13 : 6,
  )
  const logsBySession = new Map(
    trainingLogs.map((log) => [
      trainingOccurrenceKey(log.sessionId, log.date),
      log,
    ]),
  )
  const protocolSessions = (protocol?.sessions ?? []).flatMap((session) =>
    weekStarts.map((occurrenceWeekStart): DailySession => {
      const date = localDateForWeekday(occurrenceWeekStart, session.weekday)
      const log = logsBySession.get(trainingOccurrenceKey(session.id, date))
      const acceptedAdjustment = weeklyAdjustments.find(
        (adjustment) =>
          adjustment.status === 'accepted' &&
          normalizeTrainingSessionId(adjustment.targetSessionId) ===
            normalizeTrainingSessionId(session.id) &&
          adjustment.change.targetDate === date,
      )
      const origin = session.source === 'dojo' ? 'dojo' : 'recommendation'
      const category = inferActivityCategory(session.sport, origin)
      return {
        id: dailySessionId(session.id, date),
        sessionId: session.id,
        date,
        origin,
        category,
        sport: session.sport,
        sessionType: session.sessionType,
        details: createProtocolSessionDetails(session, category),
        startTime: session.startTime || null,
        expectedDurationMinutes:
          acceptedAdjustment?.change.toDurationMinutes ??
          session.durationMinutes,
        purpose: session.rationale,
        isCompleted: Boolean(log),
        sourceKind: 'protocol',
        ...(log ? { logId: log.id } : {}),
      }
    }),
  )
  const datedActivities = athleteActivities
    .filter(
      (activity) => activity.date >= weekStart && activity.date <= finalDate,
    )
    .map((activity): DailySession => {
      const log = logsBySession.get(
        trainingOccurrenceKey(activity.id, activity.date),
      )
      return {
        id: dailySessionId(activity.id, activity.date),
        sessionId: activity.id,
        date: activity.date,
        origin: 'athlete',
        category: activity.category,
        sport: activity.sport,
        sessionType: getSessionTypeFromDetails(activity.details),
        details: copySportSpecificDetails(activity.details),
        startTime: activity.startTime,
        expectedDurationMinutes: activity.expectedDurationMinutes,
        purpose: 'Athlete-added training that stays under your control.',
        isCompleted: Boolean(log),
        sourceKind: 'athlete-activity',
        ...(log ? { logId: log.id } : {}),
      }
    })

  return [...protocolSessions, ...datedActivities].sort(compareDailySessions)
}

export function resolveDailySessionByReference(
  sessions: DailySession[],
  sessionId: string,
  date?: LocalDate,
): DailySession | null {
  return (
    sessions.find(
      (session) =>
        session.id === sessionId ||
        (normalizeTrainingSessionId(session.sessionId) ===
          normalizeTrainingSessionId(sessionId) &&
          (date === undefined || session.date === date)),
    ) ?? null
  )
}

export function selectTodayOrNextSession(
  sessions: DailySession[],
  now = new Date(),
): DailySession | null {
  const today = toLocalDate(now)
  const sorted = [...sessions].sort(compareDailySessions)
  const todaysSessions = sorted.filter((session) => session.date === today)

  if (todaysSessions.length) {
    const currentTime = `${padDatePart(now.getHours())}:${padDatePart(
      now.getMinutes(),
    )}`
    return (
      todaysSessions.find(
        (session) =>
          !session.isCompleted &&
          (!session.startTime || session.startTime >= currentTime),
      ) ??
      todaysSessions.find((session) => !session.isCompleted) ??
      todaysSessions[todaysSessions.length - 1] ??
      null
    )
  }

  return (
    sorted.find((session) => session.date > today && !session.isCompleted) ??
    null
  )
}

export function summarizeWeeklyLoad(
  trainingLogs: TrainingLog[],
  anchorDate: Date | LocalDate = new Date(),
  athleteActivities: AthleteActivity[] = [],
  protocol: WeeklyProtocol | null = null,
  weeklyAdjustments: WeeklyAdjustment[] = [],
): WeeklyLoadSummary {
  const { start, end } = getLocalWeekRange(anchorDate)
  const asOfDate =
    typeof anchorDate === 'string' ? anchorDate : toLocalDate(anchorDate)
  const weekLogs = trainingLogs.filter(
    (log) => log.date >= start && log.date <= end,
  )
  const loggedOccurrences = new Set(
    weekLogs.map((log) => trainingOccurrenceKey(log.sessionId, log.date)),
  )
  const unloggedActivities = athleteActivities.filter(
    (activity) =>
      activity.date >= start &&
      activity.date <= end &&
      activity.date >= asOfDate &&
      !loggedOccurrences.has(
        trainingOccurrenceKey(activity.id, activity.date),
      ),
  )
  const plannedLoads = unloggedActivities.map((activity) => ({
    load: activity.expectedLoad,
    demand: getSessionDemandProfile(
      activity.category,
      getSessionTypeFromDetails(activity.details),
      activity.details,
    ),
  }))

  for (const session of protocol?.sessions ?? []) {
    const date = localDateForWeekday(start, session.weekday)
    if (date < asOfDate) continue
    if (loggedOccurrences.has(trainingOccurrenceKey(session.id, date))) {
      continue
    }

    const origin = session.source === 'dojo' ? 'dojo' : 'recommendation'
    const category = inferActivityCategory(session.sport, origin)
    const details = createProtocolSessionDetails(session, category)
    const demand = getSessionDemandProfile(
      category,
      session.sessionType,
      details,
    )
    const acceptedAdjustment = weeklyAdjustments.find(
      (adjustment) =>
        adjustment.status === 'accepted' &&
        normalizeTrainingSessionId(adjustment.targetSessionId) ===
          normalizeTrainingSessionId(session.id) &&
        adjustment.change.targetDate === date,
    )
    const durationMinutes =
      acceptedAdjustment?.change.toDurationMinutes ?? session.durationMinutes
    plannedLoads.push({
      load: calculateSessionLoad(
        durationMinutes,
        EXPECTED_RPE_BY_DEMAND[demand.overallDemand],
        category,
        session.sessionType,
        details,
      ),
      demand,
    })
  }

  const recordedLoad = weekLogs.reduce(
    (total, log) => total + log.sessionLoad,
    0,
  )
  const expectedLoad = plannedLoads.reduce(
    (total, planned) => total + planned.load,
    0,
  )
  const totalLoad = recordedLoad + expectedLoad
  const label = totalLoad < 600 ? 'Light' : totalLoad <= 1_800 ? 'Balanced' : 'High'
  const lowerBodyLoad =
    weekLogs.reduce((total, log) => {
      const demand = getSessionDemandProfile(
        log.category,
        log.sessionType,
        log.details,
      )
      return total + log.sessionLoad * DEMAND_WEIGHT[demand.lowerBodyDemand]
    }, 0) +
    plannedLoads.reduce(
      (total, planned) =>
        total + planned.load * DEMAND_WEIGHT[planned.demand.lowerBodyDemand],
      0,
    )
  const upperBodyLoad =
    weekLogs.reduce((total, log) => {
      const demand = getSessionDemandProfile(
        log.category,
        log.sessionType,
        log.details,
      )
      return total + log.sessionLoad * DEMAND_WEIGHT[demand.upperBodyDemand]
    }, 0) +
    plannedLoads.reduce(
      (total, planned) =>
        total + planned.load * DEMAND_WEIGHT[planned.demand.upperBodyDemand],
      0,
    )
  const lowerRatio = totalLoad ? lowerBodyLoad / totalLoad : 0
  const upperRatio = totalLoad ? upperBodyLoad / totalLoad : 0
  const balance =
    totalLoad >= 400 && lowerRatio >= 0.72 && lowerRatio > upperRatio
      ? 'Lower-body heavy'
      : totalLoad >= 400 && upperRatio >= 0.72 && upperRatio > lowerRatio
        ? 'Upper-body heavy'
        : label === 'High'
          ? 'High overall load'
          : 'Balanced'
  const isBalanced = balance === 'Balanced'
  const loadMessage =
    label === 'Light'
      ? 'Your recorded and planned load is light so far this week.'
      : label === 'Balanced'
        ? 'Your recorded and planned load is in a balanced range this week.'
        : 'Your recorded and planned load is high this week, so recovery deserves extra space.'
  const balanceMessage =
    balance === 'Lower-body heavy'
      ? 'Most of the work has landed on your lower body.'
      : balance === 'Upper-body heavy'
        ? 'Most of the work has landed on your upper body.'
        : balance === 'High overall load'
          ? 'The mix is broad, but the total demand is high.'
          : 'The recorded and planned work still looks balanced.'

  return {
    totalLoad,
    label,
    isBalanced,
    balance,
    loadMessage,
    balanceMessage,
  }
}

function isTired(afterSession: TrainingLog['afterSession']): boolean {
  return ['Tired', 'Very tired', 'Pain or discomfort'].includes(afterSession)
}

function isEligibleAdjustmentTarget(session: ProtocolSession): boolean {
  if (session.source === 'dojo') return false
  const category = inferActivityCategory(session.sport, 'recommendation')
  const demand = getSessionDemandProfile(category, session.sessionType)
  return (
    category !== 'Mobility or recovery' && demand.lowerBodyDemand !== 'low'
  )
}

export type CreateAdaptationProposalOptions = {
  anchorDate?: Date | LocalDate
  trainingLogs?: readonly TrainingLog[]
}

function occurrenceHasNotPassed(
  date: LocalDate,
  startTime: string,
  anchorDate: Date | LocalDate,
  today: LocalDate,
): boolean {
  if (date !== today) return date > today
  if (typeof anchorDate === 'string' || !startTime) return true

  const currentTime = `${padDatePart(anchorDate.getHours())}:${padDatePart(
    anchorDate.getMinutes(),
  )}`
  return startTime >= currentTime
}

export function createAdaptationProposal(
  log: TrainingLog,
  protocol: WeeklyProtocol | null,
  options: CreateAdaptationProposalOptions = {},
): WeeklyAdjustment | null {
  const loggedAt = new Date(log.loggedAt)
  const anchorDate =
    options.anchorDate ??
    (Number.isNaN(loggedAt.getTime()) ? new Date() : loggedAt)
  const today =
    typeof anchorDate === 'string' ? anchorDate : toLocalDate(anchorDate)
  const activeWeek = getLocalWeekRange(anchorDate)
  const completedDemand = getSessionDemandProfile(
    log.category,
    log.sessionType,
    log.details,
  )
  if (
    !protocol ||
    log.date < activeWeek.start ||
    log.date > activeWeek.end ||
    log.date > today ||
    log.rpe < 8 ||
    !isTired(log.afterSession) ||
    completedDemand.lowerBodyDemand !== 'high'
  ) {
    return null
  }

  const target = protocol.sessions
    .filter(isEligibleAdjustmentTarget)
    .map((session) => ({
      session,
      date: localDateForWeekday(activeWeek.start, session.weekday),
    }))
    .filter(
      ({ session, date }) =>
        date >= log.date &&
        !(
          normalizeTrainingSessionId(session.id) ===
            normalizeTrainingSessionId(log.sessionId) && date === log.date
        ) &&
        occurrenceHasNotPassed(date, session.startTime, anchorDate, today) &&
        !(options.trainingLogs ?? []).some(
          (existingLog) =>
            trainingOccurrenceKey(existingLog.sessionId, existingLog.date) ===
            trainingOccurrenceKey(session.id, date),
        ),
    )
    .sort((left, right) =>
      left.date === right.date
        ? left.session.startTime.localeCompare(right.session.startTime)
        : left.date.localeCompare(right.date),
    )[0]

  if (!target) return null

  const reducedDuration = Math.max(
    10,
    Math.floor((target.session.durationMinutes * 0.75) / 5) * 5,
  )
  if (reducedDuration >= target.session.durationMinutes) return null

  return {
    id: `adjustment-${log.id}-${target.session.id}-${target.date}`,
    triggerLogId: log.id,
    targetSessionId: target.session.id,
    status: 'proposed',
    summary: `Reduce the next ${target.session.sport} session`,
    reason: `${log.sport} was high effort and left you tired, so slightly reducing the next lower-body session may help you absorb the work.`,
    change: {
      kind: 'reduce-duration',
      sessionId: target.session.id,
      sport: target.session.sport,
      weekday: target.session.weekday,
      targetDate: target.date,
      fromDurationMinutes: target.session.durationMinutes,
      toDurationMinutes: reducedDuration,
    },
    createdAt: log.loggedAt,
    decidedAt: null,
  }
}
