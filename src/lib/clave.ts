export type ClaveFin = { salt: string; hash: string; iter: number }

const ITER = 150000
const ABIERTA = 'bambu.finanzas.abierta'
const FALLOS = 'bambu.finanzas.fallos'
export const MIN_CLAVE = 4
export const ESPERA_MS = 30000
export const FUERA_MS = 60000

const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b)))
const deB64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0)) as Uint8Array<ArrayBuffer>

async function derivar(clave: string, salt: Uint8Array<ArrayBuffer>, iter: number): Promise<string> {
  const llave = await crypto.subtle.importKey('raw', new TextEncoder().encode(clave.normalize('NFC')), 'PBKDF2', false, ['deriveBits'])
  return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, llave, 256))
}

export async function crearClave(clave: string): Promise<ClaveFin> {
  if (clave.length < MIN_CLAVE) throw new Error('corta')
  const salt = crypto.getRandomValues(new Uint8Array(16))
  return { salt: b64(salt), hash: await derivar(clave, salt, ITER), iter: ITER }
}

export async function revisarClave(clave: string, c: ClaveFin): Promise<boolean> {
  if (!clave) return false
  const h = await derivar(clave, deB64(c.salt), c.iter)
  let dif = h.length ^ c.hash.length
  for (let i = 0; i < Math.max(h.length, c.hash.length); i++) dif |= (h.charCodeAt(i) || 0) ^ (c.hash.charCodeAt(i) || 0)
  return dif === 0
}

export function cleanClave(v: unknown): ClaveFin | undefined {
  if (!v || typeof v !== 'object') return undefined
  const { salt, hash, iter } = v as Record<string, unknown>
  const b = (s: unknown, n: number) => typeof s === 'string' && s.length === n && /^[A-Za-z0-9+/]+=*$/.test(s)
  return b(salt, 24) && b(hash, 44) && typeof iter === 'number' && Number.isInteger(iter) && iter >= 100000 && iter <= 2000000 ? { salt: salt as string, hash: hash as string, iter } : undefined
}

const leer = (k: string) => { try { return sessionStorage.getItem(k) } catch { return null } }
const escribir = (k: string, v: string | null) => { try { if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v) } catch { /* sin sesión queda cerrada */ } }

export const finanzasAbierta = () => leer(ABIERTA) === '1'
export function abrirFinanzas() { escribir(ABIERTA, '1'); escribir(FALLOS, null) }
export function cerrarFinanzas() { escribir(ABIERTA, null) }

export function esperaRestante(ahora = Date.now()): number {
  const f = leer(FALLOS)
  if (!f) return 0
  const [n, desde] = f.split(':').map(Number)
  return n >= 5 ? Math.max(0, desde + ESPERA_MS - ahora) : 0
}
export function anotarFallo(ahora = Date.now()) {
  const f = leer(FALLOS)
  const n = f ? Number(f.split(':')[0]) || 0 : 0
  escribir(FALLOS, `${n >= 5 && esperaRestante(ahora) === 0 ? 1 : n + 1}:${ahora}`)
}
