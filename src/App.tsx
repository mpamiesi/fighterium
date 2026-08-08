import { useState, type FormEvent } from 'react'

const FIGHTER_NAME_STORAGE_KEY = 'fighterium.fighterName'

function readStoredFighterName(): string {
  try {
    return window.localStorage.getItem(FIGHTER_NAME_STORAGE_KEY)?.trim() ?? ''
  } catch {
    return ''
  }
}

function storeFighterName(fighterName: string): boolean {
  try {
    window.localStorage.setItem(FIGHTER_NAME_STORAGE_KEY, fighterName)
    return true
  } catch {
    return false
  }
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
  onComplete: (fighterName: string) => boolean
}

function InitializationScreen({ onComplete }: InitializationScreenProps) {
  const [fighterName, setFighterName] = useState('')
  const [errorMessage, setErrorMessage] = useState('')

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const normalizedName = fighterName.trim()

    if (!normalizedName) {
      setErrorMessage('Enter a fighter name using at least one visible character.')
      return
    }

    if (!onComplete(normalizedName)) {
      setErrorMessage(
        'Fighterium could not save your fighter in this browser. Try again.',
      )
    }
  }

  return (
    <section className="initializer" aria-labelledby="initializer-title">
      <div className="initializer__panel">
        <p className="eyebrow">Initialization sequence / 01</p>
        <h1 id="initializer-title" className="initializer__title">
          Name your <span>fighter.</span>
        </h1>
        <p className="hero__description">
          Choose the name that will identify you inside the Lab. You can change
          it later.
        </p>

        <form className="initializer__form" onSubmit={handleSubmit}>
          <label htmlFor="fighter-name">Fighter name</label>
          <input
            id="fighter-name"
            name="fighterName"
            type="text"
            value={fighterName}
            onChange={(event) => {
              setFighterName(event.target.value)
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
          <button className="primary-action" type="submit">
            Create my fighter
            <span aria-hidden="true">-&gt;</span>
          </button>
        </form>
      </div>
    </section>
  )
}

type ReadyScreenProps = {
  fighterName: string
  onRestart: () => void
}

function ReadyScreen({ fighterName, onRestart }: ReadyScreenProps) {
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
          Your Fighterium profile is ready for its first training session.
        </p>
        <button className="secondary-action" type="button" onClick={onRestart}>
          Return to entrance
        </button>
      </div>
    </section>
  )
}

type Screen = 'landing' | 'initialize' | 'ready'

function App() {
  const [fighterName, setFighterName] = useState(readStoredFighterName)
  const [screen, setScreen] = useState<Screen>(
    fighterName ? 'ready' : 'landing',
  )

  function completeInitialization(name: string): boolean {
    if (!storeFighterName(name)) {
      return false
    }

    setFighterName(name)
    setScreen('ready')
    return true
  }

  function restart() {
    setScreen('landing')
  }

  return (
    <main className="landing">
      <header className="landing__header">
        <BrandMark label="Fighterium" />
        <span className="status">
          <span className="status__dot" aria-hidden="true" />
          Lab online
        </span>
      </header>

      {screen === 'landing' && (
        <LandingScreen onInitialize={() => setScreen('initialize')} />
      )}
      {screen === 'initialize' && (
        <InitializationScreen onComplete={completeInitialization} />
      )}
      {screen === 'ready' && (
        <ReadyScreen fighterName={fighterName} onRestart={restart} />
      )}
    </main>
  )
}

export default App
