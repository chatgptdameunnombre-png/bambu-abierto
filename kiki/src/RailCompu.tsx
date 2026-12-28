import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { dateKey, type AppData } from './lib/model'
import { dayScore, gardenStats, GOOD, shiftDay } from './lib/jardin'
import { DAILY_GOAL, xpOn } from './lib/xp'
import { esCompetir } from './lib/modo'
import type { Mood } from './lib/brote'
import { DuoIcon } from './DuoIcons'
import { BroteArt } from './Brote'
import { cuenta, dayNodes, type PathNode } from './lib/camino'
import type { Section } from './secciones'

const LETRA = ['D', 'L', 'M', 'X', 'J', 'V', 'S']
const DESTINO: Record<PathNode['kind'], Section> = { manana: 'Hoy', train: 'Entrenar', walk: 'Hoy', list: 'Hoy', read: 'Hoy', bible: 'Hoy', food: 'Comida' }

export function useAncho(min: number): boolean {
  const consulta = `(min-width: ${min}px)`
  const [si, setSi] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(consulta).matches)
  useEffect(() => {
    const m = window.matchMedia?.(consulta)
    if (!m) return
    const cambio = () => setSi(m.matches)
    cambio()
    m.addEventListener('change', cambio)
    return () => m.removeEventListener('change', cambio)
  }, [consulta])
  return si
}

export function animoDelDia(data: AppData): Mood {
  const pct = dayScore(data, dateKey()).pct
  return pct >= GOOD ? 'orgulloso' : pct >= .4 ? 'feliz' : 'animo'
}

export function ResumenDia({ data, go, lista = true }: { data: AppData; go: (s: Section) => void; lista?: boolean }) {
  const hoy = dateKey()
  const racha = useMemo(() => gardenStats(data, hoy), [data, hoy])
  const nodos = useMemo(() => dayNodes(data, hoy, hoy), [data, hoy])
  const dia = dayScore(data, hoy)
  const xpHoy = xpOn(data, hoy)
  const valen = nodos.filter(cuenta)
  const hechos = valen.filter(n => n.state === 'done').length
  const semana = Array.from({ length: 7 }, (_, i) => shiftDay(hoy, i - 6))
  const pct = Math.min(100, Math.round(dia.pct * 100))
  const meta = Math.round(GOOD * 100)
  return <div className="d-resumen">
    <section className="d-card d-dia-anillo">
      <svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="50" className="fondo" /><circle cx="60" cy="60" r="50" className="valor" pathLength="100" strokeDasharray="100" strokeDashoffset={100 - pct} /></svg>
      <div className="d-dia-anillo-txt"><b>{pct}%</b><span>de tu día</span></div>
      <p>{pct >= meta ? '¡Fuego encendido! Hoy ya cuenta para tu racha.' : `Te falta ${meta - pct}% para encender el fuego de hoy.`}</p>
    </section>
    <section className="d-card d-resumen-card">
      <div className="d-resumen-head"><h2>Meta de hoy</h2><span>{xpHoy} de {DAILY_GOAL} XP</span></div>
      <div className="d-bar gold"><span style={{ width: `${Math.min(100, xpHoy / DAILY_GOAL * 100)}%` }} /></div>
    </section>
    {lista && nodos.length > 0 && <section className="d-card d-resumen-card">
      <div className="d-resumen-head"><h2>Lo de hoy</h2>{valen.length > 0 && <span>{hechos} de {valen.length}</span>}</div>
      <ul className="d-resumen-lista">{nodos.map(n => <li key={n.kind}><button type="button" className={n.state} onClick={() => go(DESTINO[n.kind])}><DuoIcon name={n.state === 'done' ? 'check' : n.icon} size={28} /><span><b>{n.label}</b>{n.sub && <small>{n.sub}</small>}</span></button></li>)}</ul>
    </section>}
    {!esCompetir(data.settings) && <section className="d-card d-resumen-card">
      <div className="d-resumen-head"><h2>Tu racha</h2><span>{racha.current} {racha.current === 1 ? 'día' : 'días'}</span></div>
      <div className="d-streak-week">{semana.map(d => {
        const on = dayScore(data, d).pct >= GOOD
        const escudo = racha.frozen.includes(d)
        return <span key={d} className={`${on ? 'on' : ''} ${d === hoy ? 'today' : ''}`}><DuoIcon name={escudo ? 'escudo' : 'fuego'} size={26} off={!on && !escudo} /><small>{LETRA[new Date(`${d}T12:00:00`).getDay()]}</small></span>
      })}</div>
      <button type="button" className="d-link" onClick={() => go('Historial')}>Mejor racha: {racha.best} {racha.best === 1 ? 'día' : 'días'} · Ver mi jardín</button>
    </section>}
  </div>
}

export function PanelDia({ data, go, onCerrar }: { data: AppData; go: (s: Section) => void; onCerrar: () => void }) {
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar() }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [onCerrar])
  const ir = (s: Section) => { onCerrar(); go(s) }
  return createPortal(<div className="d-panel-fondo" onClick={onCerrar}>
    <aside className="d-panel-dia" role="dialog" aria-modal="true" aria-label="Tu día" onClick={e => e.stopPropagation()}>
      <header className="d-panel-head">
        <BroteArt mood={animoDelDia(data)} size={64} salta={false} />
        <div><b>Tu día</b><span>Cómo vas hoy</span></div>
        <button type="button" className="d-panel-cerrar" onClick={onCerrar} aria-label="Cerrar tu día">×</button>
      </header>
      <ResumenDia data={data} go={ir} />
    </aside>
  </div>, document.body)
}
