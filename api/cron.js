import { database, localTime, matches, read, snapshot, telegram } from './_shared.js'

const minutes = time => Number(time.slice(0,2))*60 + Number(time.slice(3,5))
export function due(u, now) {
  const { day, time } = localTime(u.zone, now)
  const { quiet_start:a, quiet_end:b } = u
  if (u.muted_day === day || (a < b ? time >= a && time < b : time >= a || time < b)) return false
  if (u.last_notified_at && now - Date.parse(u.last_notified_at) < 3*3600000) return false
  return u.reminder_times.some(t => minutes(time) >= minutes(t) && minutes(time)-minutes(t)<15)
}

async function remind(db, user) {
  const now = new Date()
  if (!due(user, now)) return
  const s = await snapshot(db, user.id)
  if (s.total >= s.goal) return
  const away = Date.parse(s.today)-Date.parse(s.last_day || user.created_at.slice(0,10)) >= 7*86400000
  if (away && user.returned_prompt) return
  const stamp = now.toISOString()
  const cutoff = new Date(now.getTime()-15*60000).toISOString()
  const claim = await read(db.from('users').update({ reminder_claim:stamp })
    .eq('id',user.id).eq('reminders',true).or('reminder_claim.is.null,reminder_claim.lt.' + cutoff).select('*').maybeSingle())
  if (!claim || claim.is_banned || !due(claim,now) || (away && claim.returned_prompt)) return
  const current = await snapshot(db,user.id)
  if (current.today !== s.today || current.total >= current.goal || current.last_day !== s.last_day) return
  await telegram('sendMessage', { chat_id:user.id,
    text:away ? '🌿 Сад на месте. Возвращайся к дневнику, когда захочется.' : '💧 Если хочется пить, можно сделать паузу. Записать воду можно прямо здесь.',
    reply_markup:{ inline_keyboard:[[{ text:'Без напоминаний сегодня', callback_data:'mute:' + s.today }]] }
  })
  await read(db.from('users').update({ last_notified_at:stamp, ...(away ? { returned_prompt:true } : {}) }).eq('id',user.id))
}

export default async function handler(req,res) {
  if (!process.env.CRON_SECRET || !matches(req.headers.authorization, 'Bearer ' + process.env.CRON_SECRET)) return res.status(403).end()
  try {
    const db = database()
    // Настройка выполняется отдельно от рассылки, только с серверной авторизацией.
    if (req.method === 'POST' && req.body?.action === 'configure_bot') {
      const url = new URL(process.env.MINI_APP_URL)
      const secret = process.env.TELEGRAM_WEBHOOK_SECRET
      if (url.protocol !== 'https:' || !secret || process.env.VERCEL_ENV !== 'production') return res.status(503).end()
      await telegram('setWebhook', {
        url: new URL('/api/bot',url).href, secret_token:secret,
        allowed_updates:['message','callback_query'], drop_pending_updates:false
      })
      await telegram('setMyCommands', { commands:[
        ['start','Начало работы'],['menu','Показать кнопки'],['hide','Скрыть кнопки'],
        ['today','Вода за сегодня'],['streak','Серия дней'],['garden','Открыть сад'],
        ['history','Последние семь дней'],['help','Краткая помощь']
      ].map(([command,description]) => ({ command,description })) })
      await telegram('setChatMenuButton', { menu_button:{
        type:'web_app',text:'Мой сад',web_app:{ url:url.href }
      } })
      return res.status(200).json({ configured:true })
    }
    let last = 0, failed = 0
    while (true) {
      const users = await read(db.from('users').select('id,zone,muted_day,reminder_times,quiet_start,quiet_end,last_notified_at,returned_prompt,created_at')
        .eq('reminders', true).not('is_banned','is',true).gt('id',last).order('id').limit(100))
      if (!users.length) break
      for (let i=0;i<users.length;i+=5) {
        const results = await Promise.allSettled(users.slice(i,i+5).map(u => remind(db,u)))
        failed += results.filter(r => r.status === 'rejected').length
      }
      last = users.at(-1).id
    }
    return res.status(failed ? 503 : 200).json({ failed })
  } catch { return res.status(503).end() }
}
