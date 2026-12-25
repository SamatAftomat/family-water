import { database, matches, profile, read, record, snapshot, telegram, undo, localTime } from './_shared.js'

const keyboard = {
  keyboard: [['+100','+200','+300'],['Мой день','Мой стрик'],['Мой сад','История'],['Скрыть кнопки']]
    .map(row => row.map(text => ({ text }))),
  resize_keyboard: true, is_persistent: false
}
const aliases = new Map([['мой день','/today'],['мой стрик','/streak'],['мой сад','/garden'],
  ['история','/history'],['скрыть кнопки','/hide'],['меню','/menu'],['помощь','/help']])
const help = 'Отправь 200, +300 или 250 мл.\n/menu — кнопки · /hide — скрыть\n/today — день · /streak — серия\n/garden — сад · /history — история'
export function parse(text) {
  const input = text.trim().toLowerCase()
  if (input.startsWith('/')) return input.split(/[\s@]/)[0]
  if (aliases.has(input)) return aliases.get(input)
  const match = /^\+?([1-9]\d{0,3})(?:[ \t]*мл)?$/.exec(input)
  return match && Number(match[1]) <= 2000 ? Number(match[1]) : null
}

function progress(s) {
  const percent = Math.floor(s.total * 100 / s.goal)
  const n = Math.min(10, Math.floor(percent / 10))
  return '💧 Сегодня ' + s.total + ' / ' + s.goal + ' мл\n' + '▰'.repeat(n) + '▱'.repeat(10-n) + ' ' + percent + '%'
}

async function processUpdate(db, update) {
  const q = update.callback_query
  const message = q ? q.message : update.message
  const user = q ? q.from : message?.from
  if (!Number.isSafeInteger(user?.id) || message?.chat?.type !== 'private' || message.chat.id !== user.id) {
    if (q) await telegram('answerCallbackQuery', { callback_query_id: q.id, text: 'Открой личный чат' })
    return
  }
  const id = user.id
  const send = (text, reply_markup) => telegram('sendMessage', { chat_id: id, text, reply_markup })
  const open = { text: 'Открыть сад', web_app: { url: process.env.MINI_APP_URL } }
  const link = open.web_app.url ? { inline_keyboard: [[open]] } : undefined
  if (q) {
    let text = 'Кнопка недоступна'
    try {
      const me = await profile(db, user)
      const match = /^undo:(\d+)$/.exec(q.data)
      if (match) {
        const s = await undo(db, id, match[1])
        text = s.removed ? 'Отменено · сегодня ' + s.total + ' мл' : 'Запись уже отменена или недоступна'
        if (s.removed) await telegram('editMessageText', { chat_id: id, message_id: message.message_id,
          text: 'Запись отменена\n' + progress(s), reply_markup: link }).catch(() => {})
      } else if (q.data === 'mute:' + localTime(me.zone).day) {
        await read(db.from('users').update({ muted_day: localTime(me.zone).day }).eq('id', id))
        text = 'Сегодня напоминаний больше не будет'
      }
    } finally {
      await telegram('answerCallbackQuery', { callback_query_id: q.id, text })
    }
    return
  }
  if (!message.text || !Number.isSafeInteger(update.update_id)) return
  const me = await profile(db, user)
  const cmd = parse(message.text)
  if (cmd === '/start') return send('Привет! 🌱 Веди дневник воды и выращивай сад.\n' + help,
    me.keyboard_visible ? keyboard : { remove_keyboard: true })
  if (cmd === '/help') return send(help)
  if (cmd === '/menu' || cmd === '/hide') {
    const visible = cmd === '/menu'
    await read(db.from('users').update({ keyboard_visible: visible }).eq('id', id))
    return visible ? send('Выбери действие', keyboard) : send('Кнопки скрыты. Вернуть — /menu', { remove_keyboard: true })
  }
  if (typeof cmd === 'number') {
    const s = await record(db, id, cmd, 'tg:' + update.update_id)
    if (s.duplicate) return
    return send('✅ Записано ' + cmd + ' мл\n' + progress(s) + '\n🌱 ' +
      (s.grew ? 'Твой сад получил прогресс' : 'Твой сад · ' + s.title),
      { inline_keyboard: [[{ text: 'Отменить запись', callback_data: 'undo:' + s.log_id }, ...(link ? [open] : [])]] })
  }
  if (!['/today','/garden','/streak','/history'].includes(cmd)) return send('Отправь только объём от 1 до 2000 мл, например 200. Помощь — /help')
  const s = await snapshot(db, id)
  if (cmd === '/today') return send(progress(s))
  if (cmd === '/streak') return send('🔥 Дней подряд с выполненной целью · ' + s.streak)
  if (cmd === '/history') return send('Последние 7 дней\n' + s.week.map(d => d.day.slice(5).split('-').reverse().join('.') + ' · ' + d.total + ' мл').join('\n'))
  return send('🌱 ' + s.title + '\n' + (s.next ? 'До этапа «' + s.next + '» · ' + s.remaining + ' балл(ов)' : 'Сад вырос!') + '\n' + progress(s), link)
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end()
  if (!matches(req.headers['x-telegram-bot-api-secret-token'], process.env.TELEGRAM_WEBHOOK_SECRET)) return res.status(403).end()
  try {
    await processUpdate(database(), req.body)
    return res.status(200).end()
  } catch (error) {
    return res.status(error.status === 403 ? 200 : 503).end()
  }
}