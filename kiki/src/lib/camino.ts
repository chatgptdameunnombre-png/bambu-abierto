import type { DuoIconName } from '../DuoIcons'
import { activeHabits, modulesOf, type AppData } from './model'
import { habitOn, tasksFor } from './jardin'
import { avanceRutina, clockOf, lockActive, routineFor } from './rutina'
import { readOn } from './lectura'
import { XP } from './xp'
import { mananaDe } from './sueno'
import { walkDone, walkLabel, walkProgress, WALK_KM, WALK_MIN } from './cardio'

export type Kind = 'manana' | 'train' | 'walk' | 'list' | 'read' | 'bible' | 'food'
export type State = 'done' | 'now' | 'todo' | 'locked' | 'missed'
export type PathNode = { kind: Kind; label: string; sub?: string; icon: DuoIconName; state: State; partial?: number; xp: number; live?: boolean }

const EXTRAS: Kind[] = ['manana', 'food']

export type Item = { id: string; label: string; done: boolean; auto: boolean; kind: 'habit' | 'task'; late?: boolean }
export function listItems(data: AppData, day: string, today: string): Item[] {
  const habits: Item[] = activeHabits(data.settings).filter(h => h.when !== 'manana').map(h => ({ id: h.id, label: h.label, done: habitOn(data, h, day), auto: habitOn(data, h, day) && !(data.habits[day] ?? []).includes(h.id), kind: 'habit' }))
  const tasks: Item[] = (day === today
    ? data.tasks.filter(t => t.status !== 'archived' && ((t.status !== 'done' && t.dueDate && t.dueDate <= today) || (t.status === 'done' && t.completedOn === today && (!t.dueDate || t.dueDate <= today))))
    : tasksFor(data, day)).map(t => ({ id: t.id, label: t.text, done: t.status === 'done' && t.completedOn === day, auto: false, kind: 'task', late: !!t.dueDate && t.dueDate < today && t.status !== 'done' }))
  return [...habits, ...tasks]
}

export const cuenta = (n: PathNode) => !EXTRAS.includes(n.kind)
export function dayNodes(data: AppData, day: string, today: string): PathNode[] {
  const mods = modulesOf(data.settings)
  const future = day > today
  const out: PathNode[] = []
  const morning = mananaDe(data, day)
  if (morning.total) {
    const done = morning.contestadas >= morning.total, faltan = morning.total - morning.contestadas
    out.push({ kind: 'manana', label: 'Buenos días', sub: future ? `${morning.total} preguntas` : done || day < today ? `${morning.logradas} de ${morning.total}` : `${faltan} ${faltan === 1 ? 'pregunta' : 'preguntas'}`, icon: 'sol', state: future ? 'locked' : done ? 'done' : day < today ? 'missed' : 'todo', partial: morning.contestadas / morning.total, xp: 0 })
  }
  const rt = mods.training ? routineFor(data, day) : null
  if (rt) {
    const p = avanceRutina(data, day, rt)
    const done = p.hecha
    const locked = day === today && lockActive(data, today, clockOf(Date.now()))
    out.push({ kind: 'train', label: rt.title, sub: future ? `${rt.items.length} ejercicios` : done ? p.corta ? `Sesión de ${p.corta} min` : 'Completa' : `${p.done} de ${p.total} series${locked ? ' · redes bloqueadas' : ''}`, icon: locked && !done ? 'candado' : 'pesa', state: future ? 'locked' : done ? 'done' : day < today ? 'missed' : 'todo', partial: done ? 1 : p.total ? p.done / p.total : 0, xp: XP.routine })
  }
  if (data.settings.walkDaily) {
    const done = walkDone(data, day), got = walkLabel(data, day)
    out.push({ kind: 'walk', label: 'Caminar', sub: future ? `${WALK_MIN} min o ${WALK_KM} km` : done ? got : got ? `Llevas ${got}` : `${WALK_MIN} min o ${WALK_KM} km`, icon: 'caminar', state: future ? 'locked' : done ? 'done' : day < today ? 'missed' : 'todo', partial: walkProgress(data, day), xp: 10 })
  }
  const items = listItems(data, day, today)
  if (items.length) {
    const d = items.filter(i => i.done).length
    out.push({ kind: 'list', label: 'Tu lista', sub: future ? `${items.length} cosas` : `${d} de ${items.length}`, icon: 'lista', state: future ? 'locked' : d === items.length ? 'done' : day < today ? 'missed' : 'todo', partial: d / items.length, xp: XP.habit * items.length })
  }
  if (mods.reading) {
    const done = readOn(data, day)
    out.push({ kind: 'read', label: '¿Leíste?', sub: future ? 'Lectura' : done ? 'Sí leíste' : 'Anota tu lectura', icon: 'libro', state: future ? 'locked' : done ? 'done' : day < today ? 'missed' : 'todo', xp: XP.read })
  }
  if (mods.bible) {
    const done = data.bible.some(m => m.day === day)
    out.push({ kind: 'bible', label: 'Biblia', sub: future ? 'Un capítulo' : done ? 'Leíste hoy' : 'Un capítulo', icon: 'libro', state: future ? 'locked' : done ? 'done' : day < today ? 'missed' : 'todo', xp: XP.read })
  }
  const comidas = mods.food ? data.meals.filter(m => m.day === day).length : 0
  if (mods.food && (comidas || day >= today)) out.push({ kind: 'food', label: 'Comida', sub: comidas ? `${comidas} ${comidas === 1 ? 'comida anotada' : 'comidas anotadas'}` : 'Anota lo que comes', icon: 'plato', state: future ? 'locked' : comidas ? 'done' : 'todo', xp: 0 })
  if (day === today) {
    const i = out.findIndex(n => n.state === 'todo')
    if (i >= 0) out[i] = { ...out[i], state: 'now' }
  }
  return out
}
