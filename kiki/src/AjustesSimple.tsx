import { TarjetaVersion } from '../../src/CambiarVersion'
import { localStorage } from './lib/almacen'
import { useEffect, useState } from 'react'
import { modoGarmin } from './lib/reloj'
import { DEPORTES } from './lib/deportes'
import { DIAS } from './lib/bienvenida'
import { conArmado, LUGARES, NIVELES, textoArmado } from './lib/armar'
import { soltarAjuste, verAjuste } from './lib/ajusteAbrir'
import { ArmarSheet } from './ArmarRutina'
import type { Section } from './secciones'
import { supabase } from './lib/supabase'
import { correoVerificado, cuenta, errorDeCuenta, mandarVerificacion, revisarVerificacion, setLocalOnly } from './lib/nube'
import { readScope } from './lib/storage'
import { faltantes, fusionar, resumenLocal } from './lib/fusion'
import { metaDespertar, pasoDe, ponSeccion, suenoApagado } from './lib/adaptar'
import { MetaSueno } from './SuenoHorario'
import { activeHabits, dateKey, modulesOf, type AppData, type Modules } from './lib/model'
import { habitosDeLista } from './lib/manana'
import { anotarEtiqueta } from './lib/etiquetas'
import { nfcUrl, type NfcAction } from './lib/nfc'
import { planOf } from './lib/rutina'
import { CandadoSetup } from './Candado'
import { AvisosSetup, WidgetSetup } from './Widget'
import { LegalCard, mostrarLegal } from './Legal'
import { DuoIcon, type DuoIconName } from './DuoIcons'

type Commit = (update: (d: AppData) => AppData) => void
type Props = {
  data: AppData; commit: Commit; onMessage: (t: string) => void; cloud: boolean
  onExport: () => void; onImport: (file?: File) => void; onSignOut: () => void; onDelete: (password?: string) => Promise<void>
  onIr?: (s: Section) => void
}

type AjusteId = 'perfil' | 'registras' | 'version' | 'rutina' | 'deporte' | 'garmin' | 'redes' | 'comida' | 'finanzas' | 'lista' | 'despertar' | 'amigos' | 'avisos' | 'widget' | 'nfc' | 'cuenta' | 'legal'
type Seccion = { id: AjusteId; grupo: string; icon: DuoIconName; titulo: string; valor: string; explica: string }
const GRUPOS = ['Tú', 'Entreno', 'Tu día', 'Extras', 'Tu cuenta']

const MODS: [keyof Modules, string, DuoIconName][] = [['training', 'Entreno', 'pesa'], ['focus', 'Tareas', 'lista'], ['reading', 'Lectura', 'libro'], ['bible', 'Biblia', 'estrella'], ['food', 'Comida', 'plato'], ['money', 'Finanzas', 'dinero']]

function Toggle({ on, onClick, title, text }: { on: boolean; onClick: () => void; title: string; text?: string }) {
  return <button type="button" className={`d-toggle ${on ? 'on' : ''}`} aria-pressed={on} onClick={onClick}>
    <span><b>{title}</b>{text && <small>{text}</small>}</span><i />
  </button>
}

function nfcPath(action: NfcAction): string {
  return action.tag === 'habit' ? `?nfc=habit&h=${encodeURIComponent(action.habit ?? '')}` : `?nfc=${action.tag}`
}

export function AjustesSimple({ data, commit, onMessage, cloud, onExport, onImport, onSignOut, onDelete, onIr }: Props) {
  const [armar, setArmar] = useState(false)
  const [abierta, setAbierta] = useState<AjusteId | null>(() => verAjuste() as AjusteId | null)
  useEffect(() => { soltarAjuste() }, [])
  const [name, setName] = useState(data.profile.name)
  const [key, setKey] = useState('')
  const [confirm, setConfirm] = useState('')
  const [pass, setPass] = useState('')
  const [verified, setVerified] = useState(() => correoVerificado())
  const [sent, setSent] = useState(false)
  const server = cloud && !!supabase
  const email = cloud ? cuenta.guardada()?.email : ''
  const needPass = cloud && cuenta.proveedor() !== 'google.com'
  const uid = cloud ? cuenta.guardada()?.uid ?? '' : ''
  const [local, setLocal] = useState<AppData | null>(null)
  useEffect(() => {
    if (!uid) return
    let done = ''
    try { done = localStorage.getItem('bambu.local.fusionado') ?? '' } catch { done = '' }
    if (done === uid) return
    readScope('local').then(l => { if (l && l.profile.onboardingComplete && resumenLocal(l).total > 0) setLocal(l) }).catch(() => undefined)
  }, [uid])
  const extra = local ? faltantes(data, local) : 0
  function subirLocal() {
    if (!local || !window.confirm('Se suben a tu cuenta tus series, hábitos, lecturas y tu configuración de este teléfono. Lo que ya está en tu cuenta no se borra.')) return
    commit(d => fusionar(d, local))
    try { localStorage.setItem('bambu.local.fusionado', uid) } catch { return }
    setLocal(null)
    onMessage('Listo: tus datos de antes ya están en tu cuenta.')
  }
  const [busy, setBusy] = useState(false)
  const mods = modulesOf(data.settings)
  const plan = planOf(data)
  const set = (patch: Partial<AppData['settings']>) => commit(d => ({ ...d, settings: { ...d.settings, ...patch } }))
  const fijo = data.settings.deporteFijo
  const setPlan = (patch: Partial<typeof plan>) => set({ train: { ...planOf(data), ...patch } })

  useEffect(() => {
    if (!supabase || !server) return
    supabase.rpc('bambu_nfc_key', { p_rotate: false }).then(({ data: k, error }) => { if (!error && typeof k === 'string') setKey(k) })
  }, [server])
  function copy(action: NfcAction) {
    const url = nfcUrl(window.location.origin, action, key)
    if (!navigator.clipboard) { onMessage(url); return }
    navigator.clipboard.writeText(url).then(() => { anotarEtiqueta(); onMessage('Enlace copiado. Grábalo en la etiqueta con NFC Tools como URL.') }).catch(() => onMessage(url))
  }
  function saveName() {
    const clean = name.trim().slice(0, 40)
    if (!clean || clean === data.profile.name) { setName(data.profile.name); return }
    commit(d => ({ ...d, profile: { ...d.profile, name: clean } }))
    onMessage('Nombre guardado.')
  }
  async function wipe() {
    if (confirm !== 'BORRAR' || busy || (needPass && !pass)) return
    if (!window.confirm(cloud ? 'Se borra tu cuenta y todo lo que tiene en la nube y en este teléfono. No se puede deshacer.' : 'Se borra todo lo de este teléfono y Bambú empieza de cero. No se puede deshacer.')) return
    setBusy(true)
    try { await onDelete(pass) } catch (error) { onMessage(error instanceof Error && error.message ? error.message : 'No se pudo borrar. Intenta otra vez.') } finally { setBusy(false) }
  }

  const tags: { title: string; where: string; icon: DuoIconName; action: NfcAction }[] = [
    { title: 'Cama', where: 'En la cabecera. Al tenderla tachas tu cama y queda tu hora de despertar.', icon: 'cama', action: { tag: 'cama' } },
    ...(mods.training ? [{ title: 'Piso de entreno', where: 'Donde entrenas. Un toque abre tu rutina, otro la cierra. Solo cuenta con series.', icon: 'pesa' as DuoIconName, action: { tag: 'training' } as NfcAction }] : []),
    ...(mods.reading ? [{ title: 'Lectura', where: 'En tu libro. Un toque empieza, otro termina.', icon: 'libro' as DuoIconName, action: { tag: 'reading' } as NfcAction }] : []),
  ]

  const st = data.settings
  const modoG = modoGarmin(data)
  const habitos = habitosDeLista(data).map(h => h.label)
  const diasRutina = plan.week.filter(Boolean).length
  const nombreDep = fijo ? DEPORTES.find(d => d.id === fijo.id)?.name ?? 'Otro deporte' : ''
  const diasDep = fijo ? DIAS.filter(([d]) => fijo.dias.includes(d)).map(([, l]) => l).join(' y ') : ''
  const usa = MODS.filter(([k]) => mods[k]).map(([, l]) => l)
  const competir = st.modo === 'competir'
  const plan2 = pasoDe(data)
  const secciones: Seccion[] = [
    { id: 'perfil', grupo: 'Tú', icon: 'casa', titulo: 'Tu perfil', valor: `${data.profile.name || 'Sin nombre'}, ${competir ? 'solo competir' : 'hábitos y racha'}`, explica: 'Tu nombre sale en tu jardín y con tus amigos. También eliges si llevas tu racha de cada día o solo quieres competir.' },
    { id: 'registras', grupo: 'Tú', icon: 'lista', titulo: 'Qué registras', valor: usa.length ? usa.join(', ') : 'Nada todavía', explica: 'Prende lo que quieres llevar en Bambú. Lo que apagas se esconde del menú, pero no se borra: si lo vuelves a prender, ahí sigue todo.' },
    { id: 'version', grupo: 'Tú', icon: 'planta', titulo: 'Versión de Bambú', valor: 'Kiki', explica: 'Bambú tiene dos versiones con la misma cuenta. Cámbiate cuando quieras: tus datos son los mismos en las dos.' },
    ...(mods.training ? [
      { id: 'rutina', grupo: 'Entreno', icon: 'pesa', titulo: 'Tu rutina', valor: st.armado ? textoArmado(st.armado) : diasRutina ? `La armaste tú, ${diasRutina} ${diasRutina === 1 ? 'día' : 'días'} a la semana` : 'Sin rutina todavía', explica: 'Bambú arma tu semana con dónde entrenas, cuántos días puedes, cuánto tiempo tienes y tu nivel. Si la rehaces, tus series, tus pesos y tu racha se quedan.' },
      { id: 'deporte', grupo: 'Entreno', icon: 'tenis', titulo: 'Otro deporte', valor: fijo ? `${nombreDep}${diasDep ? `, ${diasDep}` : ''}` : 'Ninguno', explica: 'Si juegas fútbol, corres o haces otro deporte, márcalo con sus días. Esos días tu rutina te pregunta si ya jugaste y se ajusta sola.' },
      { id: 'garmin', grupo: 'Entreno', icon: 'reloj', titulo: 'Reloj Garmin', valor: !st.garmin ? 'No lo uso' : modoG === 'preguntar' ? 'Me pregunta antes de contar' : modoG === 'solas' ? 'Se registran solas' : 'Sin registrar actividades', explica: 'Con la app Bambú en tu reloj, lo que corres, caminas o pedaleas llega solo al terminar. Desde la muñeca también marcas series, hábitos y gastos.' },
    ] as Seccion[] : []),
    ...(mods.training ? [{ id: 'redes', grupo: 'Tu día', icon: 'candado', titulo: 'Tus redes', valor: st.minLibres !== undefined ? `${st.minLibres} min libres al día${plan.lock ? `, se cierran a las ${plan.deadline} si no entrenas` : ''}` : plan.lock ? `Se cierran a las ${plan.deadline} si no entrenas` : 'Sin control', explica: 'Cada día tienes minutos libres para Instagram, TikTok y las que elijas. Los demás los ganas haciendo ejercicio con la cámara. Si a tu hora límite no has entrenado, se cierran hasta que entrenes.' }] as Seccion[] : []),
    ...(mods.food ? [{ id: 'comida', grupo: 'Tu día', icon: 'plato', titulo: 'Comida', valor: st.sinEdad || !st.age ? 'Sin edad' : `${st.age} años`, explica: 'Tu edad ayuda a calcular cuánto te conviene comer al día. Es opcional y solo se usa para eso.' }] as Seccion[] : []),
    ...(mods.money ? [{ id: 'finanzas', grupo: 'Tu día', icon: 'dinero', titulo: 'Finanzas', valor: st.finanzasClave ? 'Se abre con tu contraseña' : st.finanzasGoogle ? 'Se abre con Google' : 'Sin proteger', explica: 'Anota tus gastos, tus pagos fijos y tus metas. Puedes protegerla con contraseña o con Google para que nadie más la abra en tu teléfono.' }] as Seccion[] : []),
    ...(!competir ? [{ id: 'lista', grupo: 'Tu día', icon: 'estrella', titulo: 'Tu lista de cada día', valor: habitos.length ? `${habitos.slice(0, 2).join(', ')}${habitos.length > 2 ? ` y ${habitos.length - 2} más` : ''}` : 'Vacía', explica: 'Son los hábitos que palomeas en Hoy. Cada uno suma a tu racha y a tu jardín. Se agregan, cambian o quitan desde Hoy.' }] as Seccion[] : []),
    ...(!suenoApagado(data) ? [{ id: 'despertar', grupo: 'Tu día', icon: 'sol', titulo: 'Sueño', valor: plan2 ? `Vas a las ${plan2.despertar}, meta ${metaDespertar(data)}` : `Despertar a las ${metaDespertar(data)}, ${st.sleepTarget} h`, explica: 'Tu hora para despertar y cuántas horas quieres dormir. Con eso sale tu hora de dormir. Si te queda lejos, Bambú te lleva de media hora en media hora.' }] as Seccion[] : []),
    { id: 'amigos', grupo: 'Tu día', icon: 'amigos', titulo: 'Amigos', valor: st.sinAmigos ? 'Para después' : 'Prendido', explica: 'Retos, la liga de la semana y ver cómo van tus amigos. Si por ahora no lo quieres, apágalo y se esconde la pestaña.' },
    { id: 'avisos', grupo: 'Extras', icon: 'rayo', titulo: 'Avisos', valor: st.avisos ? `A las ${st.avisos.hora}` : 'Apagados', explica: 'Recordatorios en tu teléfono: tu hora de entrenar, tu racha en riesgo y cuando un amigo te reta. Nada de noche.' },
    { id: 'widget', grupo: 'Extras', icon: 'cofre', titulo: 'Widget', valor: st.widget?.llave ? 'Conectado' : 'Sin conectar', explica: 'Ve tu día en la pantalla de inicio del teléfono y en tu reloj sin abrir Bambú.' },
    { id: 'nfc', grupo: 'Extras', icon: 'etiqueta', titulo: 'Etiquetas NFC', valor: 'Tocar y marcar', explica: 'Pegas una etiqueta en tu cama o donde entrenas y con un toque del teléfono se marca solo.' },
    { id: 'cuenta', grupo: 'Tu cuenta', icon: 'escudo', titulo: 'Cuenta y respaldo', valor: cloud ? email || 'Con cuenta' : 'Sin cuenta, solo en este teléfono', explica: cloud ? 'Tus datos se guardan en tu cuenta y en este teléfono. Aquí bajas un respaldo, cierras sesión o borras tu cuenta.' : 'Tus datos viven solo en este teléfono. Crea una cuenta para no perderlos y baja un respaldo de vez en cuando.' },
    ...(mostrarLegal ? [{ id: 'legal', grupo: 'Tu cuenta', icon: 'libro', titulo: 'Privacidad y términos', valor: 'Qué guardamos y para qué', explica: 'Qué datos guarda Bambú, para qué los usa y cómo pedir que se borren.' }] as Seccion[] : []),
  ]
  const actual = abierta ? secciones.find(x => x.id === abierta) ?? null : null
  function abrir(id: AjusteId | null) { setAbierta(id); window.scrollTo({ top: 0 }) }

  function contenido(id: AjusteId) {
    if (id === 'perfil') return <div className="d-card">
      <label className="d-field">Tu nombre<input className="d-input" value={name} maxLength={40} onChange={e => setName(e.target.value)} onBlur={saveName} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} /></label>
      <label className="d-field">Cómo usas Bambú</label>
      <div className="d-seg">
        <button type="button" className={st.modo !== 'competir' ? 'on' : ''} aria-pressed={st.modo !== 'competir'} onClick={() => set({ modo: undefined })}>Hábitos y racha</button>
        <button type="button" className={st.modo === 'competir' ? 'on' : ''} aria-pressed={st.modo === 'competir'} onClick={() => set({ modo: 'competir' })}>Solo competir</button>
      </div>
      <p className="d-hint left">{st.modo === 'competir' ? 'Sin racha obligatoria ni camino del día: solo tus zonas y Amigos.' : 'Camino del día, objetivos y racha.'}</p>
    </div>
    if (id === 'registras') return <div className="d-card">
      <div className="d-mods">{MODS.map(([k, l, icon]) => <button key={k} type="button" className={`d-mod ${mods[k] ? 'on' : ''}`} aria-pressed={mods[k]} onClick={() => set({ modules: { ...mods, [k]: !mods[k] } })}><DuoIcon name={icon} size={36} off={!mods[k]} /><span>{l}</span></button>)}<button type="button" className={`d-mod ${st.walkDaily ? 'on' : ''}`} aria-pressed={!!st.walkDaily} onClick={() => set({ walkDaily: st.walkDaily ? undefined : true })}><DuoIcon name="caminar" size={36} off={!st.walkDaily} /><span>Caminar</span></button><button type="button" className={`d-mod ${st.sinAmigos ? '' : 'on'}`} aria-pressed={!st.sinAmigos} onClick={() => set({ sinAmigos: data.settings.sinAmigos ? undefined : true })}><DuoIcon name="amigos" size={36} off={!!st.sinAmigos} /><span>Amigos</span></button><button type="button" className={`d-mod ${suenoApagado(data) ? '' : 'on'}`} aria-pressed={!suenoApagado(data)} onClick={() => { const prende = suenoApagado(data); commit(d => ponSeccion(d, prende ? 'preguntar' : 'apagada', dateKey())); if (prende) onIr?.('Sueño') }}><DuoIcon name="luna" size={36} off={suenoApagado(data)} /><span>Sueño</span></button></div>
    </div>
    if (id === 'version') return <TarjetaVersion conCuenta={cloud} />
    if (id === 'rutina') return <>
      <div className="d-card">
        <h2>Así está</h2>
        {st.armado ? <dl className="d-aj-ahora">
          <div><dt>Dónde</dt><dd>{LUGARES.find(l => l.id === st.armado?.lugar)?.label}</dd></div>
          <div><dt>Días</dt><dd>{st.armado.dias} por semana</dd></div>
          <div><dt>Tiempo</dt><dd>{st.armado.minutos} min</dd></div>
          <div><dt>Nivel</dt><dd>{NIVELES.find(n => n.id === st.armado?.nivel)?.label}</dd></div>
        </dl> : <p className="d-aj-dato">{diasRutina ? `La armaste tú: ${diasRutina} ${diasRutina === 1 ? 'día' : 'días'} a la semana.` : 'Todavía no tienes rutina.'}</p>}
        <button type="button" className="d-btn green wide" onClick={() => setArmar(true)}>{st.armado || !diasRutina ? 'Que Bambú la rehaga' : 'Que Bambú me la arme'}</button>
        {onIr && <button type="button" className="d-btn white wide" onClick={() => onIr('Entrenar')}>Cambiar ejercicios</button>}
      </div>
      <div className="d-card">
        <h2>Descanso entre rondas</h2>
        <div className="d-seg">{[0, 30, 60, 90, 120].map(n => <button key={n} type="button" className={plan.restSeconds === n ? 'on' : ''} onClick={() => setPlan({ restSeconds: n })}>{n ? `${n}s` : 'Sin'}</button>)}</div>
      </div>
    </>
    if (id === 'deporte') return <div className="d-card">
      <label className="d-field">Tu otro deporte<select className="d-input" value={fijo?.id ?? ''} onChange={e => set({ deporteFijo: e.target.value ? { id: e.target.value, dias: fijo?.dias ?? [] } : undefined })}>
        <option value="">Ninguno</option>{DEPORTES.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
      </select></label>
      {fijo && <>
        <label className="d-field">Qué días</label>
        <div className="d-chips">{DIAS.map(([d, l]) => <button key={d} type="button" className={fijo.dias.includes(d) ? 'on' : ''} aria-pressed={fijo.dias.includes(d)} onClick={() => set({ deporteFijo: { id: fijo.id, dias: fijo.dias.includes(d) ? fijo.dias.filter(x => x !== d) : [...fijo.dias, d].sort() } })}>{l}</button>)}</div>
        <p className="d-hint left">{fijo.dias.length ? 'Esos días tu rutina te pregunta si jugaste y se ajusta.' : 'Marca qué días lo practicas.'}</p>
      </>}
    </div>
    if (id === 'garmin') return <div className="d-card">
      <Toggle on={!!st.garmin} onClick={() => set({ garmin: st.garmin ? undefined : true })} title="Uso un reloj Garmin" text={st.garmin ? (st.widget?.llave ? 'Al terminar de correr, caminar o andar en bici, llega a Bambú.' : 'Para conectarlo, activa el Widget y pon su código en Bambú del reloj.') : 'Prende esto si tienes la app Bambú en tu reloj.'} />
      {st.garmin && <>
        <label className="d-field">Tus actividades del reloj</label>
        <div className="d-seg">{([['preguntar', 'Preguntarme'], ['solas', 'Solas'], ['no', 'No']] as const).map(([v, l]) => <button key={v} type="button" className={modoG === v ? 'on' : ''} aria-pressed={modoG === v} onClick={() => set({ garminModo: v === 'preguntar' ? undefined : v })}>{l}</button>)}</div>
        <p className="d-hint left">{modoG === 'preguntar' ? 'Te pregunto si es tuya antes de contarla.' : modoG === 'solas' ? 'Se registran solas al terminar.' : 'No registro tus actividades. Series, hábitos y gastos del reloj sí pasan.'}</p>
        <label className="d-field">¿Quién ve tus actividades?</label>
        <div className="d-seg">{([[true, 'Solo yo'], [false, 'Mis amigos']] as [boolean, string][]).map(([v, l]) => <button key={l} type="button" className={!!st.actividadPrivada === v ? 'on' : ''} aria-pressed={!!st.actividadPrivada === v} onClick={() => set({ actividadPrivada: v ? true : undefined })}>{l}</button>)}</div>
        <p className="d-hint left">{st.actividadPrivada ? 'Tus km no salen en la liga.' : 'Tus km de la semana cuentan en la liga con tus amigos.'}</p>
      </>}
    </div>
    if (id === 'redes') return <>
      <div className="d-card">
        <label className="d-field">Hora límite para entrenar<input className="d-input" type="time" value={plan.deadline} onChange={e => e.target.value && setPlan({ deadline: e.target.value })} /></label>
        <Toggle on={plan.lock} onClick={() => setPlan({ lock: !plan.lock })} title="Cerrar redes si no entreno" text="Si a esa hora no has entrenado, Instagram y TikTok no se abren hasta que lo hagas." />
      </div>
      <CandadoSetup data={data} commit={commit} onMessage={onMessage} cloud={cloud} />
    </>
    if (id === 'comida') return <div className="d-card">
      <label className="d-field">Tu edad<input className="d-input num" type="number" inputMode="numeric" min={8} max={99} placeholder="Opcional" value={st.sinEdad ? '' : st.age} onChange={e => { const n = Number(e.target.value); if (n >= 8 && n <= 99) set({ age: n, sinEdad: undefined }) }} /></label>
    </div>
    if (id === 'finanzas') return <div className="d-card">
      <p className="d-aj-dato">{st.finanzasClave ? 'Se abre con tu contraseña y se cierra al salir.' : st.finanzasGoogle ? 'Se abre con tu cuenta de Google y se cierra al salir.' : 'Ahorita cualquiera con tu teléfono puede abrirla.'}</p>
      {onIr && <button type="button" className="d-btn green wide" onClick={() => onIr('Finanzas')}>{st.finanzasClave || st.finanzasGoogle ? 'Ir a Finanzas' : 'Protegerla en Finanzas'}</button>}
    </div>
    if (id === 'lista') return <div className="d-card">
      {habitos.length ? <ul className="d-aj-lista">{habitos.map(h => <li key={h}><DuoIcon name="check" size={22} />{h}</li>)}</ul> : <p className="d-aj-dato">Todavía no tienes hábitos.</p>}
      {onIr && <button type="button" className="d-btn green wide" onClick={() => onIr('Hoy')}>Cambiarla en Hoy</button>}
    </div>
    if (id === 'despertar') return <MetaSueno data={data} commit={commit} today={dateKey()} />
    if (id === 'amigos') return <div className="d-card">
      <Toggle on={!st.sinAmigos} onClick={() => set({ sinAmigos: data.settings.sinAmigos ? undefined : true })} title="Amigos" text={st.sinAmigos ? 'Apagado: la pestaña Amigos está escondida.' : 'Prendido: ves la pestaña Amigos, retos y la liga.'} />
    </div>
    if (id === 'avisos') return <AvisosSetup data={data} commit={commit} onMessage={onMessage} cloud={cloud} />
    if (id === 'widget') return <WidgetSetup data={data} commit={commit} onMessage={onMessage} cloud={cloud} />
    if (id === 'nfc') return <div className="d-card">
      <ol className="d-steps-guide">
        <li><span><b>Compra etiquetas NTAG215</b> (las redondas de pegar). Una por lugar: cabecera de la cama, piso donde entrenas.</span></li>
        <li><span><b>Copia el enlace</b> de cada una aquí abajo. Lleva tu llave, así funciona aunque Safari no tenga sesión.</span></li>
        <li><span><b>Grábala con NFC Tools</b> (gratis): Escribir, Agregar registro, URL, pega el enlace y acerca la etiqueta.</span></li>
        <li><span><b>Pégala y tócala.</b> El iPhone abre Bambú, se marca solo y te dice cuánto XP ganaste.</span></li>
      </ol>
      {!server && <p className="d-hint left red">{cloud ? 'Las etiquetas todavía no se conectan con tu cuenta. Por ahora solo puedes probarlas aquí.' : 'Ahorita estás sin cuenta, así que solo puedes probarlas aquí. Para grabarlas de verdad falta conectar tu cuenta.'}</p>}
      <ul className="d-nfc">{tags.map(t => <li key={t.title}>
        <DuoIcon name={t.icon} size={40} />
        <div><b>{t.title}</b><small>{t.where}</small></div>
        {server ? <button type="button" className="d-btn blue small" disabled={!key} onClick={() => copy(t.action)}>Copiar</button>
          : <a className="d-btn white small" href={nfcPath(t.action)}>Probar</a>}
      </li>)}
        {activeHabits(st).filter(h => h.id !== 'cama' && !/cama/i.test(h.label)).map(h => <li key={h.id}>
          <DuoIcon name="estrella" size={40} />
          <div><b>{h.label}</b><small>Un toque lo marca hecho.</small></div>
          {server ? <button type="button" className="d-btn blue small" disabled={!key} onClick={() => copy({ tag: 'habit', habit: h.id })}>Copiar</button>
            : <a className="d-btn white small" href={nfcPath({ tag: 'habit', habit: h.id })}>Probar</a>}
        </li>)}
      </ul>
      {!server && mods.training && <a className="d-btn white wide" href="?nfc=pause&app=instagram">Probar candado</a>}
    </div>
    if (id === 'legal') return <LegalCard data={data} />
    return <>
      {local && extra > 0 && <div className="d-card d-am-invite">
        <h2>Tus datos de antes</h2>
        <p className="d-hint left">En este teléfono hay {resumenLocal(local).series} series, {resumenLocal(local).dias} días de hábitos y {resumenLocal(local).lecturas} lecturas de antes de tu cuenta. Súbelos para que cuenten en tu nivel y tus tablas.</p>
        <button type="button" className="d-btn green wide" onClick={subirLocal}>Subir a mi cuenta</button>
      </div>}
      {cloud && !verified && <div className="d-card">
        <h2>Confirma tu correo</h2>
        <p className="d-hint left">{sent ? `Te mandamos un correo a ${email}. Toca el enlace y luego regresa aquí. Revisa también spam.` : 'Así puedes entrar también con Google sin perder tu contraseña.'}</p>
        {sent
          ? <button type="button" className="d-btn green wide" onClick={() => { revisarVerificacion().then(ok => { setVerified(ok); onMessage(ok ? 'Correo confirmado.' : 'Todavía no aparece confirmado. Toca el enlace del correo.') }).catch(e => onMessage(errorDeCuenta(e))) }}>Ya lo confirmé</button>
          : <button type="button" className="d-btn blue wide" onClick={() => { mandarVerificacion().then(() => setSent(true)).catch(e => onMessage(errorDeCuenta(e))) }}>Mandar correo de confirmación</button>}
      </div>}
      <div className="d-card">
        <h2>Respaldo</h2>
        <div className="d-col">
          <button type="button" className="d-btn white wide" onClick={onExport}>Descargar respaldo</button>
          <label className="d-btn white wide">Restaurar respaldo<input type="file" accept="application/json" hidden onChange={e => onImport(e.target.files?.[0])} /></label>
          {cloud ? <button type="button" className="d-btn white wide" onClick={onSignOut}>Cerrar sesión</button>
            : <button type="button" className="d-btn green wide" onClick={() => { setLocalOnly(false); window.location.reload() }}>Crear cuenta o entrar</button>}
        </div>
      </div>
      <div className="d-card">
        <h2>{cloud ? 'Borrar mi cuenta' : 'Borrar todo y empezar de cero'}</h2>
        <p className="d-hint left">Antes baja tu respaldo. Para confirmar escribe BORRAR{needPass ? ' y tu contraseña' : ''}.</p>
        {needPass && <input className="d-input" type="password" autoComplete="current-password" value={pass} onChange={e => setPass(e.target.value)} placeholder="Tu contraseña" aria-label="Tu contraseña" />}
        <div className="d-inline">
          <input className="d-input" value={confirm} onChange={e => setConfirm(e.target.value.toUpperCase())} placeholder="BORRAR" aria-label="Escribe BORRAR" />
          <button type="button" className="d-btn red" disabled={confirm !== 'BORRAR' || busy || (needPass && !pass)} onClick={() => void wipe()}>{busy ? 'Borrando' : 'Borrar'}</button>
        </div>
      </div>
    </>
  }

  if (actual) return <section className="d-page d-aj-sub">
    <button type="button" className="d-back-link" onClick={() => abrir(null)}>‹ Ajustes</button>
    <header className="d-aj-hero">
      <span className="d-aj-ico grande"><DuoIcon name={actual.icon} size={46} /></span>
      <h1 className="d-title">{actual.titulo}</h1>
      <p>{actual.explica}</p>
    </header>
    {contenido(actual.id)}
    {armar && <ArmarSheet data={data} reemplaza={plan.week.some(Boolean)} onClose={() => setArmar(false)} onUsar={(week, r) => { commit(d => conArmado(d, week, r)); setArmar(false); onMessage('Listo: tu rutina nueva ya está en Entrenar.') }} />}
  </section>

  return <section className="d-page dos-col d-aj">
    <header className="d-aj-cabeza">
      <h1 className="d-title">Ajustes</h1>
      <p className="d-hint left">Toca una sección para ver cómo funciona y cambiarla.</p>
    </header>
    {GRUPOS.map(g => {
      const filas = secciones.filter(x => x.grupo === g)
      return filas.length ? <div className="d-card d-aj-grupo" key={g}>
        <h2>{g}</h2>
        <ul>{filas.map(x => <li key={x.id}><button type="button" onClick={() => abrir(x.id)}>
          <span className="d-aj-ico"><DuoIcon name={x.icon} size={28} /></span>
          <span className="d-aj-txt"><b>{x.titulo}</b><small>{x.valor}</small></span>
          <i aria-hidden="true">›</i>
        </button></li>)}</ul>
      </div> : null
    })}
  </section>
}
