import { SPEEDS, type Speed } from '../contracts/messages.ts'
import type { Scenario } from '../contracts/scenario.ts'
import { monthOfYear, yearOf } from '../contracts/state.ts'
import { populationOf } from '../simulation/measure.ts'
import type { Simulation } from './useSimulation.ts'

const SPEED_LABELS: Record<Speed, string> = { 1: '×1', 2: '×2', 4: '×4', 12: '×12' }
const SPEED_TITLES: Record<Speed, string> = {
  1: 'Un mes por segundo',
  2: 'Dos meses por segundo',
  4: 'Cuatro meses por segundo',
  12: 'Un año por segundo',
}

/** Reloj de la partida (S02): año y mes, controles de tiempo y números de cada comunidad. */
export function TimePanel({ scenario, simulation }: { scenario: Scenario; simulation: Simulation }) {
  const { snapshot, error, send } = simulation
  if (!snapshot) return null
  const { state, paused, speed } = snapshot
  const lastEvent = state.history[state.history.length - 1]

  return (
    <section className="time" aria-label="Tiempo de la partida">
      <div className="time__clock">
        <span className="time__year">Año {yearOf(state.month)}</span>
        <span className="time__month">mes {monthOfYear(state.month)}</span>
      </div>

      <div className="time__controls">
        <button
          onClick={() => send({ type: paused ? 'reanudar' : 'pausar' })}
          aria-label={paused ? 'Reanudar' : 'Pausar'}
          title={paused ? 'Reanudar' : 'Pausar'}
        >
          {paused ? '▶' : '❚❚'}
        </button>
        <button onClick={() => send({ type: 'avanzar-mes' })} title="Avanzar un mes">
          +1 mes
        </button>
        <button onClick={() => send({ type: 'avanzar-año' })} title="Avanzar un año">
          +1 año
        </button>
      </div>

      <div className="time__speeds" role="group" aria-label="Velocidad">
        {SPEEDS.map((value) => (
          <button
            key={value}
            aria-pressed={value === speed}
            title={SPEED_TITLES[value]}
            onClick={() => send({ type: 'velocidad', monthsPerSecond: value })}
          >
            {SPEED_LABELS[value]}
          </button>
        ))}
      </div>

      <table className="time__factions">
        <thead>
          <tr>
            <th scope="col">Comunidad</th>
            <th scope="col">Gente</th>
            <th scope="col">{scenario.vocabulario.recurso}</th>
            <th scope="col">{scenario.vocabulario.viviendas}</th>
          </tr>
        </thead>
        <tbody>
          {state.factions.map((faction) => {
            const info = scenario.factions.find((candidate) => candidate.id === faction.id)
            return (
              <tr key={faction.id}>
                <th scope="row">
                  <span className="time__swatch" style={{ background: info?.color }} />
                  {info?.name ?? faction.id}
                </th>
                <td>{populationOf(faction)}</td>
                <td>{Math.floor(faction.food)}</td>
                <td>{faction.houses}</td>
              </tr>
            )
          })}
        </tbody>
      </table>

      {lastEvent && (
        <p className="time__event">
          <span>
            Año {yearOf(lastEvent.month)}, mes {monthOfYear(lastEvent.month)}:
          </span>{' '}
          {lastEvent.text}
        </p>
      )}
      {error && <p className="time__error">{error}</p>}
    </section>
  )
}
