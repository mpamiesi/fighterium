import { generateWeeklyProtocol, sortDojoSessions } from './domain.ts'
import { EMPTY_STATE } from './storage.ts'
import type {
  DojoSession,
  Experiment,
  FighterProfile,
  FighteriumState,
  ProtocolDose,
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
  if (!state.profile) return state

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
