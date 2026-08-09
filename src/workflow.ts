import {
  createId,
  generateWeeklyProtocol,
  refreshRecoveryNote,
  sortDojoSessions,
  sortProtocolSessions,
} from './domain.ts'
import { EMPTY_STATE } from './storage.ts'
import {
  calculateExpectedActivityLoad,
  calculateSessionLoad,
  createAdaptationProposal,
  isLocalDate,
  normalizeTrainingSessionId,
  toLocalDate,
  trainingOccurrenceKey,
} from './training.ts'
import type {
  AthleteActivity,
  AthleteActivityInput,
  DojoSession,
  Experiment,
  FighterProfile,
  FighteriumState,
  ProtocolDose,
  TrainingLog,
  TrainingLogInput,
  WeeklyAdjustment,
  WeeklyProtocol,
} from './types.ts'

export function initializeFighter(profile: FighterProfile): FighteriumState {
  return { ...EMPTY_STATE, profile }
}

export function replaceDojoSessions(
  state: FighteriumState,
  dojoSessions: DojoSession[],
): FighteriumState {
  return {
    ...state,
    dojoSessions: sortDojoSessions(dojoSessions),
    activeExperiment: null,
    weeklyProtocol: null,
  }
}

export function activateExperiment(
  state: FighteriumState,
  experiment: Experiment,
  dose: ProtocolDose = 'Balanced',
): FighteriumState {
  if (
    !state.profile ||
    state.weeklyProtocol?.confirmedAt ||
    state.trainingLogs.length > 0 ||
    state.weeklyAdjustments.length > 0
  ) {
    return state
  }

  const profile = { ...state.profile, performanceFocus: experiment.focus }
  return {
    ...state,
    profile,
    activeExperiment: experiment,
    weeklyProtocol: generateWeeklyProtocol(profile, state.dojoSessions, dose),
  }
}

export function replaceWeeklyProtocol(
  state: FighteriumState,
  weeklyProtocol: WeeklyProtocol,
): FighteriumState {
  return { ...state, weeklyProtocol }
}

export function confirmWeeklyProtocol(
  state: FighteriumState,
  confirmedAt = new Date().toISOString(),
): FighteriumState {
  if (!state.weeklyProtocol) return state

  return {
    ...state,
    weeklyProtocol: { ...state.weeklyProtocol, confirmedAt },
  }
}

export function reconcileDojoSessions(
  state: FighteriumState,
  dojoSessions: DojoSession[],
): FighteriumState {
  const sortedDojoSessions = sortDojoSessions(dojoSessions)
  if (!state.profile || !state.weeklyProtocol) {
    return { ...state, dojoSessions: sortedDojoSessions }
  }

  const replacementDojoCards = generateWeeklyProtocol(
    state.profile,
    sortedDojoSessions,
    state.weeklyProtocol.dose,
  ).sessions.filter((session) => session.source === 'dojo')
  const complementaryCards = state.weeklyProtocol.sessions.filter(
    (session) => session.source === 'complementary',
  )
  const weeklyProtocol = refreshRecoveryNote({
    ...state.weeklyProtocol,
    sessions: sortProtocolSessions([
      ...replacementDojoCards,
      ...complementaryCards,
    ]),
  })

  return {
    ...state,
    dojoSessions: sortedDojoSessions,
    weeklyProtocol,
  }
}

export type CreateAthleteActivityOptions = {
  id?: string
  now?: string
}

export function createAthleteActivity(
  input: AthleteActivityInput,
  options: CreateAthleteActivityOptions = {},
): AthleteActivity {
  const now = options.now ?? new Date().toISOString()
  return {
    ...input,
    id: options.id ?? createId('activity'),
    expectedLoad: calculateExpectedActivityLoad(input),
    createdAt: now,
    updatedAt: now,
  }
}

export function addAthleteActivity(
  state: FighteriumState,
  activity: AthleteActivity,
): FighteriumState {
  if (state.athleteActivities.some((item) => item.id === activity.id)) {
    return state
  }

  return {
    ...state,
    athleteActivities: [...state.athleteActivities, activity].sort(
      (left, right) =>
        left.date.localeCompare(right.date) ||
        (left.startTime ?? '99:99').localeCompare(
          right.startTime ?? '99:99',
        ),
    ),
  }
}

export type AthleteActivityUpdates = Partial<AthleteActivityInput>

export function updateAthleteActivity(
  state: FighteriumState,
  activityId: string,
  updates: AthleteActivityUpdates,
  updatedAt = new Date().toISOString(),
): FighteriumState {
  const existing = state.athleteActivities.find(
    (activity) => activity.id === activityId,
  )
  if (!existing) return state

  const isCompleted = state.trainingLogs.some(
    (log) => log.sessionId === existing.id && log.date === existing.date,
  )
  if (isCompleted) return state

  const updated: AthleteActivity = {
    ...existing,
    ...updates,
    updatedAt,
    expectedLoad: 0,
  }
  if (updated.category !== updated.details.category) return state
  updated.expectedLoad = calculateExpectedActivityLoad(updated)

  return {
    ...state,
    athleteActivities: state.athleteActivities
      .map((activity) => (activity.id === activityId ? updated : activity))
      .sort(
        (left, right) =>
          left.date.localeCompare(right.date) ||
          (left.startTime ?? '99:99').localeCompare(
            right.startTime ?? '99:99',
          ),
      ),
  }
}

export type LogTrainingOptions = {
  id?: string
  loggedAt?: string
}

export type LogTrainingError =
  | 'duplicate-log'
  | 'invalid-date'
  | 'future-date'
  | 'invalid-duration'
  | 'invalid-rpe'
  | 'mismatched-details'

export type LogTrainingResult =
  | {
      ok: true
      state: FighteriumState
      log: TrainingLog
      adjustment: WeeklyAdjustment | null
    }
  | {
      ok: false
      state: FighteriumState
      error: LogTrainingError
    }

export function logTraining(
  state: FighteriumState,
  input: TrainingLogInput,
  options: LogTrainingOptions = {},
): LogTrainingResult {
  if (
    state.trainingLogs.some(
      (log) =>
        trainingOccurrenceKey(log.sessionId, log.date) ===
        trainingOccurrenceKey(input.sessionId, input.date),
    )
  ) {
    return { ok: false, state, error: 'duplicate-log' }
  }
  if (!isLocalDate(input.date)) {
    return { ok: false, state, error: 'invalid-date' }
  }
  const loggedAt = options.loggedAt ?? new Date().toISOString()
  const loggedAtInstant = new Date(loggedAt)
  const loggingDate = Number.isNaN(loggedAtInstant.getTime())
    ? toLocalDate()
    : toLocalDate(loggedAtInstant)
  if (input.date > loggingDate) {
    return { ok: false, state, error: 'future-date' }
  }
  if (
    !Number.isFinite(input.actualDurationMinutes) ||
    input.actualDurationMinutes <= 0
  ) {
    return { ok: false, state, error: 'invalid-duration' }
  }
  if (!Number.isInteger(input.rpe) || input.rpe < 1 || input.rpe > 10) {
    return { ok: false, state, error: 'invalid-rpe' }
  }
  if (input.details.category !== input.category) {
    return { ok: false, state, error: 'mismatched-details' }
  }

  const log: TrainingLog = {
    ...input,
    id: options.id ?? createId('log'),
    status: 'completed',
    sessionLoad: calculateSessionLoad(
      input.actualDurationMinutes,
      input.rpe,
      input.category,
      input.sessionType,
      input.details,
    ),
    loggedAt,
  }
  const adjustment = createAdaptationProposal(log, state.weeklyProtocol, {
    anchorDate: loggedAtInstant,
    trainingLogs: state.trainingLogs,
  })
  const nextState: FighteriumState = {
    ...state,
    trainingLogs: [...state.trainingLogs, log],
    weeklyAdjustments: adjustment
      ? [...state.weeklyAdjustments, adjustment]
      : state.weeklyAdjustments,
  }

  return { ok: true, state: nextState, log, adjustment }
}

export function acceptWeeklyAdjustment(
  state: FighteriumState,
  adjustmentId: string,
  decidedAt = new Date().toISOString(),
): FighteriumState {
  const adjustment = state.weeklyAdjustments.find(
    (item) => item.id === adjustmentId,
  )
  if (
    !adjustment ||
    adjustment.status !== 'proposed' ||
    !state.weeklyProtocol
  ) {
    return state
  }

  const target = state.weeklyProtocol.sessions.find(
    (session) =>
      normalizeTrainingSessionId(session.id) ===
      normalizeTrainingSessionId(adjustment.targetSessionId),
  )
  if (
    !target ||
    target.source !== 'complementary' ||
    normalizeTrainingSessionId(target.id) !==
      normalizeTrainingSessionId(adjustment.change.sessionId) ||
    target.weekday !== adjustment.change.weekday ||
    target.durationMinutes !== adjustment.change.fromDurationMinutes ||
    !adjustment.change.targetDate
  ) {
    return state
  }
  const decisionInstant = new Date(decidedAt)
  if (
    !Number.isNaN(decisionInstant.getTime()) &&
    adjustment.change.targetDate < toLocalDate(decisionInstant)
  ) {
    return state
  }

  return {
    ...state,
    weeklyAdjustments: state.weeklyAdjustments.map((item) =>
      item.id === adjustmentId
        ? { ...item, status: 'accepted', decidedAt }
        : item,
    ),
  }
}

export function declineWeeklyAdjustment(
  state: FighteriumState,
  adjustmentId: string,
  decidedAt = new Date().toISOString(),
): FighteriumState {
  const adjustment = state.weeklyAdjustments.find(
    (item) => item.id === adjustmentId,
  )
  if (!adjustment || adjustment.status !== 'proposed') return state

  return {
    ...state,
    weeklyAdjustments: state.weeklyAdjustments.map((item) =>
      item.id === adjustmentId
        ? { ...item, status: 'declined', decidedAt }
        : item,
    ),
  }
}
