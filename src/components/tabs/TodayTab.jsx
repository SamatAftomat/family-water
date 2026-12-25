import { useState } from 'react'
import Garden from '../Garden'

export default function Today({ state:s, event, busy, change }) {
  const [custom,setCustom] = useState(false)
  const percent = Math.floor(s.total * 100 / s.goal)
  const add = amount => change('add',{ amount })
  return <>
    <section className="scene">
      <Garden stage={s.stage} event={event}/>
      <div className="stage"><strong>{s.title}</strong><span>Этап {s.stage+1} из 5</span></div>
    </section>
    <section className="water">
      <div className="row"><div><b className="volume">{s.total}</b> <span>/ {s.goal} мл</span></div><b className="percent">{percent}%</b></div>
      <div className="track"><div style={{ width:Math.min(percent,100)+'%' }}/></div>
      <div className="actions">{[100,200,300].map(n =>
        <button key={n} disabled={busy} onClick={() => add(n)}>+{n}<small>мл</small></button>)}
        <button aria-expanded={custom} disabled={busy} onClick={() => setCustom(!custom)}>＋<small>Свой</small></button>
      </div>
      {custom && <form className="row" onSubmit={async e => {
        e.preventDefault()
        if (await add(Number(e.currentTarget.elements.amount.value))) setCustom(false)
      }}><input name="amount" aria-label="Объём в миллилитрах" placeholder="1–2000 мл" type="number" inputMode="numeric" min="1" max="2000" required autoFocus/>
        <button disabled={busy}>Записать</button></form>}
    </section>
    <div className="growth"><div><b>☀ Серия</b><span>{s.streak} дн.</span></div>
      <details><summary>{s.next ? 'Дальше · ' + s.next : 'Сад вырос'}<small>{s.next ? 'Осталось баллов · ' + s.remaining : 'Все этапы пройдены'} ⓘ</small></summary>
        <p>Один балл за день с записью, ещё один за достижение цели. Серия считает дни подряд с выполненной целью. Во время перерыва сад сохраняется.</p>
      </details></div>
    {s.logs.length > 0 && <div className="row last"><span>{s.logs[0].time} · {s.logs[0].amount} мл</span>
      <button disabled={busy} onClick={() => change('delete_log',{ logId:s.logs[0].id })}>Отменить запись</button></div>}
  </>
}