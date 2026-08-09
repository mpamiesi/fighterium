import {
  useId,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react'
import {
  formatLocalDate,
  getLocalWeekRange,
  isLocalDate,
  toLocalDate,
} from './training'
import {
  ACTIVITY_CATEGORIES,
  AFTER_SESSION_OPTIONS,
  FOOTBALL_PHYSICAL_EMPHASES,
  FOOTBALL_SESSION_TYPES,
  GYM_TRAINING_FOCUSES,
  MARTIAL_ARTS,
  MARTIAL_ARTS_SESSION_TYPES,
  MUSCLE_GROUPS,
  OTHER_PHYSICAL_DEMANDS,
  RECOVERY_ACTIVITY_TYPES,
  RUN_SURFACES,
  RUN_TYPES,
  SPARRING_INTENSITIES,
  TRAINING_INTENSITIES,
  type ActivityCategory,
  type AfterSession,
  type AthleteActivityInput,
  type DailySession,
  type MartialArt,
  type SportSpecificDetails,
  type TrainingLog,
  type TrainingLogInput,
  type TrainingOrigin,
  type WeeklyAdjustment,
  type WeeklyLoadSummary,
} from './types'

const RPE_VALUES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const

type TrainingScreenFrameProps = {
  eyebrow: string
  title: ReactNode
  description: string
  children: ReactNode
  wide?: boolean
  className: string
}

function TrainingScreenFrame({
  eyebrow,
  title,
  description,
  children,
  wide = false,
  className,
}: TrainingScreenFrameProps) {
  return (
    <section className={`flow-screen training-screen ${className}`}>
      <div className={`flow-panel${wide ? ' flow-panel--wide' : ''}`}>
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

function optionalText(value: string): string | undefined {
  const trimmed = value.trim()
  return trimmed || undefined
}

function copySportDetails(
  details: SportSpecificDetails,
): SportSpecificDetails {
  return details.category === 'Gym'
    ? { ...details, mainMuscleGroups: [...details.mainMuscleGroups] }
    : { ...details }
}

function containsOption<Option extends string>(
  options: readonly Option[],
  value: string,
): value is Option {
  return (options as readonly string[]).includes(value)
}

function originLabel(origin: TrainingOrigin): string {
  const labels: Record<TrainingOrigin, string> = {
    dojo: 'Dojo Session',
    athlete: 'Athlete-added',
    recommendation: 'Fighterium recommendation',
  }
  return labels[origin]
}

function defaultDetails(
  category: ActivityCategory,
  sessionType = '',
  sport = '',
): SportSpecificDetails {
  switch (category) {
    case 'Martial arts':
      return {
        category,
        sessionType: containsOption(MARTIAL_ARTS_SESSION_TYPES, sessionType)
          ? sessionType
          : 'Technique',
      }
    case 'Running':
      return {
        category,
        runType: containsOption(RUN_TYPES, sessionType) ? sessionType : 'Easy',
      }
    case 'Gym':
      return {
        category,
        trainingFocus: containsOption(GYM_TRAINING_FOCUSES, sessionType)
          ? sessionType
          : 'Full body',
        mainMuscleGroups: ['Full body'],
      }
    case 'Football':
      return {
        category,
        sessionType: containsOption(FOOTBALL_SESSION_TYPES, sessionType)
          ? sessionType
          : 'Training',
      }
    case 'Mobility or recovery':
      return {
        category,
        activityType: containsOption(RECOVERY_ACTIVITY_TYPES, sessionType)
          ? sessionType
          : 'Mobility',
      }
    case 'Other sport':
      return {
        category,
        activityName: sport,
        mainPhysicalDemand: 'Full body',
      }
  }
}

function defaultSport(category: ActivityCategory): string {
  const sports: Record<ActivityCategory, string> = {
    'Martial arts': '',
    Running: 'Running',
    Gym: 'Gym',
    Football: 'Football',
    'Mobility or recovery': 'Mobility or recovery',
    'Other sport': '',
  }
  return sports[category]
}

function detailsSessionType(details: SportSpecificDetails): string {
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

export type SessionDetailScreenProps = {
  session: DailySession
  onLogTraining: () => void
  onBack: () => void
}

export function SessionDetailScreen({
  session,
  onLogTraining,
  onBack,
}: SessionDetailScreenProps) {
  const isEligibleToLog = session.date <= toLocalDate()

  return (
    <TrainingScreenFrame
      eyebrow="Today's training"
      title={
        <>
          {session.sport} <span>{session.sessionType}.</span>
        </>
      }
      description={session.purpose}
      className="session-detail-screen"
    >
      <article className="session-detail-card">
        <div className="session-detail-card__header">
          <span
            className={`source-pill source-pill--${session.origin} training-origin`}
          >
            {originLabel(session.origin)}
          </span>
          {session.isCompleted && (
            <span className="completion-pill">Completed</span>
          )}
        </div>

        <dl className="training-meta">
          <div className="training-meta__item">
            <dt>Date</dt>
            <dd>
              <time dateTime={session.date}>
                {formatLocalDate(session.date)}
              </time>
            </dd>
          </div>
          <div className="training-meta__item">
            <dt>Time</dt>
            <dd>{session.startTime ?? 'Flexible'}</dd>
          </div>
          <div className="training-meta__item">
            <dt>Expected duration</dt>
            <dd>{session.expectedDurationMinutes} min</dd>
          </div>
          <div className="training-meta__item">
            <dt>Purpose</dt>
            <dd>{session.purpose}</dd>
          </div>
        </dl>
      </article>

      {session.isCompleted ? (
        <p className="training-complete-status" role="status">
          <strong>Session complete</strong>
          <span>Your training is recorded in this week.</span>
        </p>
      ) : !isEligibleToLog ? (
        <p className="training-upcoming-status" role="status">
          <strong>
            Planned for{' '}
            <time dateTime={session.date}>{formatLocalDate(session.date)}</time>
          </strong>
          <span>You can log this session on or after its scheduled day.</span>
        </p>
      ) : (
        <button
          className="primary-action flow-primary"
          type="button"
          onClick={onLogTraining}
        >
          Log training
          <span aria-hidden="true">-&gt;</span>
        </button>
      )}

      <div className="training-secondary-actions">
        <button className="secondary-action" type="button" onClick={onBack}>
          Back
        </button>
      </div>
    </TrainingScreenFrame>
  )
}

type ActivityFormErrors = {
  sport?: string
  date?: string
  duration?: string
}

function createActivityDraft(
  initialValue: AthleteActivityInput | undefined,
  today: string,
  defaultMartialArt: MartialArt,
): AthleteActivityInput {
  if (initialValue) {
    return {
      ...initialValue,
      details: copySportDetails(initialValue.details),
    }
  }

  return {
    category: 'Martial arts',
    sport: defaultMartialArt,
    date: today,
    startTime: null,
    expectedDurationMinutes: 60,
    intensity: 'Moderate',
    details: defaultDetails('Martial arts'),
  }
}

type ActivitySpecificFieldsProps = {
  value: AthleteActivityInput
  idPrefix: string
  sportError?: string
  onChange: (value: AthleteActivityInput) => void
}

function ActivitySpecificFields({
  value,
  idPrefix,
  sportError,
  onChange,
}: ActivitySpecificFieldsProps) {
  const details = value.details

  switch (details.category) {
    case 'Martial arts':
      return (
        <div className="field activity-specific-field">
          <label htmlFor={`${idPrefix}-martial-type`}>Session type</label>
          <select
            id={`${idPrefix}-martial-type`}
            value={details.sessionType}
            onChange={(event) =>
              onChange({
                ...value,
                details: {
                  ...details,
                  sessionType: event.target
                    .value as (typeof MARTIAL_ARTS_SESSION_TYPES)[number],
                  sparringIntensity:
                    event.target.value === 'Sparring'
                      ? details.sparringIntensity ?? 'Technical'
                      : undefined,
                },
              })
            }
          >
            {MARTIAL_ARTS_SESSION_TYPES.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </select>
        </div>
      )
    case 'Running':
      return (
        <div className="field activity-specific-field">
          <label htmlFor={`${idPrefix}-run-type`}>Run type</label>
          <select
            id={`${idPrefix}-run-type`}
            value={details.runType}
            onChange={(event) =>
              onChange({
                ...value,
                details: {
                  ...details,
                  runType: event.target.value as (typeof RUN_TYPES)[number],
                },
              })
            }
          >
            {RUN_TYPES.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </select>
        </div>
      )
    case 'Gym':
      return (
        <div className="field activity-specific-field">
          <label htmlFor={`${idPrefix}-gym-focus`}>Training focus</label>
          <select
            id={`${idPrefix}-gym-focus`}
            value={details.trainingFocus}
            onChange={(event) =>
              onChange({
                ...value,
                details: {
                  ...details,
                  trainingFocus: event.target
                    .value as (typeof GYM_TRAINING_FOCUSES)[number],
                },
              })
            }
          >
            {GYM_TRAINING_FOCUSES.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </select>
        </div>
      )
    case 'Football':
      return (
        <div className="field activity-specific-field">
          <label htmlFor={`${idPrefix}-football-type`}>Session type</label>
          <select
            id={`${idPrefix}-football-type`}
            value={details.sessionType}
            onChange={(event) =>
              onChange({
                ...value,
                details: {
                  ...details,
                  sessionType: event.target
                    .value as (typeof FOOTBALL_SESSION_TYPES)[number],
                },
              })
            }
          >
            {FOOTBALL_SESSION_TYPES.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </select>
        </div>
      )
    case 'Mobility or recovery':
      return (
        <div className="field activity-specific-field">
          <label htmlFor={`${idPrefix}-recovery-type`}>Type</label>
          <select
            id={`${idPrefix}-recovery-type`}
            value={details.activityType}
            onChange={(event) =>
              onChange({
                ...value,
                details: {
                  ...details,
                  activityType: event.target
                    .value as (typeof RECOVERY_ACTIVITY_TYPES)[number],
                },
              })
            }
          >
            {RECOVERY_ACTIVITY_TYPES.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </select>
        </div>
      )
    case 'Other sport':
      return (
        <>
          <div className="field activity-specific-field">
            <label htmlFor={`${idPrefix}-other-activity`}>Activity name</label>
            <input
              id={`${idPrefix}-other-activity`}
              type="text"
              value={value.sport}
              onChange={(event) =>
                onChange({
                  ...value,
                  sport: event.target.value,
                  details: {
                    ...details,
                    activityName: event.target.value,
                  },
                })
              }
              aria-invalid={Boolean(sportError)}
              aria-describedby={
                sportError ? `${idPrefix}-other-activity-error` : undefined
              }
              placeholder="For example, climbing"
            />
            {sportError && (
              <p
                className="field-error"
                id={`${idPrefix}-other-activity-error`}
                role="alert"
              >
                {sportError}
              </p>
            )}
          </div>
          <div className="field activity-specific-field">
            <label htmlFor={`${idPrefix}-other-demand`}>
              Main physical demand
            </label>
            <select
              id={`${idPrefix}-other-demand`}
              value={details.mainPhysicalDemand}
              onChange={(event) =>
                onChange({
                  ...value,
                  details: {
                    ...details,
                    mainPhysicalDemand: event.target
                      .value as (typeof OTHER_PHYSICAL_DEMANDS)[number],
                  },
                })
              }
            >
              {OTHER_PHYSICAL_DEMANDS.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          </div>
        </>
      )
  }
}

export type AddActivityScreenProps = {
  initialValue?: AthleteActivityInput
  defaultMartialArt?: MartialArt
  mode?: 'add' | 'edit'
  onSave: (draft: AthleteActivityInput, continueToLog: boolean) => void
  onCancel: () => void
}

export function AddActivityScreen({
  initialValue,
  defaultMartialArt = MARTIAL_ARTS[0],
  mode = initialValue ? 'edit' : 'add',
  onSave,
  onCancel,
}: AddActivityScreenProps) {
  const idPrefix = useId()
  const today = toLocalDate()
  const [draft, setDraft] = useState<AthleteActivityInput>(() =>
    createActivityDraft(initialValue, today, defaultMartialArt),
  )
  const [activityWeek] = useState(() =>
    getLocalWeekRange(initialValue?.date ?? today),
  )
  const [continueToLog, setContinueToLog] = useState(
    () => mode === 'add' && (!initialValue || initialValue.date <= today),
  )
  const [errors, setErrors] = useState<ActivityFormErrors>({})
  const canLogNow = isLocalDate(draft.date) && draft.date <= today

  function changeCategory(category: ActivityCategory) {
    const sport =
      category === 'Martial arts'
        ? defaultMartialArt
        : defaultSport(category)
    setDraft({
      ...draft,
      category,
      sport,
      expectedDurationMinutes:
        category === 'Mobility or recovery' ? 30 : draft.expectedDurationMinutes,
      intensity: category === 'Mobility or recovery' ? 'Low' : 'Moderate',
      details: defaultDetails(category, '', sport),
    })
  }

  function changeMartialArt(sport: string) {
    setDraft({
      ...draft,
      sport,
    })
  }

  function changeDate(value: string) {
    setDraft((currentDraft) => ({ ...currentDraft, date: value }))
    setContinueToLog(mode === 'add' && isLocalDate(value) && value <= today)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nextErrors: ActivityFormErrors = {}

    if (!draft.sport.trim()) {
      nextErrors.sport =
        draft.category === 'Martial arts'
          ? 'Choose the martial art.'
          : 'Enter the activity name.'
    }
    if (!isLocalDate(draft.date)) {
      nextErrors.date = 'Choose a valid date from the calendar.'
    } else if (
      draft.date < activityWeek.start ||
      draft.date > activityWeek.end
    ) {
      nextErrors.date = `Choose a date from ${formatLocalDate(activityWeek.start)} to ${formatLocalDate(activityWeek.end)}.`
    }
    if (
      !Number.isFinite(draft.expectedDurationMinutes) ||
      draft.expectedDurationMinutes < 1 ||
      draft.expectedDurationMinutes > 600
    ) {
      nextErrors.duration = 'Enter an expected duration from 1 to 600 minutes.'
    }

    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return

    const sport = draft.sport.trim()
    onSave(
      {
        ...draft,
        sport,
        details:
          draft.details.category === 'Other sport'
            ? { ...draft.details, activityName: sport }
            : draft.details,
      },
      canLogNow && continueToLog,
    )
  }

  return (
    <TrainingScreenFrame
      eyebrow={mode === 'edit' ? 'Update your week' : 'Add to your week'}
      title={
        mode === 'edit' ? (
          <>
            Edit <span>activity.</span>
          </>
        ) : (
          <>
            Add an <span>activity.</span>
          </>
        )
      }
      description="Add what you plan to do or what you already completed. Your existing sessions stay where they are."
      className="add-activity-screen"
    >
      <form className="edit-panel activity-form" onSubmit={submit} noValidate>
        <div className="field field--full">
          <label htmlFor={`${idPrefix}-category`}>Activity category</label>
          <select
            id={`${idPrefix}-category`}
            value={draft.category}
            onChange={(event) =>
              changeCategory(event.target.value as ActivityCategory)
            }
          >
            {ACTIVITY_CATEGORIES.map((category) => (
              <option key={category}>{category}</option>
            ))}
          </select>
        </div>

        {draft.category === 'Martial arts' && (
          <div className="field field--full">
            <label htmlFor={`${idPrefix}-sport`}>Martial art</label>
            <select
              id={`${idPrefix}-sport`}
              value={draft.sport}
              onChange={(event) => changeMartialArt(event.target.value)}
              aria-invalid={Boolean(errors.sport)}
              aria-describedby={
                errors.sport ? `${idPrefix}-sport-error` : undefined
              }
            >
              {!containsOption(MARTIAL_ARTS, draft.sport) && draft.sport ? (
                <option>{draft.sport}</option>
              ) : null}
              {MARTIAL_ARTS.map((martialArt) => (
                <option key={martialArt}>{martialArt}</option>
              ))}
            </select>
            {errors.sport && (
              <p
                className="field-error"
                id={`${idPrefix}-sport-error`}
                role="alert"
              >
                {errors.sport}
              </p>
            )}
          </div>
        )}

        <div className="field">
          <label htmlFor={`${idPrefix}-date`}>Date</label>
          <div
            className="activity-date-picker"
            data-invalid={errors.date ? 'true' : undefined}
          >
            <span className="activity-date-picker__display" aria-hidden="true">
              {isLocalDate(draft.date)
                ? formatLocalDate(draft.date)
                : 'DD-MM-YY'}
            </span>
            <svg
              className="activity-date-picker__icon"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v14H4V6a1 1 0 0 1 1-1Z" />
            </svg>
            <input
              id={`${idPrefix}-date`}
              type="date"
              value={draft.date}
              min={activityWeek.start}
              max={activityWeek.end}
              onChange={(event) => changeDate(event.target.value)}
              onClick={(event) => {
                try {
                  event.currentTarget.showPicker()
                } catch {
                  // The native date control remains the fallback.
                }
              }}
              aria-invalid={Boolean(errors.date)}
              aria-describedby={`${idPrefix}-date-range${
                errors.date ? ` ${idPrefix}-date-error` : ''
              }`}
              required
            />
          </div>
          <p className="field-hint" id={`${idPrefix}-date-range`}>
            This week: {formatLocalDate(activityWeek.start)} to{' '}
            {formatLocalDate(activityWeek.end)}.
          </p>
          {errors.date && (
            <p className="field-error" id={`${idPrefix}-date-error`} role="alert">
              {errors.date}
            </p>
          )}
        </div>

        <div className="field">
          <label htmlFor={`${idPrefix}-time`}>Start time (optional)</label>
          <input
            id={`${idPrefix}-time`}
            type="time"
            value={draft.startTime ?? ''}
            onChange={(event) =>
              setDraft({ ...draft, startTime: event.target.value || null })
            }
          />
        </div>

        <div className="field">
          <label htmlFor={`${idPrefix}-duration`}>
            Expected duration (minutes)
          </label>
          <input
            id={`${idPrefix}-duration`}
            type="number"
            min="1"
            max="600"
            step="1"
            value={draft.expectedDurationMinutes || ''}
            onChange={(event) =>
              setDraft({
                ...draft,
                expectedDurationMinutes: Number(event.target.value),
              })
            }
            aria-invalid={Boolean(errors.duration)}
            aria-describedby={
              errors.duration ? `${idPrefix}-duration-error` : undefined
            }
          />
          {errors.duration && (
            <p
              className="field-error"
              id={`${idPrefix}-duration-error`}
              role="alert"
            >
              {errors.duration}
            </p>
          )}
        </div>

        <div className="field">
          <label htmlFor={`${idPrefix}-intensity`}>Expected intensity</label>
          <select
            id={`${idPrefix}-intensity`}
            value={draft.intensity}
            onChange={(event) =>
              setDraft({
                ...draft,
                intensity: event.target
                  .value as (typeof TRAINING_INTENSITIES)[number],
              })
            }
          >
            {TRAINING_INTENSITIES.map((intensity) => (
              <option key={intensity}>{intensity}</option>
            ))}
          </select>
        </div>

        <ActivitySpecificFields
          value={draft}
          idPrefix={idPrefix}
          sportError={errors.sport}
          onChange={setDraft}
        />

        {canLogNow && (
          <label className="check-choice activity-form__continue field--full">
            <input
              type="checkbox"
              checked={continueToLog}
              onChange={(event) => setContinueToLog(event.target.checked)}
            />
            <span>
              <strong>Log it now</strong>
              <small>Continue to Quick Log after adding.</small>
            </span>
          </label>
        )}

        <div className="form-actions field--full training-form-actions">
          <button className="primary-action" type="submit">
            {mode === 'edit' ? 'Save changes' : 'Add activity'}
          </button>
          <button className="secondary-action" type="button" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </form>
    </TrainingScreenFrame>
  )
}

type SportSpecificFieldsProps = {
  details: SportSpecificDetails
  idPrefix: string
  onChange: (details: SportSpecificDetails) => void
}

function SportSpecificFields({
  details,
  idPrefix,
  onChange,
}: SportSpecificFieldsProps) {
  switch (details.category) {
    case 'Martial arts':
      return (
        <div className="quick-log__sport-fields">
          <div className="field">
            <label htmlFor={`${idPrefix}-martial-session-type`}>
              Session type
            </label>
            <select
              id={`${idPrefix}-martial-session-type`}
              value={details.sessionType}
              onChange={(event) => {
                const sessionType = event.target
                  .value as (typeof MARTIAL_ARTS_SESSION_TYPES)[number]
                onChange({
                  ...details,
                  sessionType,
                  sparringIntensity:
                    sessionType === 'Sparring'
                      ? details.sparringIntensity ?? 'Technical'
                      : undefined,
                })
              }}
            >
              {MARTIAL_ARTS_SESSION_TYPES.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          </div>

          {details.sessionType === 'Sparring' && (
            <div className="field">
              <label htmlFor={`${idPrefix}-sparring-intensity`}>
                Sparring intensity
              </label>
              <select
                id={`${idPrefix}-sparring-intensity`}
                value={details.sparringIntensity ?? 'Technical'}
                onChange={(event) =>
                  onChange({
                    ...details,
                    sparringIntensity: event.target
                      .value as (typeof SPARRING_INTENSITIES)[number],
                  })
                }
              >
                {SPARRING_INTENSITIES.map((option) => (
                  <option key={option}>{option}</option>
                ))}
              </select>
            </div>
          )}

          <details className="disclosure sport-details field--full">
            <summary>Optional martial arts details</summary>
            <div className="sport-details__body">
              <div className="field">
                <label htmlFor={`${idPrefix}-martial-focus`}>Main focus</label>
                <input
                  id={`${idPrefix}-martial-focus`}
                  type="text"
                  value={details.mainFocus ?? ''}
                  onChange={(event) =>
                    onChange({
                      ...details,
                      mainFocus: optionalText(event.target.value),
                    })
                  }
                  placeholder="For example, checking kicks"
                />
              </div>
            </div>
          </details>
        </div>
      )
    case 'Running':
      return (
        <div className="quick-log__sport-fields">
          <div className="field">
            <label htmlFor={`${idPrefix}-run-type`}>Run type</label>
            <select
              id={`${idPrefix}-run-type`}
              value={details.runType}
              onChange={(event) =>
                onChange({
                  ...details,
                  runType: event.target.value as (typeof RUN_TYPES)[number],
                })
              }
            >
              {RUN_TYPES.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          </div>

          <details className="disclosure sport-details field--full">
            <summary>Optional running details</summary>
            <div className="sport-details__body sport-details__body--grid">
              <div className="field">
                <label htmlFor={`${idPrefix}-distance`}>Distance (km)</label>
                <input
                  id={`${idPrefix}-distance`}
                  type="number"
                  min="0"
                  max="500"
                  step="0.1"
                  value={details.distanceKilometers ?? ''}
                  onChange={(event) =>
                    onChange({
                      ...details,
                      distanceKilometers: event.target.value
                        ? Number(event.target.value)
                        : undefined,
                    })
                  }
                />
              </div>
              <div className="field">
                <label htmlFor={`${idPrefix}-surface`}>Surface</label>
                <select
                  id={`${idPrefix}-surface`}
                  value={details.surface ?? ''}
                  onChange={(event) =>
                    onChange({
                      ...details,
                      surface: event.target.value
                        ? (event.target.value as (typeof RUN_SURFACES)[number])
                        : undefined,
                    })
                  }
                >
                  <option value="">Not specified</option>
                  {RUN_SURFACES.map((option) => (
                    <option key={option}>{option}</option>
                  ))}
                </select>
              </div>
            </div>
          </details>
        </div>
      )
    case 'Gym':
      return (
        <div className="quick-log__sport-fields">
          <div className="field">
            <label htmlFor={`${idPrefix}-gym-focus`}>Training focus</label>
            <select
              id={`${idPrefix}-gym-focus`}
              value={details.trainingFocus}
              onChange={(event) =>
                onChange({
                  ...details,
                  trainingFocus: event.target
                    .value as (typeof GYM_TRAINING_FOCUSES)[number],
                })
              }
            >
              {GYM_TRAINING_FOCUSES.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          </div>

          <details className="disclosure sport-details field--full">
            <summary>Muscle groups and note (optional)</summary>
            <div className="sport-details__body">
              <fieldset className="training-check-fieldset">
                <legend>Main muscle groups used</legend>
                <div className="training-check-grid">
                  {MUSCLE_GROUPS.map((muscleGroup) => (
                    <label className="check-choice" key={muscleGroup}>
                      <input
                        type="checkbox"
                        checked={details.mainMuscleGroups.includes(muscleGroup)}
                        onChange={(event) =>
                          onChange({
                            ...details,
                            mainMuscleGroups: event.target.checked
                              ? [...details.mainMuscleGroups, muscleGroup]
                              : details.mainMuscleGroups.filter(
                                  (item) => item !== muscleGroup,
                                ),
                          })
                        }
                      />
                      <span>{muscleGroup}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="field">
                <label htmlFor={`${idPrefix}-gym-note`}>Short note</label>
                <textarea
                  id={`${idPrefix}-gym-note`}
                  rows={3}
                  value={details.note ?? ''}
                  onChange={(event) =>
                    onChange({
                      ...details,
                      note: optionalText(event.target.value),
                    })
                  }
                />
              </div>
            </div>
          </details>
        </div>
      )
    case 'Football':
      return (
        <div className="quick-log__sport-fields">
          <div className="field">
            <label htmlFor={`${idPrefix}-football-type`}>Session type</label>
            <select
              id={`${idPrefix}-football-type`}
              value={details.sessionType}
              onChange={(event) =>
                onChange({
                  ...details,
                  sessionType: event.target
                    .value as (typeof FOOTBALL_SESSION_TYPES)[number],
                })
              }
            >
              {FOOTBALL_SESSION_TYPES.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          </div>

          <details className="disclosure sport-details field--full">
            <summary>Optional football details</summary>
            <div className="sport-details__body">
              <div className="field">
                <label htmlFor={`${idPrefix}-football-emphasis`}>
                  Physical emphasis
                </label>
                <select
                  id={`${idPrefix}-football-emphasis`}
                  value={details.physicalEmphasis ?? ''}
                  onChange={(event) =>
                    onChange({
                      ...details,
                      physicalEmphasis: event.target.value
                        ? (event.target
                            .value as (typeof FOOTBALL_PHYSICAL_EMPHASES)[number])
                        : undefined,
                    })
                  }
                >
                  <option value="">Not specified</option>
                  {FOOTBALL_PHYSICAL_EMPHASES.map((option) => (
                    <option key={option}>{option}</option>
                  ))}
                </select>
              </div>
            </div>
          </details>
        </div>
      )
    case 'Mobility or recovery':
      return (
        <div className="quick-log__sport-fields">
          <div className="field">
            <label htmlFor={`${idPrefix}-recovery-type`}>Type</label>
            <select
              id={`${idPrefix}-recovery-type`}
              value={details.activityType}
              onChange={(event) =>
                onChange({
                  ...details,
                  activityType: event.target
                    .value as (typeof RECOVERY_ACTIVITY_TYPES)[number],
                })
              }
            >
              {RECOVERY_ACTIVITY_TYPES.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          </div>
        </div>
      )
    case 'Other sport':
      return (
        <div className="quick-log__sport-fields">
          <div className="field">
            <label htmlFor={`${idPrefix}-activity-name`}>Activity name</label>
            <input
              id={`${idPrefix}-activity-name`}
              type="text"
              value={details.activityName}
              onChange={(event) =>
                onChange({ ...details, activityName: event.target.value })
              }
            />
          </div>
          <div className="field">
            <label htmlFor={`${idPrefix}-other-demand`}>
              Main physical demand
            </label>
            <select
              id={`${idPrefix}-other-demand`}
              value={details.mainPhysicalDemand}
              onChange={(event) =>
                onChange({
                  ...details,
                  mainPhysicalDemand: event.target
                    .value as (typeof OTHER_PHYSICAL_DEMANDS)[number],
                })
              }
            >
              {OTHER_PHYSICAL_DEMANDS.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          </div>
          <details className="disclosure sport-details field--full">
            <summary>Optional note</summary>
            <div className="sport-details__body">
              <div className="field">
                <label htmlFor={`${idPrefix}-other-note`}>Short note</label>
                <textarea
                  id={`${idPrefix}-other-note`}
                  rows={3}
                  value={details.note ?? ''}
                  onChange={(event) =>
                    onChange({
                      ...details,
                      note: optionalText(event.target.value),
                    })
                  }
                />
              </div>
            </div>
          </details>
        </div>
      )
  }
}

type QuickLogErrors = {
  duration?: string
  afterSession?: string
  activityName?: string
}

export type QuickLogScreenProps = {
  session: DailySession
  initialValue?: TrainingLogInput
  onSave: (input: TrainingLogInput) => void
  onBack: () => void
}

export function QuickLogScreen({
  session,
  initialValue,
  onSave,
  onBack,
}: QuickLogScreenProps) {
  const idPrefix = useId()
  const [duration, setDuration] = useState(() =>
    String(initialValue?.actualDurationMinutes ?? session.expectedDurationMinutes),
  )
  const [rpe, setRpe] = useState(
    initialValue?.rpe ?? (session.category === 'Mobility or recovery' ? 2 : 5),
  )
  const [afterSession, setAfterSession] = useState<AfterSession | ''>(
    initialValue?.afterSession ?? '',
  )
  const [details, setDetails] = useState<SportSpecificDetails>(
    () =>
      copySportDetails(
        initialValue?.details ??
          session.details ??
          defaultDetails(session.category, session.sessionType, session.sport),
      ),
  )
  const [bodyArea, setBodyArea] = useState(
    initialValue?.discomfort?.bodyArea ?? '',
  )
  const [discomfortNote, setDiscomfortNote] = useState(
    initialValue?.discomfort?.note ?? '',
  )
  const [errors, setErrors] = useState<QuickLogErrors>({})

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const actualDurationMinutes = Number(duration)
    const nextErrors: QuickLogErrors = {}

    if (
      !Number.isFinite(actualDurationMinutes) ||
      actualDurationMinutes < 1 ||
      actualDurationMinutes > 600
    ) {
      nextErrors.duration = 'Enter a duration from 1 to 600 minutes.'
    }
    if (!afterSession) {
      nextErrors.afterSession = 'Choose how you felt after the session.'
    }
    if (details.category === 'Other sport' && !details.activityName.trim()) {
      nextErrors.activityName = 'Enter the activity name.'
    }

    setErrors(nextErrors)
    if (Object.keys(nextErrors).length || !afterSession) return

    const normalizedDetails: SportSpecificDetails =
      details.category === 'Other sport'
        ? { ...details, activityName: details.activityName.trim() }
        : details
    const discomfort =
      afterSession === 'Pain or discomfort'
        ? {
            bodyArea: optionalText(bodyArea),
            note: optionalText(discomfortNote),
          }
        : undefined

    onSave({
      sessionId: session.sessionId,
      date: session.date,
      origin: session.origin,
      category: session.category,
      sport:
        normalizedDetails.category === 'Other sport'
          ? normalizedDetails.activityName
          : session.sport,
      sessionType: detailsSessionType(normalizedDetails),
      actualDurationMinutes,
      rpe,
      afterSession,
      details: normalizedDetails,
      discomfort,
    })
  }

  return (
    <TrainingScreenFrame
      eyebrow="Quick Log"
      title={
        <>
          Record <span>{session.sport}.</span>
        </>
      }
      description="A few useful signals are enough. Adjust the planned duration, then add only the details that matter."
      className="quick-log-screen"
    >
      <form className="quick-log-form" onSubmit={submit} noValidate>
        <div className="quick-log-form__shared">
          <div className="field">
            <label htmlFor={`${idPrefix}-actual-duration`}>
              Duration (minutes)
            </label>
            <input
              id={`${idPrefix}-actual-duration`}
              type="number"
              min="1"
              max="600"
              step="1"
              value={duration}
              onChange={(event) => setDuration(event.target.value)}
              aria-invalid={Boolean(errors.duration)}
              aria-describedby={
                errors.duration ? `${idPrefix}-duration-error` : undefined
              }
            />
            {errors.duration && (
              <p
                className="field-error"
                id={`${idPrefix}-duration-error`}
                role="alert"
              >
                {errors.duration}
              </p>
            )}
          </div>

          <fieldset className="quick-log-rpe field--full">
            <legend>RPE</legend>
            <p className="field-hint">How hard did the whole session feel?</p>
            <div className="quick-log-rpe__options">
              {RPE_VALUES.map((value) => (
                <label key={value}>
                  <input
                    type="radio"
                    name={`${idPrefix}-rpe`}
                    value={value}
                    checked={rpe === value}
                    onChange={() => setRpe(value)}
                  />
                  <span>{value}</span>
                </label>
              ))}
            </div>
            <div className="quick-log-rpe__endpoints" aria-hidden="true">
              <span>1 · Very easy</span>
              <span>10 · Maximum effort</span>
            </div>
          </fieldset>

          <fieldset
            className="quick-log-after field--full"
            aria-describedby={
              errors.afterSession ? `${idPrefix}-after-error` : undefined
            }
          >
            <legend>After session</legend>
            <div className="quick-log-after__options">
              {AFTER_SESSION_OPTIONS.map((option) => (
                <label className="radio-choice" key={option}>
                  <input
                    type="radio"
                    name={`${idPrefix}-after-session`}
                    value={option}
                    checked={afterSession === option}
                    onChange={() => setAfterSession(option)}
                  />
                  <span>{option}</span>
                </label>
              ))}
            </div>
            {errors.afterSession && (
              <p
                className="field-error"
                id={`${idPrefix}-after-error`}
                role="alert"
              >
                {errors.afterSession}
              </p>
            )}
          </fieldset>
        </div>

        {afterSession === 'Pain or discomfort' && (
          <section className="discomfort-fields" aria-labelledby={`${idPrefix}-pain-title`}>
            <div className="discomfort-fields__heading">
              <h2 id={`${idPrefix}-pain-title`}>Pain or discomfort</h2>
              <p>These details are optional.</p>
            </div>
            <div className="field">
              <label htmlFor={`${idPrefix}-body-area`}>Body area</label>
              <input
                id={`${idPrefix}-body-area`}
                type="text"
                value={bodyArea}
                onChange={(event) => setBodyArea(event.target.value)}
                placeholder="For example, left knee"
              />
            </div>
            <div className="field">
              <label htmlFor={`${idPrefix}-discomfort-note`}>Short note</label>
              <textarea
                id={`${idPrefix}-discomfort-note`}
                rows={3}
                maxLength={240}
                value={discomfortNote}
                onChange={(event) => setDiscomfortNote(event.target.value)}
              />
            </div>
            <aside className="pain-guidance field--full">
              <strong>Give your body room to recover.</strong>
              <p>
                Reduce the load if needed. If symptoms are severe, worsening, or
                persist, seek an appropriate professional assessment.
              </p>
            </aside>
          </section>
        )}

        <section
          className="quick-log-sport-section"
          aria-labelledby={`${idPrefix}-sport-details-title`}
        >
          <header>
            <p className="section-label">{session.category}</p>
            <h2 id={`${idPrefix}-sport-details-title`}>Session details</h2>
          </header>
          <SportSpecificFields
            details={details}
            idPrefix={idPrefix}
            onChange={setDetails}
          />
          {errors.activityName && (
            <p className="field-error" role="alert">
              {errors.activityName}
            </p>
          )}
        </section>

        <div className="form-actions training-form-actions">
          <button className="primary-action" type="submit">
            Save training
          </button>
          <button className="secondary-action" type="button" onClick={onBack}>
            Back
          </button>
        </div>
      </form>
    </TrainingScreenFrame>
  )
}

export type WeekUpdatedScreenProps = {
  log: TrainingLog
  loadSummary: WeeklyLoadSummary
  adjustment: WeeklyAdjustment | null
  onAcceptAdjustment: (adjustment: WeeklyAdjustment) => void
  onKeepWeek: (adjustment: WeeklyAdjustment) => void
  onEditWeek: () => void
  onReturnToLab: () => void
}

export function WeekUpdatedScreen({
  log,
  loadSummary,
  adjustment,
  onAcceptAdjustment,
  onKeepWeek,
  onEditWeek,
  onReturnToLab,
}: WeekUpdatedScreenProps) {
  const proposedAdjustment =
    adjustment?.status === 'proposed' ? adjustment : null

  return (
    <TrainingScreenFrame
      eyebrow="Week updated"
      title={
        <>
          Training <span>recorded.</span>
        </>
      }
      description={`Your ${log.sport} session is complete. The rest of your week remains yours to shape.`}
      className="week-updated-screen"
    >
      <p className="week-updated-acknowledgement" role="status">
        Good work. Your session is now part of this week.
      </p>

      <section className="recorded-training-card" aria-labelledby="recorded-title">
        <p className="section-label">What was recorded</p>
        <h2 id="recorded-title">{log.sport}</h2>
        <dl className="training-meta training-meta--compact">
          <div className="training-meta__item">
            <dt>Duration</dt>
            <dd>{log.actualDurationMinutes} min</dd>
          </div>
          <div className="training-meta__item">
            <dt>RPE</dt>
            <dd>{log.rpe} / 10</dd>
          </div>
          <div className="training-meta__item">
            <dt>After session</dt>
            <dd>{log.afterSession}</dd>
          </div>
        </dl>
      </section>

      <section className="weekly-load-card" aria-labelledby="weekly-load-title">
        <p className="section-label">Current weekly load</p>
        <h2 id="weekly-load-title">{loadSummary.label}</h2>
        <p>{loadSummary.loadMessage}</p>
        <strong>{loadSummary.balance}</strong>
        <p>{loadSummary.balanceMessage}</p>
      </section>

      {proposedAdjustment ? (
        <section
          className="adjustment-preview"
          aria-labelledby="adjustment-title"
        >
          <p className="section-label">Suggested adjustment</p>
          <h2 id="adjustment-title">{proposedAdjustment.summary}</h2>
          <p>{proposedAdjustment.reason}</p>
          <div className="adjustment-change">
            <span>Proposed change</span>
            <strong>
              {proposedAdjustment.change.sport} on{' '}
              {proposedAdjustment.change.weekday}
              {proposedAdjustment.change.targetDate && (
                <>
                  {' '}
                  (<time dateTime={proposedAdjustment.change.targetDate}>
                    {formatLocalDate(proposedAdjustment.change.targetDate)}
                  </time>)
                </>
              )}
            </strong>
            <p>
              Reduce from {proposedAdjustment.change.fromDurationMinutes} to{' '}
              {proposedAdjustment.change.toDurationMinutes} minutes.
            </p>
          </div>
          <p className="adjustment-preview__control-note">
            Nothing changes unless you accept this adjustment. Dojo Sessions
            stay fixed.
          </p>
          <button
            className="primary-action flow-primary"
            type="button"
            onClick={() => onAcceptAdjustment(proposedAdjustment)}
          >
            Accept adjustment
            <span aria-hidden="true">-&gt;</span>
          </button>
          <div className="training-secondary-actions training-secondary-actions--split">
            <button
              className="secondary-action"
              type="button"
              onClick={() => onKeepWeek(proposedAdjustment)}
            >
              Keep my week
            </button>
            <button className="text-action" type="button" onClick={onEditWeek}>
              Edit myself
            </button>
          </div>
        </section>
      ) : (
        <section className="week-balance-result">
          <h2>{loadSummary.isBalanced ? 'Your week still looks balanced.' : 'Keep listening to your recovery.'}</h2>
          <p>
            {loadSummary.isBalanced
              ? 'No adjustment is suggested from this session.'
              : 'No automatic change has been made. You can adjust the week whenever you need to.'}
          </p>
          <button
            className="primary-action flow-primary"
            type="button"
            onClick={onReturnToLab}
          >
            Return to The Lab
            <span aria-hidden="true">-&gt;</span>
          </button>
        </section>
      )}
    </TrainingScreenFrame>
  )
}
