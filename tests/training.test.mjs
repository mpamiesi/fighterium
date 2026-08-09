import assert from 'node:assert/strict'
import test from 'node:test'
import { generateWeeklyProtocol } from '../src/domain.ts'
import {
  ACTIVITY_DEMAND_PROFILES,
  addLocalDays,
  calculateExpectedActivityLoad,
  calculateSessionLoad,
  createAdaptationProposal,
  formatLocalDate,
  getLocalWeekRange,
  getSessionDemandProfile,
  getSessionTypeFromDetails,
  inferActivityCategory,
  isLocalDate,
  localDateForWeekday,
  parseDisplayDate,
  resolveDailySessionByReference,
  resolveSessionOccurrences,
  selectTodayOrNextSession,
  startOfLocalWeek,
  summarizeWeeklyLoad,
  toLocalDate,
} from '../src/training.ts'
import {
  FIGHTERIUM_STORAGE_KEY,
  loadAppState,
  migratePersistedState,
  saveAppState,
} from '../src/storage.ts'
import {
  acceptWeeklyAdjustment,
  addAthleteActivity,
  activateExperiment,
  createAthleteActivity,
  declineWeeklyAdjustment,
  logTraining,
  reconcileDojoSessions,
  updateAthleteActivity,
} from '../src/workflow.ts'

const MONDAY = '2026-08-03'
const THURSDAY = '2026-08-06'
const NEXT_MONDAY = '2026-08-10'
const NOW = '2026-08-03T20:30:00.000Z'

const profile = {
  name: 'Nova',
  primaryMartialArt: 'Muay Thai',
  experienceLevel: 'Intermediate',
  stance: 'Orthodox',
  performanceFocus: 'Conditioning',
  complementaryActivities: ['Running', 'Mobility'],
}

const dojoSession = {
  id: 'dojo-monday',
  weekday: 'Monday',
  startTime: '18:00',
  durationMinutes: 60,
  martialArt: 'Muay Thai',
  sessionType: 'Sparring',
}

const dojoProtocolSession = {
  id: 'protocol-dojo-monday',
  source: 'dojo',
  dojoSessionId: dojoSession.id,
  weekday: 'Monday',
  startTime: '18:00',
  durationMinutes: 60,
  sport: 'Muay Thai',
  sessionType: 'Sparring',
  rationale: 'Build composed sparring rounds while keeping technique sharp.',
  demanding: true,
}

const lowerBodyGymSession = {
  id: 'complementary-recommendation-0',
  source: 'complementary',
  weekday: 'Thursday',
  startTime: '18:00',
  durationMinutes: 60,
  sport: 'Gym',
  sessionType: 'Lower body',
  rationale: 'Build useful lower-body strength around Muay Thai.',
  demanding: true,
}

function makeState() {
  return {
    version: 2,
    profile: { ...profile, complementaryActivities: [...profile.complementaryActivities] },
    dojoSessions: [{ ...dojoSession }],
    activeExperiment: {
      id: 'experiment-conditioning',
      focus: 'Conditioning',
      title: 'Extend your engine',
      explanation: 'Build repeatable conditioning without losing sharp technique.',
    },
    weeklyProtocol: {
      dose: 'Balanced',
      sessions: [
        { ...dojoProtocolSession },
        { ...lowerBodyGymSession },
      ],
      recoveryNote: null,
      confirmedAt: '2026-08-01T09:00:00.000Z',
    },
    athleteActivities: [],
    trainingLogs: [],
    weeklyAdjustments: [],
  }
}

function makeMartialArtsLogInput(overrides = {}) {
  return {
    sessionId: dojoProtocolSession.id,
    date: MONDAY,
    origin: 'dojo',
    category: 'Martial arts',
    sport: 'Muay Thai',
    sessionType: 'Sparring',
    actualDurationMinutes: 60,
    rpe: 6,
    afterSession: 'Good',
    details: {
      category: 'Martial arts',
      sessionType: 'Sparring',
      sparringIntensity: 'Technical',
    },
    ...overrides,
  }
}

function requireSuccessfulLog(result) {
  assert.equal(result.ok, true)
  if (!result.ok) {
    throw new Error(`Expected a successful log, received ${result.error}`)
  }
  return result
}

function createMemoryStorage(initialValues = {}) {
  const values = new Map(Object.entries(initialValues))
  return {
    values,
    getItem(key) {
      return values.get(key) ?? null
    },
    setItem(key, value) {
      values.set(key, value)
    },
  }
}

test('session load is calculated deterministically from duration and RPE', () => {
  assert.equal(calculateSessionLoad(60, 8), 480)
  assert.equal(calculateSessionLoad(35, 4), 140)
  assert.equal(
    calculateSessionLoad(20, 9, 'Mobility or recovery', 'Mobility'),
    60,
  )
  assert.equal(calculateSessionLoad(0, 8), 0)
})

test('sport and session details map to explicit muscle and demand profiles', () => {
  assert.equal(inferActivityCategory('Muay Thai', 'dojo'), 'Martial arts')
  assert.deepEqual(ACTIVITY_DEMAND_PROFILES.Football.primaryMuscleGroups, [
    'Quadriceps',
    'Hamstrings',
    'Glutes',
    'Calves',
  ])

  const cases = [
    {
      profile: getSessionDemandProfile('Martial arts', 'Sparring', {
        category: 'Martial arts',
        sessionType: 'Sparring',
        sparringIntensity: 'Hard',
      }),
      expected: { cardio: 'high', lower: 'high', overall: 'high' },
    },
    {
      profile: getSessionDemandProfile('Running', 'Intervals', {
        category: 'Running',
        runType: 'Intervals',
      }),
      expected: { cardio: 'high', lower: 'high', overall: 'high' },
    },
    {
      profile: getSessionDemandProfile('Gym', 'Upper body', {
        category: 'Gym',
        trainingFocus: 'Upper body',
        mainMuscleGroups: ['Shoulders', 'Back'],
      }),
      expected: { lower: 'low', upper: 'high', overall: 'moderate' },
    },
    {
      profile: getSessionDemandProfile('Football', 'Match', {
        category: 'Football',
        sessionType: 'Match',
        physicalEmphasis: 'High sprint load',
      }),
      expected: { cardio: 'high', lower: 'high', overall: 'high' },
    },
    {
      profile: getSessionDemandProfile('Mobility or recovery', 'Mobility', {
        category: 'Mobility or recovery',
        activityType: 'Mobility',
      }),
      expected: { cardio: 'low', lower: 'low', upper: 'low', overall: 'low' },
    },
    {
      profile: getSessionDemandProfile('Other sport', 'Full body', {
        category: 'Other sport',
        activityName: 'Climbing',
        mainPhysicalDemand: 'Full body',
      }),
      expected: { lower: 'high', upper: 'high', overall: 'high' },
    },
  ]

  for (const item of cases) {
    const actual = {
      cardio: item.profile.cardiovascularDemand,
      lower: item.profile.lowerBodyDemand,
      upper: item.profile.upperBodyDemand,
      overall: item.profile.overallDemand,
    }
    for (const [key, value] of Object.entries(item.expected)) {
      assert.equal(actual[key], value)
    }
  }
})

test('sport subtypes and editable gym muscles affect load and demand', () => {
  const recoveryRun = {
    category: 'Running',
    sport: 'Running',
    date: MONDAY,
    startTime: null,
    expectedDurationMinutes: 30,
    intensity: 'High',
    details: {
      category: 'Running',
      runType: 'Recovery',
    },
  }
  assert.equal(calculateExpectedActivityLoad(recoveryRun), 90)
  assert.equal(
    calculateSessionLoad(30, 8, 'Other sport', 'Mobility', {
      category: 'Other sport',
      activityName: 'Animal flow',
      mainPhysicalDemand: 'Mobility',
    }),
    90,
  )

  const upperBodyGym = getSessionDemandProfile('Gym', 'Full body', {
    category: 'Gym',
    trainingFocus: 'Full body',
    mainMuscleGroups: ['Shoulders', 'Chest'],
  })
  assert.deepEqual(upperBodyGym.primaryMuscleGroups, ['Shoulders', 'Chest'])
  assert.equal(upperBodyGym.upperBodyDemand, 'high')
  assert.equal(upperBodyGym.lowerBodyDemand, 'low')
})

test('equal full-body demand is not mislabeled as lower-body heavy', () => {
  const fullBodyLog = {
    id: 'log-full-body',
    sessionId: 'activity-climbing',
    date: MONDAY,
    origin: 'athlete',
    category: 'Other sport',
    sport: 'Climbing',
    sessionType: 'Full body',
    actualDurationMinutes: 60,
    rpe: 8,
    afterSession: 'Good',
    details: {
      category: 'Other sport',
      activityName: 'Climbing',
      mainPhysicalDemand: 'Full body',
    },
    status: 'completed',
    sessionLoad: 480,
    loggedAt: NOW,
  }

  assert.equal(summarizeWeeklyLoad([fullBodyLog], MONDAY).balance, 'Balanced')
})

test('other sport keeps its activity name separate from its useful type', () => {
  const details = {
    category: 'Other sport',
    activityName: 'Climbing',
    mainPhysicalDemand: 'Upper body',
  }

  assert.equal(getSessionTypeFromDetails(details), 'Upper body')
})

test('local date helpers keep week and occurrence identity in local calendar time', () => {
  assert.equal(toLocalDate(new Date(2026, 7, 9, 23, 45)), '2026-08-09')
  assert.equal(isLocalDate('2026-02-29'), false)
  assert.equal(isLocalDate('2028-02-29'), true)
  assert.equal(startOfLocalWeek('2026-08-09'), MONDAY)
  assert.equal(localDateForWeekday(MONDAY, 'Thursday'), THURSDAY)
  assert.deepEqual(getLocalWeekRange('2026-08-09'), {
    start: MONDAY,
    end: '2026-08-09',
  })
  assert.equal(addLocalDays('2026-08-31', 1), '2026-09-01')
})

test('display dates use DD-MM-YY without changing local date storage', () => {
  assert.equal(formatLocalDate('2026-08-09'), '09-08-26')
  assert.equal(formatLocalDate('2028-02-29'), '29-02-28')
  assert.equal(parseDisplayDate('09-08-26'), '2026-08-09')
  assert.equal(parseDisplayDate('29-02-28'), '2028-02-29')
  assert.equal(parseDisplayDate('29-02-27'), null)
  assert.equal(parseDisplayDate('2026-08-09'), null)
})

test('logging a planned session completes only its dated occurrence', () => {
  const state = makeState()
  const originalDojoSessions = structuredClone(state.dojoSessions)
  const originalDojoCard = structuredClone(state.weeklyProtocol.sessions[0])
  const result = requireSuccessfulLog(
    logTraining(state, makeMartialArtsLogInput(), {
      id: 'log-planned',
      loggedAt: NOW,
    }),
  )

  assert.equal(result.state.trainingLogs.length, 1)
  assert.deepEqual(result.log, {
    ...makeMartialArtsLogInput(),
    id: 'log-planned',
    status: 'completed',
    sessionLoad: 360,
    loggedAt: NOW,
  })
  assert.deepEqual(result.state.dojoSessions, originalDojoSessions)
  assert.deepEqual(result.state.weeklyProtocol.sessions[0], originalDojoCard)

  const occurrences = resolveSessionOccurrences({
    protocol: result.state.weeklyProtocol,
    athleteActivities: result.state.athleteActivities,
    trainingLogs: result.state.trainingLogs,
    anchorDate: MONDAY,
    includeNextWeek: true,
  })
  const completed = resolveDailySessionByReference(
    occurrences,
    dojoProtocolSession.id,
    MONDAY,
  )
  const nextWeek = resolveDailySessionByReference(
    occurrences,
    dojoProtocolSession.id,
    NEXT_MONDAY,
  )

  assert.equal(completed?.isCompleted, true)
  assert.equal(completed?.logId, 'log-planned')
  assert.equal(nextWeek?.isCompleted, false)
  assert.equal(
    selectTodayOrNextSession(
      occurrences,
      new Date(2026, 7, 3, 12, 0, 0),
    )?.date,
    MONDAY,
  )
})

test('resolved sessions preserve planned sport details for Quick Log', () => {
  const state = makeState()
  state.weeklyProtocol.sessions[0].sessionType = 'Open mat'
  const otherActivity = createAthleteActivity(
    {
      category: 'Other sport',
      sport: 'Rowing',
      date: THURSDAY,
      startTime: null,
      expectedDurationMinutes: 30,
      intensity: 'High',
      details: {
        category: 'Other sport',
        activityName: 'Rowing',
        mainPhysicalDemand: 'Cardio',
      },
    },
    { id: 'activity-rowing', now: NOW },
  )
  const occurrences = resolveSessionOccurrences({
    protocol: state.weeklyProtocol,
    athleteActivities: [otherActivity],
    trainingLogs: [],
    anchorDate: MONDAY,
    includeNextWeek: false,
  })

  assert.equal(
    resolveDailySessionByReference(
      occurrences,
      dojoProtocolSession.id,
      MONDAY,
    )?.details.sessionType,
    'Open mat',
  )
  assert.deepEqual(
    resolveDailySessionByReference(
      occurrences,
      otherActivity.id,
      THURSDAY,
    )?.details,
    otherActivity.details,
  )
})

test('recommendation IDs remain stable when training support changes', () => {
  const less = generateWeeklyProtocol(profile, [dojoSession], 'Less')
  const balanced = generateWeeklyProtocol(profile, [dojoSession], 'Balanced')
  const more = generateWeeklyProtocol(profile, [dojoSession], 'More')
  const recommendationIds = (protocol) =>
    protocol.sessions
      .filter((session) => session.source === 'complementary')
      .map((session) => session.id)

  assert.deepEqual(recommendationIds(less), ['complementary-recommendation-0'])
  assert.deepEqual(recommendationIds(balanced), [
    'complementary-recommendation-0',
    'complementary-recommendation-1',
  ])
  assert.deepEqual(recommendationIds(more), [
    'complementary-recommendation-0',
    'complementary-recommendation-1',
    'complementary-recommendation-2',
  ])

  const recommendation = more.sessions.find(
    (session) => session.id === 'complementary-recommendation-0',
  )
  assert.ok(recommendation)
  const date = localDateForWeekday(MONDAY, recommendation.weekday)
  const initialOccurrence = resolveDailySessionByReference(
    resolveSessionOccurrences({
      protocol: more,
      athleteActivities: [],
      trainingLogs: [],
      anchorDate: MONDAY,
      includeNextWeek: false,
    }),
    recommendation.id,
    date,
  )
  assert.ok(initialOccurrence)
  const legacyLog = {
    id: 'log-legacy-dose',
    sessionId: 'complementary-balanced-0',
    date,
    origin: 'recommendation',
    category: initialOccurrence.category,
    sport: initialOccurrence.sport,
    sessionType: initialOccurrence.sessionType,
    actualDurationMinutes: initialOccurrence.expectedDurationMinutes,
    rpe: 5,
    afterSession: 'Good',
    details: initialOccurrence.details,
    status: 'completed',
    sessionLoad: initialOccurrence.expectedDurationMinutes * 5,
    loggedAt: `${date}T12:00:00.000Z`,
  }
  const completedOccurrence = resolveDailySessionByReference(
    resolveSessionOccurrences({
      protocol: more,
      athleteActivities: [],
      trainingLogs: [legacyLog],
      anchorDate: MONDAY,
      includeNextWeek: false,
    }),
    recommendation.id,
    date,
  )
  assert.equal(completedOccurrence?.isCompleted, true)

  const duplicate = logTraining(
    { ...makeState(), weeklyProtocol: more, trainingLogs: [legacyLog] },
    {
      sessionId: recommendation.id,
      date,
      origin: 'recommendation',
      category: initialOccurrence.category,
      sport: initialOccurrence.sport,
      sessionType: initialOccurrence.sessionType,
      actualDurationMinutes: initialOccurrence.expectedDurationMinutes,
      rpe: 6,
      afterSession: 'Good',
      details: initialOccurrence.details,
    },
    { id: 'log-duplicate-dose', loggedAt: `${date}T13:00:00.000Z` },
  )
  assert.equal(duplicate.ok, false)
  if (duplicate.ok) throw new Error('Expected legacy dose log to deduplicate')
  assert.equal(duplicate.error, 'duplicate-log')
})

test('a confirmed daily plan cannot be replaced by a different experiment', () => {
  const state = makeState()
  const replacement = {
    id: 'experiment-recovery',
    focus: 'Recovery',
    title: 'Freshen up',
    explanation: 'Create more room for recovery.',
  }

  assert.strictEqual(activateExperiment(state, replacement), state)
})

test('an athlete-added activity is included in the week and can be logged', () => {
  const input = {
    category: 'Football',
    sport: 'Football',
    date: '2026-08-05',
    startTime: null,
    expectedDurationMinutes: 75,
    intensity: 'High',
    details: {
      category: 'Football',
      sessionType: 'Match',
      physicalEmphasis: 'High sprint load',
    },
  }
  const activity = createAthleteActivity(input, {
    id: 'activity-football',
    now: NOW,
  })
  assert.equal(activity.expectedLoad, calculateExpectedActivityLoad(input))
  assert.equal(activity.expectedLoad, 600)

  const added = addAthleteActivity(makeState(), activity)
  const updated = updateAthleteActivity(
    added,
    activity.id,
    { expectedDurationMinutes: 90 },
    '2026-08-03T20:45:00.000Z',
  )
  assert.equal(updated.athleteActivities[0].expectedLoad, 720)
  const plannedSummary = summarizeWeeklyLoad(
    updated.trainingLogs,
    MONDAY,
    updated.athleteActivities,
  )
  assert.equal(plannedSummary.totalLoad, 720)
  assert.equal(plannedSummary.balance, 'Lower-body heavy')

  const beforeLog = resolveSessionOccurrences({
    protocol: updated.weeklyProtocol,
    athleteActivities: updated.athleteActivities,
    trainingLogs: [],
    anchorDate: MONDAY,
    includeNextWeek: false,
  })
  const scheduledActivity = resolveDailySessionByReference(
    beforeLog,
    activity.id,
    activity.date,
  )
  assert.equal(scheduledActivity?.origin, 'athlete')
  assert.equal(scheduledActivity?.isCompleted, false)

  const result = requireSuccessfulLog(
    logTraining(
      updated,
      {
        sessionId: activity.id,
        date: activity.date,
        origin: 'athlete',
        category: 'Football',
        sport: 'Football',
        sessionType: 'Match',
        actualDurationMinutes: 75,
        rpe: 7,
        afterSession: 'Good',
        details: input.details,
      },
      { id: 'log-football', loggedAt: '2026-08-05T20:30:00.000Z' },
    ),
  )
  const afterLog = resolveSessionOccurrences({
    protocol: result.state.weeklyProtocol,
    athleteActivities: result.state.athleteActivities,
    trainingLogs: result.state.trainingLogs,
    anchorDate: MONDAY,
    includeNextWeek: false,
  })

  assert.equal(result.log.sessionId, activity.id)
  assert.equal(result.log.origin, 'athlete')
  assert.equal(
    resolveDailySessionByReference(afterLog, activity.id, activity.date)
      ?.isCompleted,
    true,
  )
})

test('duplicate logs are rejected for one occurrence but not a later week', () => {
  const first = requireSuccessfulLog(
    logTraining(makeState(), makeMartialArtsLogInput(), {
      id: 'log-first',
      loggedAt: NOW,
    }),
  )
  const duplicate = logTraining(
    first.state,
    makeMartialArtsLogInput({ rpe: 7 }),
    { id: 'log-duplicate', loggedAt: NOW },
  )

  assert.equal(duplicate.ok, false)
  if (duplicate.ok) throw new Error('Expected the duplicate log to be rejected')
  assert.equal(duplicate.error, 'duplicate-log')
  assert.strictEqual(duplicate.state, first.state)
  assert.equal(duplicate.state.trainingLogs.length, 1)

  const nextOccurrence = requireSuccessfulLog(
    logTraining(
      first.state,
      makeMartialArtsLogInput({ date: NEXT_MONDAY }),
      { id: 'log-next-week', loggedAt: '2026-08-10T20:30:00.000Z' },
    ),
  )
  assert.equal(nextOccurrence.state.trainingLogs.length, 2)
})

test('future logs are rejected and back-logged weeks do not change this week', () => {
  const future = logTraining(
    makeState(),
    makeMartialArtsLogInput({ date: THURSDAY }),
    { id: 'log-future', loggedAt: NOW },
  )
  assert.equal(future.ok, false)
  if (future.ok) throw new Error('Expected the future log to be rejected')
  assert.equal(future.error, 'future-date')

  const historical = requireSuccessfulLog(
    logTraining(
      makeState(),
      makeMartialArtsLogInput({
        date: '2026-07-27',
        rpe: 9,
        afterSession: 'Very tired',
      }),
      { id: 'log-historical', loggedAt: NOW },
    ),
  )
  assert.equal(historical.adjustment, null)
})

test('Quick Logs and their related daily state persist and restore', () => {
  const activity = createAthleteActivity(
    {
      category: 'Mobility or recovery',
      sport: 'Yoga',
      date: THURSDAY,
      startTime: null,
      expectedDurationMinutes: 25,
      intensity: 'Low',
      details: {
        category: 'Mobility or recovery',
        activityType: 'Yoga',
      },
    },
    { id: 'activity-yoga', now: NOW },
  )
  const withActivity = addAthleteActivity(makeState(), activity)
  const logged = requireSuccessfulLog(
    logTraining(
      withActivity,
      makeMartialArtsLogInput({
        rpe: 8,
        afterSession: 'Pain or discomfort',
        discomfort: {
          bodyArea: 'Left knee',
          note: 'Mild discomfort after the final round.',
        },
      }),
      { id: 'log-persisted', loggedAt: NOW },
    ),
  )
  const storage = createMemoryStorage()

  assert.equal(saveAppState(logged.state, storage), true)
  assert.ok(storage.values.has(FIGHTERIUM_STORAGE_KEY))
  assert.deepEqual(loadAppState(storage), logged.state)
  assert.equal(loadAppState(storage).trainingLogs[0].date, MONDAY)
  assert.equal(loadAppState(storage).weeklyAdjustments[0].status, 'proposed')
})

test('persistence rejects impossible activity and log calendar dates', () => {
  const activity = createAthleteActivity(
    {
      category: 'Running',
      sport: 'Running',
      date: MONDAY,
      startTime: null,
      expectedDurationMinutes: 30,
      intensity: 'Moderate',
      details: { category: 'Running', runType: 'Easy' },
    },
    { id: 'activity-invalid-date', now: NOW },
  )
  const invalidActivityState = {
    ...makeState(),
    athleteActivities: [{ ...activity, date: '2026-99-99' }],
  }
  assert.equal(migratePersistedState(invalidActivityState), null)

  const logged = requireSuccessfulLog(
    logTraining(makeState(), makeMartialArtsLogInput(), {
      id: 'log-invalid-date',
      loggedAt: NOW,
    }),
  )
  const invalidLogState = {
    ...logged.state,
    trainingLogs: [{ ...logged.log, date: '2026-02-30' }],
  }
  assert.equal(migratePersistedState(invalidLogState), null)
})

test('version 2 migration normalizes legacy dose-qualified recommendation IDs', () => {
  const legacy = makeState()
  const legacyRecommendationId = 'complementary-balanced-0'
  legacy.weeklyProtocol.sessions = legacy.weeklyProtocol.sessions.map(
    (session) =>
      session.source === 'complementary'
        ? { ...session, id: legacyRecommendationId }
        : session,
  )
  legacy.trainingLogs = [
    {
      ...makeMartialArtsLogInput({
        sessionId: legacyRecommendationId,
        origin: 'recommendation',
        category: 'Gym',
        sport: 'Gym',
        sessionType: 'Lower body',
        details: {
          category: 'Gym',
          trainingFocus: 'Lower body',
          mainMuscleGroups: ['Quadriceps'],
        },
      }),
      id: 'log-legacy-recommendation',
      status: 'completed',
      sessionLoad: 360,
      loggedAt: NOW,
    },
  ]
  legacy.weeklyAdjustments = [
    {
      id: 'adjustment-legacy',
      triggerLogId: 'log-legacy-recommendation',
      targetSessionId: legacyRecommendationId,
      status: 'declined',
      summary: 'Legacy adjustment',
      reason: 'Legacy data remains linked.',
      change: {
        kind: 'reduce-duration',
        sessionId: legacyRecommendationId,
        sport: 'Gym',
        weekday: 'Thursday',
        targetDate: THURSDAY,
        fromDurationMinutes: 60,
        toDurationMinutes: 45,
      },
      createdAt: NOW,
      decidedAt: NOW,
    },
  ]

  const migrated = migratePersistedState(legacy)
  assert.ok(migrated)
  assert.equal(
    migrated.weeklyProtocol.sessions.find(
      (session) => session.source === 'complementary',
    )?.id,
    'complementary-recommendation-0',
  )
  assert.equal(
    migrated.trainingLogs[0].sessionId,
    'complementary-recommendation-0',
  )
  assert.equal(
    migrated.weeklyAdjustments[0].targetSessionId,
    'complementary-recommendation-0',
  )
  assert.equal(
    migrated.weeklyAdjustments[0].change.sessionId,
    'complementary-recommendation-0',
  )
})

test('version 2 migration scopes previously accepted recurring adjustments', () => {
  const logged = requireSuccessfulLog(
    logTraining(
      makeState(),
      makeMartialArtsLogInput({ rpe: 8, afterSession: 'Very tired' }),
      { id: 'log-legacy-accepted', loggedAt: NOW },
    ),
  )
  const legacy = structuredClone(logged.state)
  const legacyRecommendationId = 'complementary-balanced-0'
  legacy.weeklyProtocol.sessions = legacy.weeklyProtocol.sessions.map(
    (session) =>
      session.source === 'complementary'
        ? {
            ...session,
            id: legacyRecommendationId,
            durationMinutes: 45,
          }
        : session,
  )
  legacy.weeklyAdjustments[0].status = 'accepted'
  legacy.weeklyAdjustments[0].decidedAt = NOW
  legacy.weeklyAdjustments[0].targetSessionId = legacyRecommendationId
  legacy.weeklyAdjustments[0].change.sessionId = legacyRecommendationId
  delete legacy.weeklyAdjustments[0].change.targetDate

  const migrated = migratePersistedState(legacy)
  assert.ok(migrated)
  assert.equal(
    migrated.weeklyProtocol.sessions.find(
      (session) => session.source === 'complementary',
    )?.durationMinutes,
    60,
  )
  assert.equal(migrated.weeklyAdjustments[0].change.targetDate, THURSDAY)

  const occurrences = resolveSessionOccurrences({
    protocol: migrated.weeklyProtocol,
    athleteActivities: [],
    trainingLogs: migrated.trainingLogs,
    weeklyAdjustments: migrated.weeklyAdjustments,
    anchorDate: MONDAY,
    includeNextWeek: true,
  })
  assert.equal(
    resolveDailySessionByReference(
      occurrences,
      'complementary-recommendation-0',
      THURSDAY,
    )?.expectedDurationMinutes,
    45,
  )
  assert.equal(
    resolveDailySessionByReference(
      occurrences,
      'complementary-recommendation-0',
      addLocalDays(THURSDAY, 7),
    )?.expectedDurationMinutes,
    60,
  )
})

test('version 1 activation state migrates without losing existing data', () => {
  const current = makeState()
  const previous = {
    version: 1,
    profile: current.profile,
    dojoSessions: current.dojoSessions,
    activeExperiment: current.activeExperiment,
    weeklyProtocol: current.weeklyProtocol,
  }
  const migrated = migratePersistedState(previous)

  assert.ok(migrated)
  assert.equal(migrated.version, 2)
  assert.deepEqual(migrated.profile, previous.profile)
  assert.deepEqual(migrated.dojoSessions, previous.dojoSessions)
  assert.deepEqual(migrated.activeExperiment, previous.activeExperiment)
  assert.deepEqual(migrated.weeklyProtocol, previous.weeklyProtocol)
  assert.deepEqual(migrated.athleteActivities, [])
  assert.deepEqual(migrated.trainingLogs, [])
  assert.deepEqual(migrated.weeklyAdjustments, [])

  const storage = createMemoryStorage({
    [FIGHTERIUM_STORAGE_KEY]: JSON.stringify(previous),
  })
  assert.deepEqual(loadAppState(storage), migrated)
})

test('high-RPE tired lower-body work proposes an explicit optional adjustment', () => {
  const state = makeState()
  const protocolBefore = structuredClone(state.weeklyProtocol)
  const result = requireSuccessfulLog(
    logTraining(
      state,
      makeMartialArtsLogInput({ rpe: 8, afterSession: 'Tired' }),
      { id: 'log-demanding', loggedAt: NOW },
    ),
  )
  const proposal = createAdaptationProposal(result.log, state.weeklyProtocol)

  assert.deepEqual(proposal, result.adjustment)
  assert.equal(proposal?.targetSessionId, lowerBodyGymSession.id)
  assert.equal(proposal?.status, 'proposed')
  assert.deepEqual(proposal?.change, {
    kind: 'reduce-duration',
    sessionId: lowerBodyGymSession.id,
    sport: 'Gym',
    weekday: 'Thursday',
    targetDate: THURSDAY,
    fromDurationMinutes: 60,
    toDurationMinutes: 45,
  })
  assert.match(proposal?.reason ?? '', /high effort.*tired.*lower-body/i)
  assert.deepEqual(state.weeklyProtocol, protocolBefore)
  assert.notEqual(proposal?.targetSessionId, dojoProtocolSession.id)

  const summary = summarizeWeeklyLoad(result.state.trainingLogs, MONDAY)
  assert.equal(summary.totalLoad, 480)
  assert.equal(summary.balance, 'Lower-body heavy')

  const completeWeekSummary = summarizeWeeklyLoad(
    result.state.trainingLogs,
    MONDAY,
    result.state.athleteActivities,
    result.state.weeklyProtocol,
  )
  assert.equal(completeWeekSummary.totalLoad, 960)
})

test('accepting applies only the proposed change while declining keeps the week', () => {
  const logged = requireSuccessfulLog(
    logTraining(
      makeState(),
      makeMartialArtsLogInput({ rpe: 8, afterSession: 'Very tired' }),
      { id: 'log-decision', loggedAt: NOW },
    ),
  )
  assert.ok(logged.adjustment)
  const protocolBefore = structuredClone(logged.state.weeklyProtocol)
  const dojoBefore = structuredClone(logged.state.dojoSessions)

  const accepted = acceptWeeklyAdjustment(
    logged.state,
    logged.adjustment.id,
    '2026-08-03T21:00:00.000Z',
  )
  assert.deepEqual(accepted.weeklyProtocol, protocolBefore)
  assert.equal(accepted.weeklyAdjustments[0].status, 'accepted')
  assert.equal(
    accepted.weeklyAdjustments[0].decidedAt,
    '2026-08-03T21:00:00.000Z',
  )
  assert.deepEqual(accepted.dojoSessions, dojoBefore)
  assert.deepEqual(
    accepted.weeklyProtocol.sessions.find(
      (session) => session.id === dojoProtocolSession.id,
    ),
    protocolBefore.sessions.find(
      (session) => session.id === dojoProtocolSession.id,
    ),
  )
  assert.deepEqual(accepted.trainingLogs, logged.state.trainingLogs)

  const acceptedOccurrences = resolveSessionOccurrences({
    protocol: accepted.weeklyProtocol,
    athleteActivities: accepted.athleteActivities,
    trainingLogs: accepted.trainingLogs,
    weeklyAdjustments: accepted.weeklyAdjustments,
    anchorDate: MONDAY,
    includeNextWeek: true,
  })
  assert.equal(
    resolveDailySessionByReference(
      acceptedOccurrences,
      lowerBodyGymSession.id,
      THURSDAY,
    )?.expectedDurationMinutes,
    45,
  )
  assert.equal(
    resolveDailySessionByReference(
      acceptedOccurrences,
      lowerBodyGymSession.id,
      addLocalDays(THURSDAY, 7),
    )?.expectedDurationMinutes,
    60,
  )

  const declined = declineWeeklyAdjustment(
    logged.state,
    logged.adjustment.id,
    '2026-08-03T21:05:00.000Z',
  )
  assert.deepEqual(declined.weeklyProtocol, protocolBefore)
  assert.equal(declined.weeklyAdjustments[0].status, 'declined')
  assert.equal(
    declined.weeklyAdjustments[0].decidedAt,
    '2026-08-03T21:05:00.000Z',
  )
  assert.deepEqual(declined.dojoSessions, dojoBefore)
  assert.deepEqual(declined.trainingLogs, logged.state.trainingLogs)
})

test('reconciling edited Dojo Sessions preserves completed logs and supporting work', () => {
  const logged = requireSuccessfulLog(
    logTraining(makeState(), makeMartialArtsLogInput(), {
      id: 'log-before-dojo-edit',
      loggedAt: NOW,
    }),
  )
  const supportingBefore = structuredClone(
    logged.state.weeklyProtocol.sessions.find(
      (session) => session.id === lowerBodyGymSession.id,
    ),
  )
  const reconciled = reconcileDojoSessions(logged.state, [
    {
      ...dojoSession,
      durationMinutes: 75,
      sessionType: 'Technique',
    },
  ])

  assert.equal(reconciled.dojoSessions[0].durationMinutes, 75)
  assert.equal(
    reconciled.weeklyProtocol.sessions.find(
      (session) => session.id === dojoProtocolSession.id,
    )?.durationMinutes,
    75,
  )
  assert.deepEqual(
    reconciled.weeklyProtocol.sessions.find(
      (session) => session.id === lowerBodyGymSession.id,
    ),
    supportingBefore,
  )
  assert.deepEqual(reconciled.trainingLogs, logged.state.trainingLogs)
})
