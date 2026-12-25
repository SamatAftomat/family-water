import { ADMIN_ID, endpoint, read, requireValid, snapshot, telegram } from './_shared.js'

async function groupInfo(db, group, id) {
  const members = await read(db.from('family_members').select('user_id').eq('family_id', group.id).eq('status','accepted'))
  const users = await read(db.from('users').select('id,first_name,share_progress,is_banned').in('id', members.map(m => m.user_id)))
  const list = await Promise.all(users.map(async u => {
    const member = { id: u.id, name: u.first_name }
    if (!u.share_progress || u.is_banned) return member
    const s = await snapshot(db, u.id)
    return { ...member, percent: Math.min(100, Math.floor(s.total*100/s.goal)),
      week: s.week.filter(d => d.goal && d.total >= d.goal).length }
  }))
  return { ...group, manage: group.owner_id === id || id === ADMIN_ID, members: list }
}

export default endpoint(async (db, me, action, payload) => {
  const { familyId, memberId } = payload
  const name = typeof payload.name === 'string' ? payload.name.trim() : ''
  if (action === 'list') {
    const links = await read(db.from('family_members').select('family_id,status').eq('user_id', me.id))
    if (!links.length) return { groups: [] }
    const groups = await read(db.from('families').select('id,name,owner_id').in('id', links.map(l => l.family_id)))
    return { groups: await Promise.all(groups.map(group =>
      links.some(l => l.family_id === group.id && l.status === 'accepted')
        ? groupInfo(db, group, me.id) : { id: group.id, name: group.name, pending: true })) }
  }
  if (action === 'create' || action === 'rename') requireValid(name && name.length <= 60, 'Проверь название')
  if (action === 'create') {
    await read(db.rpc('create_water_family', { p_owner: me.id, p_name: name }))
    return { ok: true }
  }
  requireValid(/^[a-zA-Z0-9-]{1,64}$/.test(String(familyId)) && familyId)
  const links = () => db.from('family_members')
  if (action === 'accept' || action === 'decline') {
    const change = action === 'accept' ? links().update({ status:'accepted' }) : links().delete()
    await read(change.eq('family_id', familyId).eq('user_id', me.id).eq('status','pending').select().single())
    return { ok: true }
  }
  const group = await read(db.from('families').select('id,name,owner_id').eq('id', familyId).single())
  if (action === 'support' || action === 'invite') {
    requireValid(Number.isSafeInteger(memberId) && memberId > 0 && memberId !== me.id, 'Проверь Telegram ID')
    const members = await read(links().select('user_id,status').eq('family_id', familyId).in('user_id',[me.id,memberId]))
    const accepted = id => members.some(m => m.user_id === id && m.status === 'accepted')
    requireValid(accepted(me.id), 'Нет доступа', 403)
    const target = await read(db.from('users').select('id,is_banned').eq('id', memberId).maybeSingle())
    requireValid(target && !target.is_banned, 'Попроси участника сначала открыть бота')
    if (action === 'invite') {
      requireValid(!members.some(m => m.user_id === memberId), 'Приглашение уже есть или участник в семье')
      await read(links().insert({ family_id: familyId, user_id: memberId, role:'member', status:'pending' }))
      try {
        await telegram('sendMessage', { chat_id: memberId, text: me.first_name + ' приглашает тебя в «' + group.name + '». Открой раздел «Семья».' })
      } catch { return { notice:'Приглашение в приложении. Telegram не доставил сообщение.' } }
    } else {
      requireValid(accepted(memberId), 'Нет доступа', 403)
      const cutoff = new Date(Date.now()-3600000).toISOString()
      const claim = await read(db.from('users').update({ support_at:new Date().toISOString() }).eq('id',me.id)
        .or('support_at.is.null,support_at.lt.' + cutoff).select('id'))
      requireValid(claim.length, 'Поддержку можно отправлять раз в час')
      await telegram('sendMessage', { chat_id: memberId, text:'🌿 ' + me.first_name + ' передаёт тебе привет. Хорошего дня!' })
    }
    return { ok:true }
  }
  requireValid(group.owner_id === me.id || me.id === ADMIN_ID, 'Нет доступа', 403)
  if (action === 'delete') await read(db.rpc('delete_water_family', { p_family: String(group.id) }))
  else if (action === 'rename') await read(db.from('families').update({ name }).eq('id', group.id))
  else if (action === 'kick') {
    requireValid(Number.isSafeInteger(memberId) && memberId !== group.owner_id)
    await read(links().delete().eq('family_id', group.id).eq('user_id', memberId))
  } else requireValid(false)
  return { ok:true }
})