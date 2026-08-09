import {
  useEffect,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from 'react'
import {
  createId,
  generateWeeklyProtocol,
  getExperimentOptions,
  recommendExperiment,
  refreshRecoveryNote,
  sortDojoSessions,
  sortProtocolSessions,
} from './domain'
import { EMPTY_STATE, loadAppState, saveAppState } from './storage'
import {
  COMPLEMENTARY_ACTIVITIES,
  DOJO_SESSION_TYPES,
  EXPERIENCE_LEVELS,
  MARTIAL_ARTS,
  PERFORMANCE_FOCUSES,
  STANCES,
  WEEKDAYS,
  type AppRoute,
  type DojoSession,
  type Experiment,
  type FighterProfile,
  type FighteriumState,
  type ProtocolDose,
  type ProtocolSession,
  type WeeklyProtocol,
} from './types'
import {
  activateExperiment,
  confirmWeeklyProtocol,
  initializeFighter,
  replaceDojoSessions,
  replaceWeeklyProtocol,
} from './workflow'

const APP_ROUTES: AppRoute[] = [
  '/',
  '/initialize',
  '/ready',
  '/dojo-sessions',
  '/experiment',
  '/week',
  '/lab',
  '/plan',
  '/profile',
]

function readRoute(): AppRoute {
  const path = window.location.pathname as AppRoute
  return APP_ROUTES.includes(path) ? path : '/'
}

function getSafeRoute(route: AppRoute, state: FighteriumState): AppRoute {
  if (route === '/' || route === '/initialize') {
    return route
  }
  if (!state.profile) {
    return '/'
  }
  if (route === '/ready' || route === '/dojo-sessions' || route === '/profile') {
    return route
  }
  if (!state.dojoSessions.length) {
    return '/dojo-sessions'
  }
  if (route === '/experiment') {
    return route
  }
  if (!state.activeExperiment || !state.weeklyProtocol) {
    return '/experiment'
  }
  if (route === '/week') {
    return route
  }
  if (!state.weeklyProtocol.confirmedAt) {
    return '/week'
  }
  return route
}

type BrandMarkProps = {
  label: string
}

function BrandMark({ label }: BrandMarkProps) {
  return (
    <div className="brand" aria-label={label}>
      <span className="brand__mark" aria-hidden="true">
        F
      </span>
      <span className="brand__name">{label}</span>
    </div>
  )
}

function AppHeader() {
  return (
    <header className="landing__header">
      <BrandMark label="Fighterium" />
      <span className="status">
        <span className="status__dot" aria-hidden="true" />
        Lab online
      </span>
    </header>
  )
}

function LabVisual() {
  return (
    <div className="lab-visual" aria-hidden="true">
      <div className="lab-visual__orbit lab-visual__orbit--outer" />
      <div className="lab-visual__orbit lab-visual__orbit--inner" />
      <div className="lab-visual__fighter">
        <span className="lab-visual__head" />
        <span className="lab-visual__body" />
      </div>
      <span className="lab-visual__signal lab-visual__signal--one" />
      <span className="lab-visual__signal lab-visual__signal--two" />
    </div>
  )
}

type LandingScreenProps = {
  onInitialize: () => void
}

function LandingScreen({ onInitialize }: LandingScreenProps) {
  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero__content">
          <p className="eyebrow">Adaptive combat training</p>
          <h1 id="hero-title">
            Enter the Lab.
            <span>Build your fighter.</span>
          </h1>
          <p className="hero__description">
            Train across disciplines, track what matters, and evolve a fighter
            that is entirely your own.
          </p>
          <button
            className="primary-action"
            type="button"
            onClick={onInitialize}
          >
            Initialize my fighter
            <span aria-hidden="true">-&gt;</span>
          </button>
          <p className="hero__note">Your fighter. Your data. Your evolution.</p>
        </div>

        <LabVisual />
      </section>

      <footer className="landing__footer">
        <span>FTR-01</span>
        <span className="landing__footer-line" />
        <span>DOJO SYSTEMS</span>
      </footer>
    </>
  )
}

type InitializationScreenProps = {
  initialProfile: FighterProfile | null
  onComplete: (profile: FighterProfile) => boolean
}

function InitializationScreen({
  initialProfile,
  onComplete,
}: InitializationScreenProps) {
  const [profile, setProfile] = useState<FighterProfile>(
    initialProfile ?? {
      name: '',
      primaryMartialArt: 'Brazilian Jiu-Jitsu',
      experienceLevel: 'Beginner',
      stance: 'Orthodox',
      performanceFocus: 'Conditioning',
      complementaryActivities: [],
    },
  )
  const [errorMessage, setErrorMessage] = useState('')

  function setField<Key extends keyof FighterProfile>(
    field: Key,
    value: FighterProfile[Key],
  ) {
    setProfile((current) => ({ ...current, [field]: value }))
  }

  function toggleActivity(event: ChangeEvent<HTMLInputElement>) {
    const activity = event.target.value as FighterProfile['complementaryActivities'][number]
    setField(
      'complementaryActivities',
      event.target.checked
        ? [...profile.complementaryActivities, activity]
        : profile.complementaryActivities.filter((item) => item !== activity),
    )
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const normalizedName = profile.name.trim()

    if (!normalizedName) {
      setErrorMessage('Enter a fighter name using at least one visible character.')
      return
    }

    if (!onComplete({ ...profile, name: normalizedName })) {
      setErrorMessage(
        'Fighterium could not save your fighter in this browser. Try again.',
      )
    }
  }

  return (
    <section className="initializer" aria-labelledby="initializer-title">
      <div className="initializer__panel initializer__panel--wide">
        <p className="eyebrow">Initialization sequence / 01</p>
        <h1 id="initializer-title" className="initializer__title">
          Build your <span>fighter.</span>
        </h1>
        <p className="hero__description">
          Give the Lab a few essentials. You own the plan and can adjust it at
          any time.
        </p>

        <form className="initializer__form profile-form" onSubmit={handleSubmit}>
          <div className="field field--full">
            <label htmlFor="fighter-name">Fighter name</label>
            <input
              id="fighter-name"
              name="fighterName"
              type="text"
              value={profile.name}
              onChange={(event) => {
                setField('name', event.target.value)
                setErrorMessage('')
              }}
              placeholder="Enter your fighter name"
              autoComplete="nickname"
              autoFocus
              required
              maxLength={32}
              aria-invalid={Boolean(errorMessage)}
              aria-describedby={errorMessage ? 'fighter-name-error' : undefined}
            />
            {errorMessage && (
              <p className="field-error" id="fighter-name-error" role="alert">
                {errorMessage}
              </p>
            )}
          </div>

          <SelectField
            id="primary-martial-art"
            label="Primary martial art"
            value={profile.primaryMartialArt}
            options={MARTIAL_ARTS}
            onChange={(value) =>
              setField(
                'primaryMartialArt',
                value as FighterProfile['primaryMartialArt'],
              )
            }
          />
          <SelectField
            id="experience-level"
            label="Experience"
            value={profile.experienceLevel}
            options={EXPERIENCE_LEVELS}
            onChange={(value) =>
              setField(
                'experienceLevel',
                value as FighterProfile['experienceLevel'],
              )
            }
          />
          <SelectField
            id="stance"
            label="Stance"
            value={profile.stance}
            options={STANCES}
            onChange={(value) =>
              setField('stance', value as FighterProfile['stance'])
            }
          />
          <SelectField
            id="performance-focus"
            label="Primary focus"
            value={profile.performanceFocus}
            options={PERFORMANCE_FOCUSES}
            onChange={(value) =>
              setField(
                'performanceFocus',
                value as FighterProfile['performanceFocus'],
              )
            }
          />

          <details className="disclosure field--full">
            <summary>Add activities you already do (optional)</summary>
            <div className="choice-grid">
              {COMPLEMENTARY_ACTIVITIES.map((activity) => (
                <label className="check-choice" key={activity}>
                  <input
                    type="checkbox"
                    value={activity}
                    checked={profile.complementaryActivities.includes(activity)}
                    onChange={toggleActivity}
                  />
                  <span>{activity}</span>
                </label>
              ))}
            </div>
          </details>

          <button className="primary-action field--full" type="submit">
            Create my fighter
            <span aria-hidden="true">-&gt;</span>
          </button>
        </form>
      </div>
    </section>
  )
}

type SelectFieldProps = {
  id: string
  label: string
  value: string
  options: readonly string[]
  onChange: (value: string) => void
}

function SelectField({ id, label, value, options, onChange }: SelectFieldProps) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => (
          <option value={option} key={option}>
            {option}
          </option>
        ))}
      </select>
    </div>
  )
}

type ReadyScreenProps = {
  fighterName: string
  onContinue: () => void
  onRestart: () => void
}

function ReadyScreen({ fighterName, onContinue, onRestart }: ReadyScreenProps) {
  return (
    <section className="initializer" aria-labelledby="ready-title">
      <div className="initializer__panel initializer__panel--ready">
        <span className="ready-mark" aria-hidden="true">
          F
        </span>
        <p className="eyebrow">Fighter initialized</p>
        <h1 id="ready-title" className="initializer__title">
          Welcome, <span>{fighterName}.</span>
        </h1>
        <p className="hero__description">
          Your Fighterium profile is ready. Next, place the sessions that
          already belong to your week.
        </p>
        <button className="primary-action" type="button" onClick={onContinue}>
          Set my Dojo Sessions
          <span aria-hidden="true">-&gt;</span>
        </button>
        <button className="secondary-action" type="button" onClick={onRestart}>
          Return to entrance
        </button>
      </div>
    </section>
  )
}

type ScreenFrameProps = {
  eyebrow: string
  title: ReactNode
  description: string
  children: ReactNode
  size?: 'default' | 'wide'
}

function ScreenFrame({
  eyebrow,
  title,
  description,
  children,
  size = 'default',
}: ScreenFrameProps) {
  return (
    <section className="flow-screen">
      <div className={`flow-panel flow-panel--${size}`}>
        <header className="flow-heading">
          <p className="eyebrow">{eyebrow}</p>
          <h1 className="flow-title">{title}</h1>
          <p className="flow-description">{description}</p>
        </header>
        {children}
      </div>
    </section>
  )
}

type DojoSessionDraft = Omit<DojoSession, 'id'>

function createDojoDraft(profile: FighterProfile): DojoSessionDraft {
  return {
    weekday: 'Monday',
    startTime: '18:00',
    durationMinutes: 60,
    martialArt: profile.primaryMartialArt,
    sessionType: 'Technique',
  }
}

type DojoSessionsScreenProps = {
  profile: FighterProfile
  sessions: DojoSession[]
  onChange: (sessions: DojoSession[]) => void
  onContinue: () => void
}

function DojoSessionsScreen({
  profile,
  sessions,
  onChange,
  onContinue,
}: DojoSessionsScreenProps) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState<DojoSessionDraft | null>(null)

  function beginAdd() {
    setEditingId(null)
    setDraft(createDojoDraft(profile))
  }

  function beginEdit(session: DojoSession) {
    const { id: _id, ...editableSession } = session
    void _id
    setEditingId(session.id)
    setDraft(editableSession)
  }

  function saveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft) return

    const nextSession: DojoSession = {
      id: editingId ?? createId('dojo'),
      ...draft,
    }
    const nextSessions = editingId
      ? sessions.map((session) =>
          session.id === editingId ? nextSession : session,
        )
      : [...sessions, nextSession]
    onChange(sortDojoSessions(nextSessions))
    setEditingId(null)
    setDraft(null)
  }

  return (
    <ScreenFrame
      eyebrow="Activation / 02"
      title={<>Set your <span>Dojo Sessions.</span></>}
      description="Add the martial-arts sessions that already anchor your week. Fighterium will plan around them, never over them."
      size="wide"
    >
      <div className="section-toolbar">
        <p className="section-label">Recurring schedule</p>
        {!draft && (
          <button className="outline-action" type="button" onClick={beginAdd}>
            + Add Dojo Session
          </button>
        )}
      </div>

      {!sessions.length && !draft && (
        <div className="empty-state">
          <p>No sessions yet.</p>
          <span>Add the first class you return to each week.</span>
        </div>
      )}

      {draft && (
        <DojoSessionForm
          draft={draft}
          isEditing={Boolean(editingId)}
          onChange={setDraft}
          onSubmit={saveDraft}
          onCancel={() => {
            setEditingId(null)
            setDraft(null)
          }}
        />
      )}

      <div className="session-list" aria-live="polite">
        {sortDojoSessions(sessions).map((session) => (
          <article className="session-card session-card--dojo" key={session.id}>
            <div className="session-card__time">
              <span>{session.weekday.slice(0, 3)}</span>
              <strong>{session.startTime}</strong>
            </div>
            <div className="session-card__body">
              <p className="session-source">Dojo Session</p>
              <h2>{session.martialArt}</h2>
              <p>
                {session.sessionType} · {session.durationMinutes} min
              </p>
            </div>
            <div className="session-card__actions">
              <button type="button" onClick={() => beginEdit(session)}>
                Edit
              </button>
              <button
                type="button"
                onClick={() =>
                  onChange(sessions.filter((item) => item.id !== session.id))
                }
              >
                Delete
              </button>
            </div>
          </article>
        ))}
      </div>

      <button
        className="primary-action flow-primary"
        type="button"
        onClick={onContinue}
        disabled={!sessions.length || Boolean(draft)}
      >
        Build my first week
        <span aria-hidden="true">-&gt;</span>
      </button>
    </ScreenFrame>
  )
}

type DojoSessionFormProps = {
  draft: DojoSessionDraft
  isEditing: boolean
  onChange: (draft: DojoSessionDraft) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onCancel: () => void
}

function DojoSessionForm({
  draft,
  isEditing,
  onChange,
  onSubmit,
  onCancel,
}: DojoSessionFormProps) {
  function update<Key extends keyof DojoSessionDraft>(
    field: Key,
    value: DojoSessionDraft[Key],
  ) {
    onChange({ ...draft, [field]: value })
  }

  return (
    <form className="edit-panel schedule-form" onSubmit={onSubmit}>
      <h2>{isEditing ? 'Edit Dojo Session' : 'Add a Dojo Session'}</h2>
      <SelectField
        id="dojo-weekday"
        label="Weekday"
        value={draft.weekday}
        options={WEEKDAYS}
        onChange={(value) =>
          update('weekday', value as DojoSessionDraft['weekday'])
        }
      />
      <div className="field">
        <label htmlFor="dojo-start-time">Start time</label>
        <input
          id="dojo-start-time"
          type="time"
          value={draft.startTime}
          onChange={(event) => update('startTime', event.target.value)}
          required
        />
      </div>
      <div className="field">
        <label htmlFor="dojo-duration">Duration (minutes)</label>
        <input
          id="dojo-duration"
          type="number"
          min="15"
          max="240"
          step="5"
          value={draft.durationMinutes}
          onChange={(event) =>
            update('durationMinutes', Number(event.target.value))
          }
          required
        />
      </div>
      <SelectField
        id="dojo-martial-art"
        label="Martial art"
        value={draft.martialArt}
        options={MARTIAL_ARTS}
        onChange={(value) =>
          update('martialArt', value as DojoSessionDraft['martialArt'])
        }
      />
      <SelectField
        id="dojo-session-type"
        label="Session type"
        value={draft.sessionType}
        options={DOJO_SESSION_TYPES}
        onChange={(value) =>
          update('sessionType', value as DojoSessionDraft['sessionType'])
        }
      />
      <div className="form-actions field--full">
        <button className="save-action" type="submit">
          {isEditing ? 'Save changes' : 'Add session'}
        </button>
        <button className="secondary-action" type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}

type ExperimentScreenProps = {
  profile: FighterProfile
  onStart: (experiment: Experiment) => void
}

function ExperimentScreen({ profile, onStart }: ExperimentScreenProps) {
  const options = getExperimentOptions()
  const [selected, setSelected] = useState<Experiment>(() =>
    recommendExperiment(profile.performanceFocus),
  )

  return (
    <ScreenFrame
      eyebrow="Activation / 03"
      title={<>Run one <span>experiment.</span></>}
      description="A focused training question makes your first week useful without making it rigid."
    >
      <article className="experiment-card">
        <p className="section-label">Recommended for your profile</p>
        <h2>{selected.title}</h2>
        <p>{selected.explanation}</p>
      </article>

      <details className="disclosure experiment-options">
        <summary>Choose a different focus</summary>
        <div className="radio-stack">
          {options.map((experiment) => (
            <label className="radio-choice" key={experiment.id}>
              <input
                type="radio"
                name="experiment"
                value={experiment.id}
                checked={selected.id === experiment.id}
                onChange={() => setSelected(experiment)}
              />
              <span>
                <strong>{experiment.title}</strong>
                <small>{experiment.focus}</small>
              </span>
            </label>
          ))}
        </div>
      </details>

      <button
        className="primary-action flow-primary"
        type="button"
        onClick={() => onStart(selected)}
      >
        Start this experiment
        <span aria-hidden="true">-&gt;</span>
      </button>
    </ScreenFrame>
  )
}

type ComplementaryDraft = Pick<
  ProtocolSession,
  'weekday' | 'startTime' | 'durationMinutes' | 'sport' | 'sessionType'
>

function createComplementaryDraft(): ComplementaryDraft {
  return {
    weekday: 'Tuesday',
    startTime: '18:00',
    durationMinutes: 40,
    sport: 'Gym',
    sessionType: getSupportingSessionType('Gym'),
  }
}

function getSupportingSessionType(sport: string): string {
  const sessionTypes: Record<string, string> = {
    Gym: 'Strength base',
    Running: 'Easy aerobic run',
    Mobility: 'Mobility flow',
    Recovery: 'Recovery reset',
    Cycling: 'Easy aerobic ride',
    Swimming: 'Easy aerobic swim',
  }

  return sessionTypes[sport] ?? 'Supporting session'
}

type WeeklyProtocolScreenProps = {
  profile: FighterProfile
  dojoSessions: DojoSession[]
  protocol: WeeklyProtocol
  onProtocolChange: (protocol: WeeklyProtocol) => void
  onEditDojo: () => void
  onConfirm: () => void
}

function WeeklyProtocolScreen({
  profile,
  dojoSessions,
  protocol,
  onProtocolChange,
  onEditDojo,
  onConfirm,
}: WeeklyProtocolScreenProps) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState<ComplementaryDraft | null>(null)

  function updateDose(dose: ProtocolDose) {
    onProtocolChange(generateWeeklyProtocol(profile, dojoSessions, dose))
    setDraft(null)
    setEditingId(null)
  }

  function beginEdit(session: ProtocolSession) {
    setEditingId(session.id)
    setDraft({
      weekday: session.weekday,
      startTime: session.startTime,
      durationMinutes: session.durationMinutes,
      sport: session.sport,
      sessionType: session.sessionType,
    })
  }

  function saveComplementary(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft) return

    const existing = protocol.sessions.find((session) => session.id === editingId)
    const nextSession: ProtocolSession = {
      id: existing?.id ?? createId('complementary'),
      source: 'complementary',
      ...draft,
      rationale:
        existing?.rationale ??
        `Athlete-added work to support ${profile.primaryMartialArt}.`,
      demanding: !['Mobility', 'Recovery'].includes(draft.sport),
    }
    const sessions = editingId
      ? protocol.sessions.map((session) =>
          session.id === editingId ? nextSession : session,
        )
      : [...protocol.sessions, nextSession]
    onProtocolChange(
      refreshRecoveryNote({
        ...protocol,
        sessions: sortProtocolSessions(sessions),
        confirmedAt: null,
      }),
    )
    setEditingId(null)
    setDraft(null)
  }

  function removeComplementary(id: string) {
    onProtocolChange(
      refreshRecoveryNote({
        ...protocol,
        sessions: protocol.sessions.filter((session) => session.id !== id),
        confirmedAt: null,
      }),
    )
  }

  return (
    <ScreenFrame
      eyebrow="Activation / 04"
      title={<>Shape your <span>Weekly Protocol.</span></>}
      description="Your Dojo Sessions are fixed in cyan. The green recommendations are yours to move, shorten, or remove."
      size="wide"
    >
      <div className="protocol-controls">
        <fieldset className="dose-control">
          <legend>Training support</legend>
          <div>
            {(['Less', 'Balanced', 'More'] as ProtocolDose[]).map((dose) => (
              <label key={dose}>
                <input
                  type="radio"
                  name="dose"
                  value={dose}
                  checked={protocol.dose === dose}
                  onChange={() => updateDose(dose)}
                />
                <span>{dose}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="protocol-actions">
          <button className="text-action" type="button" onClick={onEditDojo}>
            Edit dojo schedule
          </button>
          {!draft && (
            <button
              className="outline-action"
              type="button"
              onClick={() => {
                setEditingId(null)
                setDraft(createComplementaryDraft())
              }}
            >
              + Add a session
            </button>
          )}
        </div>
      </div>

      {protocol.recoveryNote && (
        <aside className="recovery-note" aria-label="Recovery recommendation">
          <strong>Recovery supports performance</strong>
          <p>{protocol.recoveryNote}</p>
        </aside>
      )}

      {draft && (
        <ComplementarySessionForm
          draft={draft}
          isEditing={Boolean(editingId)}
          onChange={setDraft}
          onSubmit={saveComplementary}
          onCancel={() => {
            setEditingId(null)
            setDraft(null)
          }}
        />
      )}

      <div className="week-grid">
        {WEEKDAYS.map((day) => {
          const daySessions = protocol.sessions.filter(
            (session) => session.weekday === day,
          )
          return (
            <section className="day-column" key={day} aria-label={day}>
              <h2>{day.slice(0, 3)}</h2>
              {!daySessions.length && <span className="rest-day">Open</span>}
              {daySessions.map((session) => (
                <article
                  className={`protocol-card protocol-card--${session.source}`}
                  key={session.id}
                >
                  <p className="session-source">
                    {session.source === 'dojo'
                      ? 'Dojo Session'
                      : 'Recommended'}
                  </p>
                  <strong>{session.sport}</strong>
                  <span>
                    {session.startTime} · {session.durationMinutes} min
                  </span>
                  <small>{session.sessionType}</small>
                  <p>{session.rationale}</p>
                  {session.source === 'complementary' && (
                    <div className="card-actions">
                      <button type="button" onClick={() => beginEdit(session)}>
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => removeComplementary(session.id)}
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </section>
          )
        })}
      </div>

      <button
        className="primary-action flow-primary"
        type="button"
        onClick={onConfirm}
        disabled={Boolean(draft)}
      >
        Confirm my week
        <span aria-hidden="true">-&gt;</span>
      </button>
    </ScreenFrame>
  )
}

type ComplementarySessionFormProps = {
  draft: ComplementaryDraft
  isEditing: boolean
  onChange: (draft: ComplementaryDraft) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onCancel: () => void
}

function ComplementarySessionForm({
  draft,
  isEditing,
  onChange,
  onSubmit,
  onCancel,
}: ComplementarySessionFormProps) {
  function update<Key extends keyof ComplementaryDraft>(
    field: Key,
    value: ComplementaryDraft[Key],
  ) {
    onChange({ ...draft, [field]: value })
  }

  return (
    <form className="edit-panel schedule-form" onSubmit={onSubmit}>
      <h2>{isEditing ? 'Edit supporting session' : 'Add a session'}</h2>
      <div className="field">
        <label htmlFor="protocol-sport">Sport or activity</label>
        <select
          id="protocol-sport"
          value={draft.sport}
          onChange={(event) => {
            const sport = event.target.value
            onChange({
              ...draft,
              sport,
              sessionType: getSupportingSessionType(sport),
            })
          }}
        >
          {['Gym', 'Running', 'Mobility', 'Recovery', 'Cycling', 'Swimming'].map(
            (sport) => (
              <option value={sport} key={sport}>
                {sport}
              </option>
            ),
          )}
        </select>
      </div>
      <SelectField
        id="protocol-weekday"
        label="Day"
        value={draft.weekday}
        options={WEEKDAYS}
        onChange={(value) =>
          update('weekday', value as ComplementaryDraft['weekday'])
        }
      />
      <div className="field">
        <label htmlFor="protocol-time">Start time</label>
        <input
          id="protocol-time"
          type="time"
          value={draft.startTime}
          onChange={(event) => update('startTime', event.target.value)}
          required
        />
      </div>
      <div className="field">
        <label htmlFor="protocol-duration">Duration (minutes)</label>
        <input
          id="protocol-duration"
          type="number"
          min="10"
          max="180"
          step="5"
          value={draft.durationMinutes}
          onChange={(event) =>
            update('durationMinutes', Number(event.target.value))
          }
          required
        />
      </div>
      <div className="form-actions field--full">
        <button className="save-action" type="submit">
          {isEditing ? 'Save changes' : 'Add session'}
        </button>
        <button className="secondary-action" type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}

type LabNavigationProps = {
  active: 'Lab' | 'Plan' | 'Profile'
  onNavigate: (route: AppRoute) => void
}

function LabNavigation({ active, onNavigate }: LabNavigationProps) {
  const items: { label: LabNavigationProps['active']; route: AppRoute }[] = [
    { label: 'Lab', route: '/lab' },
    { label: 'Plan', route: '/plan' },
    { label: 'Profile', route: '/profile' },
  ]

  return (
    <nav className="lab-nav" aria-label="Main navigation">
      {items.map((item) => (
        <a
          className={active === item.label ? 'is-active' : undefined}
          href={item.route}
          aria-current={active === item.label ? 'page' : undefined}
          onClick={(event) => {
            event.preventDefault()
            onNavigate(item.route)
          }}
          key={item.label}
        >
          {item.label}
        </a>
      ))}
    </nav>
  )
}

function getNextSession(protocol: WeeklyProtocol): ProtocolSession | null {
  if (!protocol.sessions.length) return null

  const today = new Date()
  const mondayIndex = (today.getDay() + 6) % 7
  const currentMinutes = today.getHours() * 60 + today.getMinutes()
  const sorted = sortProtocolSessions(protocol.sessions)
  const upcoming = sorted
    .map((session) => {
      const dayIndex = WEEKDAYS.indexOf(session.weekday)
      const [hours, minutes] = session.startTime.split(':').map(Number)
      let dayOffset = (dayIndex - mondayIndex + 7) % 7
      if (dayOffset === 0 && hours * 60 + minutes < currentMinutes) {
        dayOffset = 7
      }
      return { session, dayOffset }
    })
    .sort((left, right) =>
      left.dayOffset === right.dayOffset
        ? left.session.startTime.localeCompare(right.session.startTime)
        : left.dayOffset - right.dayOffset,
    )

  return upcoming[0]?.session ?? null
}

type LabDashboardProps = {
  state: FighteriumState & {
    profile: FighterProfile
    activeExperiment: Experiment
    weeklyProtocol: WeeklyProtocol
  }
  onNavigate: (route: AppRoute) => void
}

function LabDashboard({ state, onNavigate }: LabDashboardProps) {
  const nextSession = getNextSession(state.weeklyProtocol)

  return (
    <div className="dashboard-shell">
      <main className="dashboard" id="main-content">
        <header className="dashboard__welcome">
          <p className="eyebrow">The Lab is ready</p>
          <h1>
            Good work, <span>{state.profile.name}.</span>
          </h1>
          <p>
            Your week is set. Use it as a guide, then adjust it when your body
            or schedule asks for something different.
          </p>
        </header>

        <section className="dashboard-grid">
          <article className="dashboard-card dashboard-card--next">
            <p className="section-label">Next session</p>
            {nextSession ? (
              <>
                <span className={`source-pill source-pill--${nextSession.source}`}>
                  {nextSession.source === 'dojo'
                    ? 'Dojo Session'
                    : 'Weekly Protocol'}
                </span>
                <h2>{nextSession.sport}</h2>
                <p>
                  {nextSession.weekday} · {nextSession.startTime} ·{' '}
                  {nextSession.durationMinutes} min
                </p>
                <small>{nextSession.sessionType}</small>
              </>
            ) : (
              <p>Your week is open.</p>
            )}
          </article>

          <article className="dashboard-card">
            <p className="section-label">Active experiment</p>
            <h2>{state.activeExperiment.title}</h2>
            <p>{state.activeExperiment.explanation}</p>
          </article>

          <article className="dashboard-card dashboard-card--week">
            <p className="section-label">This week</p>
            <div className="week-summary">
              {WEEKDAYS.map((day) => (
                <div key={day}>
                  <span>{day.slice(0, 1)}</span>
                  <strong>
                    {
                      state.weeklyProtocol.sessions.filter(
                        (session) => session.weekday === day,
                      ).length
                    }
                  </strong>
                </div>
              ))}
            </div>
            <button
              className="outline-action"
              type="button"
              onClick={() => onNavigate('/plan')}
            >
              View or edit Weekly Protocol
            </button>
          </article>
        </section>
      </main>
      <LabNavigation active="Lab" onNavigate={onNavigate} />
    </div>
  )
}

type ProfileScreenProps = {
  profile: FighterProfile
  dojoSessionCount: number
  onNavigate: (route: AppRoute) => void
  onReset: () => void
}

function ProfileScreen({
  profile,
  dojoSessionCount,
  onNavigate,
  onReset,
}: ProfileScreenProps) {
  return (
    <div className="dashboard-shell">
      <main className="dashboard" id="main-content">
        <header className="dashboard__welcome dashboard__welcome--compact">
          <p className="eyebrow">Fighter profile</p>
          <h1>
            Built for <span>{profile.name}.</span>
          </h1>
        </header>
        <section className="profile-card">
          <dl>
            <div><dt>Primary martial art</dt><dd>{profile.primaryMartialArt}</dd></div>
            <div><dt>Experience</dt><dd>{profile.experienceLevel}</dd></div>
            <div><dt>Stance</dt><dd>{profile.stance}</dd></div>
            <div><dt>Performance focus</dt><dd>{profile.performanceFocus}</dd></div>
            <div>
              <dt>Current activities</dt>
              <dd>{profile.complementaryActivities.join(', ') || 'None added'}</dd>
            </div>
            <div><dt>Dojo Sessions</dt><dd>{dojoSessionCount}</dd></div>
          </dl>
          <button
            className="outline-action"
            type="button"
            onClick={() => onNavigate('/dojo-sessions')}
          >
            Edit Dojo Sessions
          </button>
        </section>
        <details className="reset-zone">
          <summary>Development options</summary>
          <p>Clear local Fighterium data and return to the entrance.</p>
          <button className="danger-secondary" type="button" onClick={onReset}>
            Reset local profile
          </button>
        </details>
      </main>
      <LabNavigation active="Profile" onNavigate={onNavigate} />
    </div>
  )
}

function App() {
  const [state, setState] = useState<FighteriumState>(loadAppState)
  const [route, setRoute] = useState<AppRoute>(() =>
    getSafeRoute(readRoute(), loadAppState()),
  )
  const [persistenceError, setPersistenceError] = useState('')

  function navigate(
    nextRoute: AppRoute,
    replace = false,
    routeState = state,
  ) {
    const safeRoute = getSafeRoute(nextRoute, routeState)
    if (replace) {
      window.history.replaceState({}, '', safeRoute)
    } else {
      window.history.pushState({}, '', safeRoute)
    }
    setRoute(safeRoute)
    window.scrollTo({ top: 0 })
  }

  function commit(nextState: FighteriumState): boolean {
    if (!saveAppState(nextState)) {
      setPersistenceError(
        'Fighterium could not save this change in your browser. Check browser storage and try again.',
      )
      return false
    }
    setPersistenceError('')
    setState(nextState)
    return true
  }

  useEffect(() => {
    const handlePopState = () => setRoute(getSafeRoute(readRoute(), state))
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [state])

  function completeInitialization(profile: FighterProfile): boolean {
    const nextState = initializeFighter(profile)
    if (!commit(nextState)) return false
    navigate('/ready', false, nextState)
    return true
  }

  function updateDojoSessions(dojoSessions: DojoSession[]) {
    commit(replaceDojoSessions(state, dojoSessions))
  }

  function startExperiment(experiment: Experiment) {
    const nextState = activateExperiment(state, experiment)
    if (commit(nextState)) {
      navigate('/week', false, nextState)
    }
  }

  function updateProtocol(weeklyProtocol: WeeklyProtocol) {
    commit(replaceWeeklyProtocol(state, weeklyProtocol))
  }

  function confirmWeek() {
    const nextState = confirmWeeklyProtocol(state)
    if (commit(nextState)) {
      navigate('/lab', false, nextState)
    }
  }

  function resetLocalData() {
    window.localStorage.removeItem('fighterium.state')
    window.localStorage.removeItem('fighterium.fighterName')
    setState({ ...EMPTY_STATE })
    navigate('/', true)
  }

  const isDashboardRoute = ['/lab', '/plan', '/profile'].includes(route)

  if (
    route === '/lab' &&
    state.profile &&
    state.activeExperiment &&
    state.weeklyProtocol?.confirmedAt
  ) {
    return (
      <LabDashboard
        state={{
          ...state,
          profile: state.profile,
          activeExperiment: state.activeExperiment,
          weeklyProtocol: state.weeklyProtocol,
        }}
        onNavigate={navigate}
      />
    )
  }

  if (route === '/profile' && state.profile) {
    return (
      <ProfileScreen
        profile={state.profile}
        dojoSessionCount={state.dojoSessions.length}
        onNavigate={navigate}
        onReset={resetLocalData}
      />
    )
  }

  const content = (() => {
    if (route === '/') {
      return <LandingScreen onInitialize={() => navigate('/initialize')} />
    }
    if (route === '/initialize') {
      return (
        <InitializationScreen
          initialProfile={state.profile}
          onComplete={completeInitialization}
        />
      )
    }
    if (route === '/ready' && state.profile) {
      return (
        <ReadyScreen
          fighterName={state.profile.name}
          onContinue={() => navigate('/dojo-sessions')}
          onRestart={() => navigate('/')}
        />
      )
    }
    if (route === '/dojo-sessions' && state.profile) {
      return (
        <DojoSessionsScreen
          profile={state.profile}
          sessions={state.dojoSessions}
          onChange={updateDojoSessions}
          onContinue={() => navigate('/experiment')}
        />
      )
    }
    if (route === '/experiment' && state.profile) {
      return (
        <ExperimentScreen profile={state.profile} onStart={startExperiment} />
      )
    }
    if (
      (route === '/week' || route === '/plan') &&
      state.profile &&
      state.weeklyProtocol
    ) {
      return (
        <WeeklyProtocolScreen
          profile={state.profile}
          dojoSessions={state.dojoSessions}
          protocol={state.weeklyProtocol}
          onProtocolChange={updateProtocol}
          onEditDojo={() => navigate('/dojo-sessions')}
          onConfirm={confirmWeek}
        />
      )
    }
    return null
  })()

  return (
    <main className={isDashboardRoute ? 'app-shell app-shell--dashboard' : 'landing'}>
      <AppHeader />
      {persistenceError && (
        <p className="app-error" role="alert">
          {persistenceError}
        </p>
      )}
      {content}
      {route === '/plan' && (
        <LabNavigation active="Plan" onNavigate={navigate} />
      )}
    </main>
  )
}

export default App
