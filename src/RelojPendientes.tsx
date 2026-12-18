import { useState } from 'react'
import type { Activity, AppData } from './lib/model'
import { dateKey } from './lib/model'
import { shiftDay } from './lib/jardin'
import { confirmarReloj, pendientesReloj, type Respuesta } from './lib/reloj'
import { detalleDeporte, tituloDeporte } from './lib/deportes'
import { haptic } from './lib/haptic'
import { DuoIcon } from './DuoIcons'
import { EditarDeporte } from './EditarDeporte'

type Commit = (update: (d: AppData) => AppData) => void
const AVISO: Record<Respuesta, string> = { si: 'Listo, quedó registrada.', personal: 'Listo, quedó solo para ti.', no: 'Listo, esa no cuenta.' }

export function cuandoReloj(a: Activity, hoy = dateKey()): string {
  const dia = a.day === hoy ? 'Hoy' : a.day === shiftDay(hoy, -1) ? 'Ayer' : new Date(`${a.day}T12:00:00`).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric' }).replace(/^./, c => c.toUpperCase())
  const seg = Number(a.id.slice(6, -3))
  if (!Number.isFinite(seg) || seg < 1.6e9) return dia
  const d = new Date(seg * 1000), h = d.getHours()
  return `${dia}, ${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`
}

export function RelojPendientes({ data, commit, onMessage }: { data: AppData; commit: Commit; onMessage: (t: string) => void }) {
  const [editar, setEditar] = useState<string | null>(null)
  const pend = pendientesReloj(data)
  if (!pend.length) return null
  const lista = [...pend].sort((a, b) => b.id.localeCompare(a.id))
  const privado = !!data.settings.actividadPrivada
  const abierta = editar ? pend.find(a => a.id === editar) : undefined
  const responder = (a: Activity, r: Respuesta) => {
    haptic(r === 'no' ? 8 : [10, 20, 10])
    commit(d => confirmarReloj(d, a.id, r))
    onMessage(AVISO[r])
  }
  return <div className="d-card d-reloj-pend">
    <div className="d-card-head"><h2>Llegó de tu Garmin</h2><DuoIcon name="reloj" size={36} /></div>
    <p className="d-hint left">{lista.length === 1 ? '¿Es tuya? Hasta que la registres no cuenta.' : '¿Son tuyas? Hasta que las registres no cuentan.'}{privado ? '' : ' Solo personal: tus amigos no la ven.'}</p>
    <ul>{lista.slice(0, 5).map(a => <li key={a.id}>
      <button type="button" className="d-reloj-pend-info" onClick={() => { haptic(6); setEditar(a.id) }} aria-label={`Editar ${tituloDeporte(a)}`}>
        <span><b>{tituloDeporte(a)}</b><small>{detalleDeporte(a)}</small><small>{cuandoReloj(a)}</small>{a.nota && <i>{a.nota}</i>}</span>
        <em>{a.nota ? 'Editar' : 'Editar o poner nota'}</em>
      </button>
      <div className={`d-reloj-pend-btns${privado ? ' dos' : ''}`}>
        <button type="button" className="d-btn green small" onClick={() => responder(a, 'si')}>Registrarla</button>
        {!privado && <button type="button" className="d-btn white small" onClick={() => responder(a, 'personal')}>Solo personal</button>}
        <button type="button" className="d-btn white small" onClick={() => responder(a, 'no')}>No</button>
      </div>
    </li>)}</ul>
    {lista.length > 5 && <p className="d-hint left">Y {lista.length - 5} más abajo cuando respondas estas.</p>}
    {abierta && <EditarDeporte act={abierta} commit={commit} onClose={() => setEditar(null)} onMessage={onMessage} />}
  </div>
}
