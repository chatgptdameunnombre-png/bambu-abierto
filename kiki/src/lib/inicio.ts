import type { AppData } from './model'
import type { OnboardingResult } from '../Onboarding'
import { semanaVacia } from './armar'
import { contestaSueno, ponSeccion } from './adaptar'
import { localStorage } from './almacen'

const CLAVE = 'bambu.inicio.pendiente'
const YA_ENTRO = 'bambu.conCuenta'

const conFoto = (body: AppData['body'], day: string): AppData['body'] => body.some(b => b.day === day) ? body.map(b => b.day === day ? { ...b, photos: true } : b) : [...body, { id: day, day, photos: true }]

export function aplicarInicio(d: AppData, r: OnboardingResult, hoy: string): AppData {
  const train = r.competir ? { ...(d.settings.train ?? semanaVacia()), lock: false } : { ...(d.settings.train ?? semanaVacia()), ...(r.entreno ?? {}), ...(r.rutina?.week.some(Boolean) ? { week: r.rutina.week } : {}) }
  const listo: AppData = { ...d, profile: { name: r.name || 'Tú', onboardingComplete: true },
    settings: { ...d.settings, modules: r.modules, ...(r.rutina?.equipo?.length ? { equipment: r.rutina.equipo } : {}), ...(r.rutina?.armado ? { armado: r.rutina.armado } : {}), habits: r.habits, ...(r.age ? { age: r.age } : {}), sinEdad: r.age ? undefined : true, ...(r.deporteFijo ? { deporteFijo: r.deporteFijo } : {}), ...(r.garmin ? { garmin: true } : {}), ...(r.garminModo ? { garminModo: r.garminModo } : {}), ...(r.actividadPrivada ? { actividadPrivada: true } : {}), ...(r.minLibres !== undefined ? { minLibres: r.minLibres } : {}), ...(r.sinAmigos ? { sinAmigos: true } : {}), ...(r.finanzas ? { finanzasAviso: true, ...(r.finanzas.clave ? { finanzasClave: r.finanzas.clave } : {}), ...(r.finanzas.proteger === 'google' ? { finanzasPideGoogle: true } : {}) } : {}), train, walkDaily: r.modules.training ? true : undefined, cardioSetup: true, modo: r.competir ? 'competir' : undefined },
    habits: r.firstVotes.length ? { ...d.habits, [hoy]: [...new Set([...(d.habits[hoy] ?? []), ...r.firstVotes])] } : d.habits,
    ...(r.foto ? { body: conFoto(d.body, r.foto.day) } : {}) }
  return r.sueno ? contestaSueno(listo, r.sueno, hoy) : r.sinSueno ? ponSeccion(listo, 'apagada', hoy) : listo
}

export function guardarInicio(r: OnboardingResult): void { try { localStorage.setItem(CLAVE, JSON.stringify(r)) } catch { void 0 } }
export function borrarInicio(): void { try { localStorage.removeItem(CLAVE) } catch { void 0 } }
export function leerInicio(): OnboardingResult | null {
  try {
    const r = JSON.parse(localStorage.getItem(CLAVE) ?? 'null') as OnboardingResult | null
    return r && typeof r === 'object' && typeof r.name === 'string' && r.modules && typeof r.modules === 'object' && Array.isArray(r.habits) && Array.isArray(r.firstVotes) ? r : null
  } catch { return null }
}

export function yaTuvoCuenta(): boolean { try { return localStorage.getItem(YA_ENTRO) === '1' } catch { return false } }
export function anotarCuenta(): void { try { localStorage.setItem(YA_ENTRO, '1') } catch { void 0 } }
