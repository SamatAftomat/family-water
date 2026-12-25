import { ADMIN_ID, endpoint, garden, read, requireValid, snapshot, undo } from './_shared.js'

const clock = value => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)

export default endpoint(async (db, me, action, payload) => {
  if (action === 'delete_log') return undo(db, me.id, payload.logId)
  if (action === 'history') {
    requireValid(/^\d{4}-\d{2}-\d{2}$/.test(payload.day))
    return garden(await read(db.rpc('water_state', { p_user_id: me.id, p_day: payload.day })))
  }
  if (action === 'settings') {
    const { first_name, water_goal_ml, zone, reminders, reminder_times, quiet_start, quiet_end, share_progress, weight_kg } = payload
    requireValid(typeof first_name === 'string' && first_name.trim() && first_name.length <= 64)
    requireValid(Number.isInteger(water_goal_ml) && water_goal_ml > 0 && water_goal_ml <= 10000, 'Проверь дневную цель')
    requireValid(weight_kg === null || (Number.isInteger(weight_kg) && weight_kg > 0 && weight_kg <= 999))
    requireValid(typeof zone === 'string' && (zone === 'UTC' || /^[A-Za-z_]+\/[A-Za-z_+0-9/-]+$/.test(zone)), 'Выбери часовой пояс')
    try { new Intl.DateTimeFormat('ru', { timeZone:zone }).format() } catch { requireValid(false, 'Выбери часовой пояс') }
    requireValid(typeof reminders === 'boolean' && typeof share_progress === 'boolean')
    requireValid(clock(quiet_start) && clock(quiet_end) && quiet_start !== quiet_end, 'Проверь тихие часы')
    requireValid(Array.isArray(reminder_times) && reminder_times.length >= 1 && reminder_times.length <= 3 && reminder_times.every(clock))
    await read(db.from('users').update({ first_name: first_name.trim(), water_goal_ml, weight_kg, zone, reminders,
      reminder_times: [...new Set(reminder_times)].sort(), quiet_start, quiet_end, share_progress }).eq('id', me.id))
    return { ok: true }
  }
  requireValid(action === 'home')
  return { me, admin: me.id === ADMIN_ID, state: await snapshot(db, me.id) }
})