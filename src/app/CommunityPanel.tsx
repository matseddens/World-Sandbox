import type { Scenario, ScenarioFaction } from '../contracts/scenario.ts'
import type { FactionState, Priority } from '../contracts/state.ts'
import { averageTraits } from '../simulation/measure.ts'
import { leaderLine } from './readState.ts'

interface CommunityPanelProps {
  scenario: Scenario
  info: ScenarioFaction
  faction: FactionState
  month: number
  open: boolean
  onToggle: () => void
  /** Solo en la comunidad del jugador; en las demás se mira. */
  onPriority?: (priority: Priority) => void
}

/** Cómo es una comunidad ahora: quién conduce, su carácter y a qué le da prioridad. */
export function CommunityPanel({ scenario, info, faction, month, open, onToggle, onPriority }: CommunityPanelProps) {
  const { recurso, viviendas } = scenario.vocabulario
  const priorities: [Priority, string][] = [
    ['alimento', recurso],
    ['construccion', viviendas],
  ]
  const traits = averageTraits(faction)
  const isEmpty = faction.groups.length === 0

  return (
    <section className="community">
      <h2>
        <button className="community__head" aria-expanded={open} onClick={onToggle}>
          <span className="swatch" style={{ background: info.color }} />
          {info.name}
          <span className="community__arrow" aria-hidden="true">
            {open ? '▾' : '▸'}
          </span>
        </button>
      </h2>

      {open && isEmpty && <p className="community__leader">No queda nadie.</p>}
      {open && !isEmpty && (
        <>
          <p className="community__leader">
            <span>Conduce</span> {leaderLine(scenario, faction, month) ?? 'nadie por ahora'}
          </p>

          {scenario.rasgos.map((trait) => {
            const value = Math.round(traits[trait.id])
            return (
              <div className="trait" key={trait.id}>
                <span className="trait__low">{trait.bajo}</span>
                <span className="trait__name">{trait.nombre}</span>
                <span className="trait__high">{trait.alto}</span>
                <div
                  className="trait__bar"
                  role="meter"
                  aria-label={trait.nombre}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={value}
                  aria-valuetext={`${value} de 100, entre «${trait.bajo}» y «${trait.alto}»`}
                  title={`${value} de 100`}
                >
                  <i style={{ width: `${value}%`, background: info.color }} />
                </div>
              </div>
            )
          })}

          <div className="community__priority" role="group" aria-label={`Prioridad de ${info.name}`}>
            <span>Prioridad</span>
            {onPriority ? (
              priorities.map(([priority, label]) => (
                <button key={priority} aria-pressed={faction.priority === priority} onClick={() => onPriority(priority)}>
                  {label}
                </button>
              ))
            ) : (
              <strong>{priorities.find(([priority]) => priority === faction.priority)?.[1]}</strong>
            )}
          </div>
        </>
      )}
    </section>
  )
}
