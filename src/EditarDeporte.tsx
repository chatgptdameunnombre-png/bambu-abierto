import { useState } from 'react'
import { Sheet } from './Sheet'
import type { Activity, AppData } from './lib/model'
import { DEPORTES, deportePorId, editarDeporte, nombreDeporte } from './lib/deportes'
import { haptic } from './lib/haptic'

type Commit = (update: (d: AppData) => AppData) => void
const CON_KM = ['correr', 'caminar', 'bici', 'nadar', 'senderismo', 'remo', 'patinar']

export function EditarDeporte({ act, commit, onClose, onMessage }: { act: Activity; commit: Commit; onClose: () => void; onMessage: (t: string) => void }) {
  const [dep, setDep] = useState(act.deporte ?? '')
  const [min, setMin] = useState(String(act.minutes ?? (act.seconds ? Math.round(act.seconds / 60) : 30)))
  const [km, setKm] = useState(act.km ? String(act.km) : '')
  const [nota, setNota] = useState(act.nota ?? '')
  const conocido = !!deportePorId(act.deporte)
  const conKm = CON_KM.includes(dep) || !!act.km
  const minN = Number(min), kmN = Number(km.replace(',', '.'))
  const valido = Number.isFinite(minN) && minN >= 1 && minN <= 1440 && (!km || (Number.isFinite(kmN) && kmN >= 0 && kmN <= 500))
  function guardar() {
    if (!valido) return
    haptic([10, 20, 10])
    commit(d => editarDeporte(d, act.id, { deporte: dep, minutos: minN, km: km && conKm ? kmN : 0, nota }))
    onMessage('Listo, quedó guardado.')
    onClose()
  }
  return <Sheet title="Editar actividad" onClose={onClose}>
    <div className="d-editar-dep">
      <label className="d-field">Deporte<select className="d-input" value={dep} onChange={e => setDep(e.target.value)}>
        {!conocido && <option value={act.deporte ?? ''}>{nombreDeporte(act)}</option>}
        {DEPORTES.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
      </select></label>
      <div className="d-editar-dep-fila">
        <label className="d-field">Minutos<input className="d-input" inputMode="numeric" value={min} onChange={e => setMin(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))} aria-label="Minutos" /></label>
        {conKm && <label className="d-field">Km<input className="d-input" inputMode="decimal" value={km} placeholder="0" onChange={e => setKm(e.target.value.replace(/[^0-9.,]/g, '').slice(0, 6))} aria-label="Kilómetros" /></label>}
      </div>
      <label className="d-field">Nota<input className="d-input" value={nota} maxLength={80} placeholder="Ej. con mi hijo, con subidas" onChange={e => setNota(e.target.value)} aria-label="Nota" /></label>
      <button type="button" className="d-btn green wide" disabled={!valido} onClick={guardar}>Guardar</button>
    </div>
  </Sheet>
}
