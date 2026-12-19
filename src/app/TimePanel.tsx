import { useState } from 'react'
import { SPEEDS, type Speed } from '../contracts/messages.ts'
import type { Scenario } from '../contracts/scenario.ts'
import { monthOfYear, yearOf } from '../contracts/state.ts'
import { populationOf } from '../simulation/measure.ts'
import { CommunityPanel } from './CommunityPanel.tsx'
import { lastShown } from './readState.ts'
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
  const { snapshot, error, send, restart } = simulation
  // Una comunidad abierta por vez: las dos juntas taparían la isla. En el teléfono empiezan cerradas.
  const [openId, setOpenId] = useState<string | null>(() => (window.matchMedia('(max-width: 640px)').matches ? null : scenario.factions[0].id))
  if (!snapshot) return null
  const { state, paused, speed } = snapshot
  const lastEvent = lastShown(scenario, state.history)
  const waiting = state.pending !== null

  function choosePlayer(player: string | null) {
    restart(player)
    if (player !== null && openId !== null) setOpenId(player)
  }

  return (
    <section className="time" aria-label="Tiempo de la partida">
      <label className="time__player">
        Partida
        <select value={state.player ?? ''} onChange={(event) => choosePlayer(event.target.value || null)}>
          <option value="">Solo mirar</option>
          {scenario.factions.map((faction) => (
            <option key={faction.id} value={faction.id}>
              Jugar: {faction.name}
            </option>
          ))}
        </select>
      </label>

      <div className="time__clock">
        <span className="time__year">Año {yearOf(state.month)}</span>
        <span className="time__month">mes {monthOfYear(state.month)}</span>
        {waiting && <span className="time__waiting">Esperan tu decisión</span>}
      </div>

      <div className="time__controls">
        <button
          onClick={() => send({ type: paused ? 'reanudar' : 'pausar' })}
          aria-label={paused ? 'Reanudar' : 'Pausar'}
          title={paused ? 'Reanudar' : 'Pausar'}
        >
          {paused ? '▶' : '❚❚'}
        </button>
        <button disabled={waiting} onClick={() => send({ type: 'avanzar-mes' })} title="Avanzar un mes">
          +1 mes
        </button>
        <button disabled={waiting} onClick={() => send({ type: 'avanzar-año' })} title="Avanzar un año">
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
                  <span className="swatch" style={{ background: info?.color }} />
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

      {state.factions.map((faction) => {
        const info = scenario.factions.find((candidate) => candidate.id === faction.id)
        return (
          info && (
            <CommunityPanel
              key={faction.id}
              scenario={scenario}
              info={info}
              faction={faction}
              month={state.month}
              open={openId === faction.id}
              onToggle={() => setOpenId(openId === faction.id ? null : faction.id)}
              onPriority={state.player === faction.id ? (priority) => send({ type: 'fijar-prioridad', priority }) : undefined}
            />
          )
        )
      })}

      {lastEvent && (
        <p className="time__event">
          <span className="time__where">
            <i className="swatch" style={{ background: lastEvent.color }} />
            {lastEvent.community}, año {yearOf(lastEvent.month)}, mes {monthOfYear(lastEvent.month)}
          </span>
          {lastEvent.text}
        </p>
      )}
      {error && <p className="time__error">{error}</p>}
    </section>
  )
}
