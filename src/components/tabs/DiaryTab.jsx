import { useState, useEffect } from 'react'
import { request } from '../../lib/api'

export default function History({ state, busy, change }) {
  const [date,setDate] = useState('')
  const [past,setPast] = useState(null)
  const [error,setError] = useState(false)
  const day = date || state.today
  useEffect(() => {
    let active = true
    if (day !== state.today) request('history',{ day }).then(s => {
      if (active) { setPast(s); setError(false) }
    }).catch(() => { if (active) setError(day) })
    return () => { active=false }
  },[day,state])
  const logs = day === state.today ? state.logs : past?.day === day ? past.logs : null
  const sum = state.week.reduce((n,d) => n+d.total,0)
  const max = Math.max(state.goal,...state.week.map(d => d.total))
  return <>
    <section>
      <h2>Последние 7 дней</h2>
      <p>{sum} мл всего · {Math.round(sum/7)} мл в среднем за день</p>
      <div className="chart">{state.week.map(d =>
        <button key={d.day} aria-pressed={day === d.day} onClick={() => setDate(d.day)}>
          <small>{d.total}</small><i style={{ height:Math.max(3,96*d.total/max) }}/>{d.day.slice(-2)}
        </button>)}</div>
    </section>
    <section>
      <label>Дневник<input type="date" value={day} max={state.today} onChange={e => setDate(e.target.value)}/></label>
      {error === day && day !== state.today ? 'Не удалось открыть день' : !logs ? 'Загрузка…' : !logs.length ? 'Записей пока нет' : <>
        <h2>{logs.reduce((n,l) => n+l.amount,0)} мл за день</h2>
        {logs.map(log => <div key={log.id} className="row line"><span>{log.time}</span><b>{log.amount} мл</b>
          <button disabled={busy} onClick={async () => {
            if (window.confirm('Удалить запись ' + log.amount + ' мл за ' + day + '?') && await change('delete_log',{ logId:log.id })) setPast(null)
          }}>Удалить</button></div>)}
      </>}
    </section>
  </>
}