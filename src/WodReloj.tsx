import { useEffect, useRef, useState } from 'react'
import { mmss, porRonda, wodTexto, type Wod } from './lib/wod'
import { chime, useNow, useWakeLock } from './ui'
import { haptic } from './lib/haptic'

const PREP = 5

export function WodReloj({ wod, onGuardar, onCerrar }: { wod: Wod; onGuardar: (total: number) => void; onCerrar: () => void }) {
  useWakeLock(true)
  const [fase, setFase] = useState<'intro' | 'prep' | 'corre' | 'fin'>('intro')
  const [desde, setDesde] = useState(0)
  const [rondas, setRondas] = useState(0)
  const [extra, setExtra] = useState(0)
  const now = useNow(fase === 'prep' || fase === 'corre', 250)
  const pasados = desde ? Math.max(0, (now - desde) / 1000) : 0
  const prep = Math.max(0, Math.ceil(PREP - pasados))
  const quedan = Math.max(0, Math.ceil(wod.seg - pasados))
  const sono = useRef(0)
  const r = porRonda(wod)
  const partes = wod.partes.map(p => `${p.reps} ${p.ej.toLowerCase()}`).join(', ')

  useEffect(() => {
    if (fase !== 'prep') return
    if (prep <= 0) { chime(); setDesde(Date.now()); setFase('corre'); return }
    if (prep <= 3 && sono.current !== prep) { sono.current = prep; haptic(40) }
  }, [fase, prep])
  useEffect(() => {
    if (fase === 'corre' && quedan <= 0) { chime(); haptic([60, 80, 60]); setFase('fin') }
  }, [fase, quedan])

  const sumar = () => { haptic([20, 40, 20]); setRondas(n => n + 1) }
  const total = rondas * r + extra

  return <div className="d-runner" role="dialog" aria-label={`${wod.nombre} con reloj`}>
    <header className="d-run-top">
      <button type="button" className="d-x" onClick={onCerrar} aria-label="Cerrar">×</button>
      <span className="d-libre-tag">{wod.nombre} · {Math.round(wod.seg / 60)} min</span>
      <span className="d-run-count">{fase === 'corre' || fase === 'fin' ? `${rondas} ${rondas === 1 ? 'ronda' : 'rondas'}` : ''}</span>
    </header>
    {fase === 'intro' && <div className="d-run-body">
      <h2 className="d-run-title">{wod.nombre} con reloj</h2>
      <p className="d-run-target">1 ronda = {partes}.</p>
      <p className="d-hint">Corren {Math.round(wod.seg / 60)} minutos. Cada vez que termines una ronda, toca el círculo. Al final te pregunto si te quedaron repeticiones sueltas.</p>
      <p className="d-hint">Con reloj no cuenta para récords ni retos: esos son con la cámara.</p>
    </div>}
    {fase === 'prep' && <div className="d-run-body">
      <p className="d-eyebrow">Prepárate</p>
      <div className="d-dial gold-solid"><strong>{prep}</strong><small>empieza con {wod.partes[0].ej.toLowerCase()}</small></div>
    </div>}
    {fase === 'corre' && <div className="d-run-body">
      <p className="d-wod-reloj" aria-live="off">{mmss(quedan)}</p>
      <button type="button" className="d-dial green tap" onClick={sumar} aria-label={`Llevas ${rondas} rondas. Toca para sumar una`}>
        <strong>{rondas}</strong><small>{rondas === 1 ? 'ronda' : 'rondas'} · toca +1</small>
      </button>
      <p className="d-run-target">1 ronda = {partes}</p>
      {rondas > 0 && <button type="button" className="d-link" onClick={() => { haptic(8); setRondas(n => Math.max(0, n - 1)) }}>Quitar una ronda</button>}
    </div>}
    {fase === 'fin' && <div className="d-run-body">
      <p className="d-eyebrow">¡Tiempo!</p>
      <h2 className="d-run-title">{wodTexto(wod, total)}</h2>
      <p className="d-hint">¿Te quedaron repeticiones sueltas de la última ronda?</p>
      <div className="d-adjust">
        <button type="button" className="d-btn white" onClick={() => setExtra(n => Math.max(0, n - 1))} aria-label="Menos una">−</button>
        <div className="d-dial green small"><strong>{extra}</strong><small>sueltas</small></div>
        <button type="button" className="d-btn white" onClick={() => setExtra(n => Math.min(r - 1, n + 1))} aria-label="Más una">+</button>
      </div>
      <button type="button" className="d-link" onClick={() => setRondas(n => n + 1)}>Me faltó marcar una ronda</button>
    </div>}
    <footer className="d-run-foot">
      {fase === 'intro' && <button type="button" className="d-btn green wide" onClick={() => { haptic(10); sono.current = 0; setDesde(Date.now()); setFase('prep') }}>Empezar</button>}
      {fase === 'prep' && <button type="button" className="d-btn white wide" onClick={() => { setDesde(0); setFase('intro') }}>Cancelar</button>}
      {fase === 'corre' && <button type="button" className="d-btn white wide" onClick={() => setFase('fin')}>Terminar ya</button>}
      {fase === 'fin' && <button type="button" className="d-btn green wide" disabled={total <= 0} onClick={() => onGuardar(total)}>Guardar {wodTexto(wod, total)}</button>}
    </footer>
  </div>
}
