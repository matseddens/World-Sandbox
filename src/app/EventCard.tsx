import { useEffect, useRef } from 'react'
import { monthOfYear, yearOf } from '../contracts/state.ts'
import type { PendingCard } from './readState.ts'

/**
 * Un evento que espera al jugador. Recibe el foco, así se responde con el
 * teclado, pero deja mirar la isla antes de decidir.
 */
export function EventCard({ card, onAnswer }: { card: PendingCard; onAnswer: (eventId: string, optionId: string) => void }) {
  const dialog = useRef<HTMLElement>(null)
  // Un doble clic no tiene que mandar dos respuestas. Va en una referencia porque el segundo puede llegar antes de redibujar.
  const answered = useRef(false)

  useEffect(() => {
    const before = document.activeElement
    dialog.current?.focus()
    return () => {
      if (before instanceof HTMLElement && before.isConnected) before.focus()
    }
  }, [])

  return (
    <section className="card" role="dialog" aria-labelledby="card-where" aria-describedby="card-text" tabIndex={-1} ref={dialog}>
      <p className="card__where" id="card-where">
        <span className="swatch" style={{ background: card.color }} />
        {card.community}, año {yearOf(card.month)}, mes {monthOfYear(card.month)}
      </p>
      <p className="card__text" id="card-text">
        {card.text}
      </p>
      <div className="card__options">
        {card.options.map((option) => (
          <button
            key={option.id}
            onClick={() => {
              if (answered.current) return
              answered.current = true
              onAnswer(card.eventId, option.id)
            }}
          >
            {option.text}
          </button>
        ))}
      </div>
    </section>
  )
}
