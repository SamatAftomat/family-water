import { createClient } from '@supabase/supabase-js'
import { createHmac, timingSafeEqual } from 'node:crypto'

export const ADMIN_ID = 6556768668
export const stages = ['Семечко', 'Росток', 'Молодое растение', 'Цветущее растение', 'Небольшой сад']
const thresholds = [0, 1, 6, 14, 30]
export const database = () => createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)

export function matches(value, expected) {
  if (!expected || typeof value !== 'string') return false
  const a = Buffer.from(value), b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

export function requireValid(condition, message = 'Проверь данные', status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status })
}

export function authenticate(raw) {
  const params = new URLSearchParams(raw)
  const hash = params.get('hash')
  params.delete('hash')
  params.sort()
  const check = [...params].map(([key, value]) => key + '=' + value).join('\n')
  const key = createHmac('sha256', 'WebAppData').update(process.env.TELEGRAM_BOT_TOKEN).digest()
  const age = Date.now()/1000 - Number(params.get('auth_date'))
  requireValid(matches(hash, createHmac('sha256', key).update(check).digest('hex')) &&
    age >= -60 && age <= 86400, 'Открой приложение заново через Telegram', 403)
  const user = JSON.parse(params.get('user'))
  requireValid(Number.isSafeInteger(user?.id) && user.id > 0, 'Нет пользователя Telegram', 403)
  return user
}

export async function read(query) {
  const { data, error } = await query
  if (error) throw new Error('Ошибка базы данных')
  return data
}

export async function profile(db, user) {
  const lookup = () => db.from('users').select('id,first_name,weight_kg,water_goal_ml,diamonds,is_banned,keyboard_visible,zone,share_progress,reminders,reminder_times,quiet_start,quiet_end,muted_day').eq('id', user.id).maybeSingle()
  let row = await read(lookup())
  if (!row) {
    await read(db.from('users').upsert({
      id: user.id, first_name: user.first_name || 'Пользователь', username: user.username || null,
      water_goal_ml: 2100
    }, { onConflict: 'id', ignoreDuplicates: true }))
    row = await read(lookup())
  }
  requireValid(!row.is_banned, 'Доступ ограничен', 403)
  return row
}

export function endpoint(run) {
  return async (req, res) => {
    if (req.method !== 'POST') return res.status(405).end()
    try {
      const { initData, action, payload = {} } = req.body || {}
      const user = authenticate(initData)
      const db = database()
      const me = await profile(db, user)
      return res.status(200).json(await run(db, me, action, payload))
    } catch (error) {
      return res.status(error.status || 500).json({ error: error.status ? error.message : 'Не удалось выполнить запрос. Обнови данные.' })
    }
  }
}

export function garden(state) {
  const stage = thresholds.findLastIndex(min => state.points >= min)
  return { ...state, stage, title: stages[stage], next: stages[stage+1], remaining: thresholds[stage+1] - state.points || 0 }
}

export async function snapshot(db, id) {
  return garden(await read(db.rpc('water_state', { p_user_id: id })))
}

export async function record(db, id, amount, key) {
  requireValid(Number.isInteger(amount) && amount >= 1 && amount <= 2000, 'Введи от 1 до 2000 мл')
  return garden(await read(db.rpc('record_water_log', { p_user_id: id, p_amount_ml: amount, p_request: key })))
}

export async function undo(db, id, logId) {
  requireValid(/^[1-9]\d{0,18}$/.test(String(logId)))
  return garden(await read(db.rpc('undo_water', { p_user_id: id, p_log: String(logId) })))
}

export async function telegram(method, body) {
  const response = await fetch('https://api.telegram.org/bot' + process.env.TELEGRAM_BOT_TOKEN + '/' + method, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000)
  })
  if (!response.ok || !(await response.json()).ok) throw new Error('Ошибка Telegram')
}

export function localTime(zone, now = new Date()) {
  const stamp = now.toLocaleString('sv-SE', { timeZone: zone })
  return { day: stamp.slice(0,10), time: stamp.slice(11,16) }
}