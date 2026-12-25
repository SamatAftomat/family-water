import { useState } from 'react'

export default function Settings({ me, busy, change, admin, onAdmin }) {
  const [form,setForm] = useState({ ...me,water_goal_ml:me.water_goal_ml || 2100 })
  const field = name => ({ value:form[name] ?? '', onChange:e => setForm({ ...form,[name]:e.target.value }) })
  const toggle = name => ({ type:'checkbox',checked:form[name],onChange:e => setForm({ ...form,[name]:e.target.checked }) })
  const zones = [...new Set([me.zone,'UTC',...(Intl.supportedValuesOf?.('timeZone') || [Intl.DateTimeFormat().resolvedOptions().timeZone,'Europe/Moscow','Asia/Almaty'])])]
  const times = form.reminder_times
  return <form onSubmit={e => {
    e.preventDefault()
    const { first_name,weight_kg,water_goal_ml,zone,reminders,reminder_times,quiet_start,quiet_end,share_progress } = form
    change('settings',{ first_name,weight_kg:weight_kg ? Number(weight_kg) : null,water_goal_ml:Number(water_goal_ml),
      zone,reminders,reminder_times,quiet_start,quiet_end,share_progress })
  }}>
    <section>
      <label>Имя<input required maxLength={64} {...field('first_name')}/></label>
      <label>Вес, кг · по желанию<input type="number" min="1" max="999" {...field('weight_kg')}/></label>
      <label>Моя цель, мл<input type="number" required min="1" max="10000" {...field('water_goal_ml')}/></label>
      <p>Цель дня фиксируется с первой записью. Изменения применятся к следующему новому дню.</p>
      <label>Часовой пояс<select {...field('zone')}>{zones.map(z => <option key={z}>{z}</option>)}</select></label>
      <label className="row">Показывать прогресс семье<input {...toggle('share_progress')}/></label>
    </section>
    <section>
      <label className="row">Напоминания в Telegram<input {...toggle('reminders')}/></label>
      {form.reminders && <>
        <p>До трёх раз в день, с интервалом от трёх часов. После достижения цели уведомления прекращаются.</p>
        {times.map((time,i) => <div className="row" key={i}>
          <input type="time" required aria-label={'Напоминание ' + (i+1)} value={time} onChange={e => setForm({ ...form,reminder_times:times.map((t,j) => i===j ? e.target.value : t) })}/>
          {times.length>1 && <button type="button" onClick={() => setForm({ ...form, reminder_times:times.filter((_,j) => j!==i) })}>Убрать</button>}
        </div>)}
        {times.length<3 && <button type="button" onClick={() => setForm({ ...form,reminder_times:[...times,'18:00'] })}>+ Время</button>}
        <h2>Тихие часы</h2><div className="row">
          <label>С<input type="time" required {...field('quiet_start')}/></label>
          <label>До<input type="time" required {...field('quiet_end')}/></label></div>
        <p>После недели без записей придёт только одно приглашение вернуться.</p>
      </>}
    </section>
    <button className="primary" disabled={busy}>Сохранить</button>
    <p>Покупки и достижения сохранены в архиве. Алмазы · {me.diamonds || 0}</p>
    {admin && <button type="button" onClick={onAdmin}>Управление</button>}
  </form>
}