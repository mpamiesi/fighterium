export const WEEKDAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const

export type Weekday = (typeof WEEKDAYS)[number]

export const MARTIAL_ARTS = [
  'Brazilian Jiu-Jitsu',
  'Boxing',
  'Muay Thai',
  'MMA',
  'Wrestling',
  'Judo',
  'Karate',
  'Taekwondo',
] as const

export type MartialArt = (typeof MARTIAL_ARTS)[number]

export const EXPERIENCE_LEVELS = [
  'Beginner',
  'Intermediate',
  'Advanced',
] as const

export type ExperienceLevel = (typeof EXPERIENCE_LEVELS)[number]

export const STANCES = [
  'Orthodox',
  'Southpaw',
  'Switch',
  'Not applicable',
] as const

export type Stance = (typeof STANCES)[number]

export const PERFORMANCE_FOCUSES = [
  'Strength',
  'Conditioning',
  'Mobility',
  'Recovery',
  'Speed',
] as const

export type PerformanceFocus = (typeof PERFORMANCE_FOCUSES)[number]

export const COMPLEMENTARY_ACTIVITIES = [
  'Gym',
  'Running',
  'Mobility',
  'Recovery work',
] as const

export type ComplementaryActivity =
  (typeof COMPLEMENTARY_ACTIVITIES)[number]

export const DOJO_SESSION_TYPES = [
  'Technique',
  'Drilling',
  'Sparring',
  'Open mat',
  'Private class',
] as const

export type DojoSessionType = (typeof DOJO_SESSION_TYPES)[number]

export type FighterProfile = {
  name: string
  primaryMartialArt: MartialArt
  experienceLevel: ExperienceLevel
  stance: Stance
  performanceFocus: PerformanceFocus
  complementaryActivities: ComplementaryActivity[]
}

export type DojoSession = {
  id: string
  weekday: Weekday
  startTime: string
  durationMinutes: number
  martialArt: MartialArt
  sessionType: DojoSessionType
}

export type Experiment = {
  id: string
  focus: PerformanceFocus
  title: string
  explanation: string
}

export type ProtocolDose = 'Less' | 'Balanced' | 'More'

export type ProtocolSession = {
  id: string
  source: 'dojo' | 'complementary'
  dojoSessionId?: string
  weekday: Weekday
  startTime: string
  durationMinutes: number
  sport: string
  sessionType: string
  rationale: string
  demanding: boolean
}

export type WeeklyProtocol = {
  dose: ProtocolDose
  sessions: ProtocolSession[]
  recoveryNote: string | null
  confirmedAt: string | null
}

export type FighteriumState = {
  version: 1
  profile: FighterProfile | null
  dojoSessions: DojoSession[]
  activeExperiment: Experiment | null
  weeklyProtocol: WeeklyProtocol | null
}

export type AppRoute =
  | '/'
  | '/initialize'
  | '/ready'
  | '/dojo-sessions'
  | '/experiment'
  | '/week'
  | '/lab'
  | '/plan'
  | '/profile'
