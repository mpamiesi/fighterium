import {
  PERFORMANCE_FOCUSES,
  WEEKDAYS,
  type DojoSession,
  type Experiment,
  type FighterProfile,
  type PerformanceFocus,
  type ProtocolDose,
  type ProtocolSession,
  type Weekday,
  type WeeklyProtocol,
} from './types.ts'

const focusCopy: Record<
  PerformanceFocus,
  Pick<Experiment, 'title' | 'explanation'>
> = {
  Strength: {
    title: 'Build usable strength',
    explanation:
      'Add focused strength work that supports your martial art without stealing quality from Dojo Sessions.',
  },
  Conditioning: {
    title: 'Extend your engine',
    explanation:
      'Build repeatable conditioning so you can keep your technique sharp later in each session.',
  },
  Mobility: {
    title: 'Create room to move',
    explanation:
      'Use short mobility sessions to make your positions more comfortable and resilient.',
  },
  Recovery: {
    title: 'Recover to perform',
    explanation:
      'Treat recovery as training so your body is ready for the next demanding session.',
  },
  Speed: {
    title: 'Move with intent',
    explanation:
      'Add low-fatigue speed practice to make your reactions and movement more decisive.',
  },
}

const muscleGroups: Record<string, string> = {
  'Brazilian Jiu-Jitsu': 'hips, posterior chain, and grip',
  Boxing: 'shoulders, trunk, and calves',
  'Muay Thai': 'hips, trunk, and lower legs',
  MMA: 'hips, shoulders, and posterior chain',
  Wrestling: 'posterior chain, neck, and grip',
  Judo: 'hips, posterior chain, and grip',
  Karate: 'hips, trunk, and calves',
  Taekwondo: 'hips, trunk, and hamstrings',
}

const candidateDays: Weekday[] = [
  'Tuesday',
  'Thursday',
  'Sunday',
  'Monday',
  'Saturday',
  'Wednesday',
  'Friday',
]

const defaultTimes: Record<string, string> = {
  Gym: '18:00',
  Running: '07:30',
  Mobility: '20:00',
  Recovery: '19:30',
  Speed: '17:30',
}

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}-${crypto.randomUUID()}`
  }

  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export function sortDojoSessions(sessions: DojoSession[]): DojoSession[] {
  return [...sessions].sort((left, right) => {
    const dayDifference =
      WEEKDAYS.indexOf(left.weekday) - WEEKDAYS.indexOf(right.weekday)

    return dayDifference || left.startTime.localeCompare(right.startTime)
  })
}

export function sortProtocolSessions(
  sessions: ProtocolSession[],
): ProtocolSession[] {
  return [...sessions].sort((left, right) => {
    const dayDifference =
      WEEKDAYS.indexOf(left.weekday) - WEEKDAYS.indexOf(right.weekday)

    return dayDifference || left.startTime.localeCompare(right.startTime)
  })
}

export function recommendExperiment(
  focus: PerformanceFocus,
): Experiment {
  return {
    id: `experiment-${focus.toLowerCase()}`,
    focus,
    ...focusCopy[focus],
  }
}

export function getExperimentOptions(): Experiment[] {
  return PERFORMANCE_FOCUSES.map(recommendExperiment)
}

function complementaryBlueprints(profile: FighterProfile) {
  const hasActivity = (activity: string) =>
    profile.complementaryActivities.includes(
      activity as FighterProfile['complementaryActivities'][number],
    )
  const focus = profile.performanceFocus
  const primarySport =
    focus === 'Conditioning'
      ? hasActivity('Running')
        ? 'Running'
        : 'Gym'
      : focus === 'Mobility'
        ? 'Mobility'
        : focus === 'Recovery'
          ? 'Recovery'
          : focus === 'Speed'
            ? 'Speed'
            : 'Gym'
  const primaryType: Record<string, string> = {
    Gym: focus === 'Conditioning' ? 'Strength circuit' : 'Strength base',
    Running: 'Easy aerobic run',
    Mobility: 'Mobility flow',
    Recovery: 'Recovery reset',
    Speed: 'Footwork and reaction',
  }
  const muscles = muscleGroups[profile.primaryMartialArt]

  return [
    {
      sport: primarySport,
      sessionType: primaryType[primarySport],
      durationMinutes: focus === 'Recovery' ? 25 : 45,
      rationale: `Supports ${focus.toLowerCase()} for ${profile.primaryMartialArt}, with attention to your ${muscles}.`,
      demanding: !['Mobility', 'Recovery'].includes(primarySport),
    },
    {
      sport: hasActivity('Mobility') ? 'Mobility' : 'Recovery',
      sessionType: hasActivity('Mobility') ? 'Mobility flow' : 'Recovery reset',
      durationMinutes: 25,
      rationale: `Gives your ${muscles} space to recover before the next Dojo Session.`,
      demanding: false,
    },
    {
      sport: hasActivity('Running') ? 'Running' : 'Gym',
      sessionType: hasActivity('Running')
        ? 'Easy aerobic run'
        : 'Light durability circuit',
      durationMinutes: 35,
      rationale: `Adds a controlled aerobic base while keeping recovery for ${profile.primaryMartialArt} in view.`,
      demanding: true,
    },
  ]
}

function getRecoveryNote(sessions: ProtocolSession[]): string | null {
  const demandingDays = new Set(
    sessions
      .filter((session) => session.demanding)
      .map((session) => WEEKDAYS.indexOf(session.weekday)),
  )
  let consecutive = 0

  for (let index = 0; index < WEEKDAYS.length * 2; index += 1) {
    const weekdayIndex = index % WEEKDAYS.length
    consecutive = demandingDays.has(weekdayIndex) ? consecutive + 1 : 0
    if (consecutive >= 3) {
      return 'You have three demanding days together. A short recovery reset afterward may help you absorb the work and reduce injury risk.'
    }
  }

  return null
}

export function refreshRecoveryNote(
  protocol: WeeklyProtocol,
): WeeklyProtocol {
  return {
    ...protocol,
    recoveryNote: getRecoveryNote(protocol.sessions),
  }
}

export function generateWeeklyProtocol(
  profile: FighterProfile,
  dojoSessions: DojoSession[],
  dose: ProtocolDose = 'Balanced',
): WeeklyProtocol {
  const dojoProtocolSessions: ProtocolSession[] = dojoSessions.map(
    (session) => ({
      id: `protocol-${session.id}`,
      source: 'dojo',
      dojoSessionId: session.id,
      weekday: session.weekday,
      startTime: session.startTime,
      durationMinutes: session.durationMinutes,
      sport: session.martialArt,
      sessionType: session.sessionType,
      rationale: 'Your recurring Dojo Session stays exactly where you set it.',
      demanding: session.sessionType !== 'Technique',
    }),
  )
  const countByDose: Record<ProtocolDose, number> = {
    Less: 1,
    Balanced: 2,
    More: 3,
  }
  const occupiedDojoDays = new Set(dojoSessions.map((session) => session.weekday))
  const freeDays = candidateDays.filter((day) => !occupiedDojoDays.has(day))
  const placementDays = freeDays.length ? freeDays : candidateDays
  const complementarySessions: ProtocolSession[] = complementaryBlueprints(
    profile,
  )
    .slice(0, countByDose[dose])
    .map((blueprint, index) => ({
      // Recommendation identity belongs to its blueprint slot, not the
      // currently selected dose. Keeping this stable preserves completion
      // and adjustment links when the athlete changes training support.
      id: `complementary-recommendation-${index}`,
      source: 'complementary',
      weekday: placementDays[index % placementDays.length],
      startTime: defaultTimes[blueprint.sport],
      ...blueprint,
    }))
  const sessions = sortProtocolSessions([
    ...dojoProtocolSessions,
    ...complementarySessions,
  ])

  return {
    dose,
    sessions,
    recoveryNote: getRecoveryNote(sessions),
    confirmedAt: null,
  }
}
