import assert from 'node:assert/strict'
import test from 'node:test'
import {
  recommendExperiment,
  refreshRecoveryNote,
  sortDojoSessions,
} from '../src/domain.ts'
import {
  FIGHTERIUM_STORAGE_KEY,
  loadAppState,
  saveAppState,
} from '../src/storage.ts'
import {
  activateExperiment,
  confirmWeeklyProtocol,
  initializeFighter,
  replaceDojoSessions,
} from '../src/workflow.ts'

const profile = {
  name: 'Nova',
  primaryMartialArt: 'Brazilian Jiu-Jitsu',
  experienceLevel: 'Intermediate',
  stance: 'Orthodox',
  performanceFocus: 'Conditioning',
  complementaryActivities: ['Running', 'Mobility'],
}

const dojoSessions = [
  {
    id: 'saturday',
    weekday: 'Saturday',
    startTime: '10:00',
    durationMinutes: 90,
    martialArt: 'Brazilian Jiu-Jitsu',
    sessionType: 'Open mat',
  },
  {
    id: 'wednesday-late',
    weekday: 'Wednesday',
    startTime: '19:00',
    durationMinutes: 75,
    martialArt: 'Brazilian Jiu-Jitsu',
    sessionType: 'Sparring',
  },
  {
    id: 'friday',
    weekday: 'Friday',
    startTime: '18:30',
    durationMinutes: 60,
    martialArt: 'Brazilian Jiu-Jitsu',
    sessionType: 'Technique',
  },
  {
    id: 'wednesday-early',
    weekday: 'Wednesday',
    startTime: '07:00',
    durationMinutes: 45,
    martialArt: 'Brazilian Jiu-Jitsu',
    sessionType: 'Drilling',
  },
]

test('Dojo Sessions sort by weekday and then start time', () => {
  const sortedIds = sortDojoSessions(dojoSessions).map((session) => session.id)

  assert.deepEqual(sortedIds, [
    'wednesday-early',
    'wednesday-late',
    'friday',
    'saturday',
  ])
})

test('recovery guidance detects demanding days across the week boundary', () => {
  const sessions = ['Saturday', 'Sunday', 'Monday'].map((weekday, index) => ({
    id: `demanding-${index}`,
    source: 'complementary',
    weekday,
    startTime: '18:00',
    durationMinutes: 45,
    sport: 'Gym',
    sessionType: 'Strength base',
    rationale: '',
    demanding: true,
  }))
  const protocol = refreshRecoveryNote({
    dose: 'Balanced',
    sessions,
    recoveryNote: null,
    confirmedAt: null,
  })

  assert.match(protocol.recoveryNote, /three demanding days/i)
})

test('versioned state restores the fighter and confirmed protocol', () => {
  const values = new Map()
  const storage = {
    getItem(key) {
      return values.get(key) ?? null
    },
    setItem(key, value) {
      values.set(key, value)
    },
  }
  let state = initializeFighter(profile)
  state = replaceDojoSessions(state, dojoSessions)
  state = activateExperiment(state, recommendExperiment('Conditioning'))
  state = confirmWeeklyProtocol(state, '2026-08-09T12:00:00.000Z')

  assert.equal(saveAppState(state, storage), true)
  assert.ok(values.has(FIGHTERIUM_STORAGE_KEY))
  assert.deepEqual(loadAppState(storage), state)
})

test('the main activation path reaches a confirmed Lab-ready state', () => {
  const initialized = initializeFighter(profile)
  assert.equal(initialized.profile?.name, 'Nova')

  const scheduled = replaceDojoSessions(initialized, dojoSessions)
  assert.deepEqual(
    scheduled.dojoSessions.map((session) => session.weekday),
    ['Wednesday', 'Wednesday', 'Friday', 'Saturday'],
  )

  const experimenting = activateExperiment(
    scheduled,
    recommendExperiment(profile.performanceFocus),
  )
  assert.equal(experimenting.activeExperiment?.title, 'Extend your engine')
  assert.ok(
    experimenting.weeklyProtocol?.sessions.some(
      (session) => session.source === 'dojo' && session.weekday === 'Friday',
    ),
  )
  assert.ok(
    experimenting.weeklyProtocol?.sessions.some(
      (session) => session.source === 'complementary',
    ),
  )

  const confirmed = confirmWeeklyProtocol(
    experimenting,
    '2026-08-09T12:00:00.000Z',
  )
  assert.equal(
    confirmed.weeklyProtocol?.confirmedAt,
    '2026-08-09T12:00:00.000Z',
  )
})
