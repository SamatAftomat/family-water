import { useEffect, useState } from 'react'
import { request, showToast } from '../../lib/api'

const family = (action,payload) => request(action,payload,'family-action')
export default function Family({ me,onSettings }) {
  const [groups,setGroups] = useState(null)
  const [busy,setBusy] = useState(false)
  const [revision,setRevision] = useState(0)
  const [error,setError] = useState(false)
  useEffect(() => {
    let active = true
    async function load() {
      if (document.hidden) return
      try {
        const data = await family('list')
        if (active) { setGroups(data.groups); setError(false) }
      } catch { if (active) setError(true) }
    }
    load()
    document.addEventListener('visibilitychange',load)
    const interval = setInterval(load,60000)
    return () => { active=false; clearInterval(interval); document.removeEventListener('visibilitychange',load) }
  },[revision])
  async function act(action,group,extra = {}) {
    if (busy) return
    setBusy(true)
    try {
      const result = await family(action,{ familyId:group?.id,...extra })
      showToast(result.notice || ({ support:'Поддержка отправлена', invite:'Приглашение отправлено' }[action] || 'Готово'))
      setRevision(n => n+1)
    } catch (e) { showToast(e.message) }
    finally { setBusy(false) }
  }
  return <fieldset disabled={busy}>
    <p>Мой Telegram ID · {me.id}</p>
    <button onClick={onSettings}>{me.share_progress ? 'Прогресс виден семье' : 'Мой прогресс скрыт'} · Изменить</button>
    {error ? <button onClick={() => setRevision(n => n+1)}>Повторить загрузку</button> : !groups ? <p>Загрузка…</p> : groups.map(g => {
      if (g.pending) return <section key={g.id}><h2>Приглашение в «{g.name}»</h2>
        <div className="row"><button onClick={() => act('accept',g)}>Принять</button><button onClick={() => act('decline',g)}>Отклонить</button></div></section>
      const shared = g.members.filter(m => m.week !== undefined)
      return <section key={g.id}><h2>{g.name}</h2>
        {!!shared.length && <p>За 7 дней вместе достигли цели {shared.reduce((n,m) => n+m.week,0)} из {shared.length*7} раз. Учитываются только открытые результаты.</p>}
        {g.members.map(m => <div key={m.id} className="row line">
          <div><b>{m.name}</b><small>{m.percent === undefined ? 'Прогресс скрыт' : 'Сегодня · ' + m.percent + '%'}</small></div>
          {m.id !== me.id && <button onClick={() => act('support',g,{ memberId:m.id })}>Поддержать</button>}
        </div>)}
        <form className="row" onSubmit={e => { e.preventDefault(); act('invite',g,{ memberId:Number(e.currentTarget.elements.member.value) }) }}>
          <input name="member" required inputMode="numeric" pattern="[0-9]+" placeholder="Telegram ID" aria-label="Telegram ID участника"/>
          <button>Пригласить</button></form>
        {g.manage && <details><summary>Управление семьёй</summary>
          <button onClick={() => { const name=prompt('Новое название',g.name); if(name) act('rename',g,{ name }) }}>Переименовать</button>
          {g.members.filter(m => m.id !== g.owner_id).map(m => <button key={m.id} onClick={() => confirm('Исключить участника?') && act('kick',g,{memberId:m.id})}>Исключить · {m.name}</button>)}
          <button onClick={() => confirm('Удалить группу для всех?') && act('delete',g)}>Удалить группу</button>
        </details>}
      </section>
    })}
    <section><h2>Новая семья</h2><form className="row" onSubmit={e => {
      e.preventDefault()
      act('create',null,{ name:e.currentTarget.elements.group.value })
    }}><input name="group" required maxLength="60" placeholder="Название" aria-label="Название семьи"/><button>Создать</button></form></section>
  </fieldset>
}