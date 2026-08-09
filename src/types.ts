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

export type LocalDate = string

export const ACTIVITY_CATEGORIES = [
  'Martial arts',
  'Running',
  'Gym',
  'Football',
  'Mobility or recovery',
  'Other sport',
] as const

export type ActivityCategory = (typeof ACTIVITY_CATEGORIES)[number]

export const TRAINING_ORIGINS = [
  'dojo',
  'athlete',
  'recommendation',
] as const

export type TrainingOrigin = (typeof TRAINING_ORIGINS)[number]

export const AFTER_SESSION_OPTIONS = [
  'Energized',
  'Good',
  'Tired',
  'Very tired',
  'Pain or discomfort',
] as const

export type AfterSession = (typeof AFTER_SESSION_OPTIONS)[number]

export const TRAINING_INTENSITIES = ['Low', 'Moderate', 'High'] as const

export type TrainingIntensity = (typeof TRAINING_INTENSITIES)[number]

export const MUSCLE_GROUPS = [
  'Shoulders',
  'Chest',
  'Back',
  'Arms',
  'Core',
  'Hips',
  'Glutes',
  'Quadriceps',
  'Hamstrings',
  'Calves',
  'Grip',
  'Neck',
  'Full body',
] as const

export type MuscleGroup = (typeof MUSCLE_GROUPS)[number]

export const MARTIAL_ARTS_SESSION_TYPES = [
  'Technique',
  'Drilling',
  'Pads',
  'Bag work',
  'Sparring',
  'Open mat',
  'Private class',
  'Conditioning',
  'Mixed',
] as const

export type MartialArtsSessionType =
  (typeof MARTIAL_ARTS_SESSION_TYPES)[number]

export const SPARRING_INTENSITIES = ['Light', 'Technical', 'Hard'] as const

export type SparringIntensity = (typeof SPARRING_INTENSITIES)[number]

export type MartialArtsDetails = {
  category: 'Martial arts'
  sessionType: MartialArtsSessionType
  mainFocus?: string
  sparringIntensity?: SparringIntensity
}

export const RUN_TYPES = [
  'Easy',
  'Long',
  'Tempo',
  'Intervals',
  'Recovery',
] as const

export type RunType = (typeof RUN_TYPES)[number]

export const RUN_SURFACES = ['Road', 'Track', 'Trail', 'Treadmill'] as const

export type RunSurface = (typeof RUN_SURFACES)[number]

export type RunningDetails = {
  category: 'Running'
  runType: RunType
  distanceKilometers?: number
  surface?: RunSurface
}

export const GYM_TRAINING_FOCUSES = [
  'Full body',
  'Upper body',
  'Lower body',
  'Push',
  'Pull',
  'Strength',
  'Power',
  'Core',
] as const

export type GymTrainingFocus = (typeof GYM_TRAINING_FOCUSES)[number]

export type GymDetails = {
  category: 'Gym'
  trainingFocus: GymTrainingFocus
  mainMuscleGroups: MuscleGroup[]
  note?: string
}

export const FOOTBALL_SESSION_TYPES = [
  'Match',
  'Training',
  'Casual game',
] as const

export type FootballSessionType = (typeof FOOTBALL_SESSION_TYPES)[number]

export const FOOTBALL_PHYSICAL_EMPHASES = [
  'Balanced',
  'High running load',
  'High sprint load',
  'Technical',
] as const

export type FootballPhysicalEmphasis =
  (typeof FOOTBALL_PHYSICAL_EMPHASES)[number]

export type FootballDetails = {
  category: 'Football'
  sessionType: FootballSessionType
  physicalEmphasis?: FootballPhysicalEmphasis
}

export const RECOVERY_ACTIVITY_TYPES = [
  'Mobility',
  'Stretching',
  'Recovery walk',
  'Yoga',
  'Physiotherapy or rehab',
] as const

export type RecoveryActivityType = (typeof RECOVERY_ACTIVITY_TYPES)[number]

export type MobilityRecoveryDetails = {
  category: 'Mobility or recovery'
  activityType: RecoveryActivityType
}

export const OTHER_PHYSICAL_DEMANDS = [
  'Upper body',
  'Lower body',
  'Full body',
  'Cardio',
  'Mobility',
] as const

export type OtherPhysicalDemand = (typeof OTHER_PHYSICAL_DEMANDS)[number]

export type OtherSportDetails = {
  category: 'Other sport'
  activityName: string
  mainPhysicalDemand: OtherPhysicalDemand
  note?: string
}

export type SportSpecificDetails =
  | MartialArtsDetails
  | RunningDetails
  | GymDetails
  | FootballDetails
  | MobilityRecoveryDetails
  | OtherSportDetails

export type Discomfort = {
  bodyArea?: string
  note?: string
}

export type AthleteActivityInput = {
  category: ActivityCategory
  sport: string
  date: LocalDate
  startTime: string | null
  expectedDurationMinutes: number
  intensity: TrainingIntensity
  details: SportSpecificDetails
}

export type AthleteActivity = AthleteActivityInput & {
  id: string
  expectedLoad: number
  createdAt: string
  updatedAt: string
}

export type TrainingLogInput = {
  sessionId: string
  date: LocalDate
  origin: TrainingOrigin
  category: ActivityCategory
  sport: string
  sessionType: string
  actualDurationMinutes: number
  rpe: number
  afterSession: AfterSession
  details: SportSpecificDetails
  discomfort?: Discomfort
}

export type TrainingLog = TrainingLogInput & {
  id: string
  status: 'completed'
  sessionLoad: number
  loggedAt: string
}

export type DailySession = {
  id: string
  sessionId: string
  date: LocalDate
  origin: TrainingOrigin
  category: ActivityCategory
  sport: string
  sessionType: string
  details: SportSpecificDetails
  startTime: string | null
  expectedDurationMinutes: number
  purpose: string
  isCompleted: boolean
  sourceKind: 'protocol' | 'athlete-activity'
  logId?: string
}

export type WeeklyLoadLabel = 'Light' | 'Balanced' | 'High'

export type WeeklyBalance =
  | 'Balanced'
  | 'Lower-body heavy'
  | 'Upper-body heavy'
  | 'High overall load'

export type WeeklyLoadSummary = {
  totalLoad: number
  label: WeeklyLoadLabel
  isBalanced: boolean
  balance: WeeklyBalance
  loadMessage: string
  balanceMessage: string
}

export type DurationReductionChange = {
  kind: 'reduce-duration'
  sessionId: string
  sport: string
  weekday: Weekday
  targetDate?: LocalDate
  fromDurationMinutes: number
  toDurationMinutes: number
}

export type AdjustmentStatus = 'proposed' | 'accepted' | 'declined'

export type WeeklyAdjustment = {
  id: string
  triggerLogId: string
  targetSessionId: string
  status: AdjustmentStatus
  summary: string
  reason: string
  change: DurationReductionChange
  createdAt: string
  decidedAt: string | null
}

export type FighteriumState = {
  version: 2
  profile: FighterProfile | null
  dojoSessions: DojoSession[]
  activeExperiment: Experiment | null
  weeklyProtocol: WeeklyProtocol | null
  athleteActivities: AthleteActivity[]
  trainingLogs: TrainingLog[]
  weeklyAdjustments: WeeklyAdjustment[]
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
  | '/session'
  | '/add-activity'
  | '/quick-log'
  | '/week-updated'
