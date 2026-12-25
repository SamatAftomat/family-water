import { useEffect, useRef, useState, lazy, Suspense } from 'react'
import { request, showToast } from './lib/api'
import Today from './components/tabs/TodayTab'
import History from './components/tabs/DiaryTab'
import Family from './components/tabs/FamilyTab'
import Settings from './components/modals/SettingsModal'

const Admin = lazy(() => import('./components/tabs/AdminTab'))
const icons = {
  Сегодня:'M12 21C1 21 5 10 12 3C19 10 23 21 12 21ZM9 15Q9 17 11 17',
  История:'M4 20V11M12 20V4M20 20V8',
  Семья:'M15 8a3 3 0 1 1-6 0a3 3 0 1 1 6 0ZM6 20v-1a6 6 0 0 1 12 0v1M18 5q5 3 0 6M6 5q-5 3 0 6M18 14q4 1 4 5M6 14q-4 1-4 5',
  Профиль:'M16 8a4 4 0 1 1-8 0a4 4 0 1 1 8 0ZM4 21a8 7 0 1 1 16 0'
}
function Icon({ name }) {
  return <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d={icons[name]}/></svg>
}

export default function App() {
  const [data,setData] = useState(null)
  const [tab,setTab] = useState('Сегодня')
  const [notice,setNotice] = useState('')
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  const [event,setEvent] = useState({ id:0 })
  const version = useRef(0)
  const locked = useRef(false)
  const pending = useRef(null)

  async function refresh() {
    if (locked.current || document.hidden) return
    const seq = ++version.current
    try {
      const result = await request('home')
      if (seq !== version.current) return
      setData(result)
      if (pending.current && result.state.logs.some(log => log.request === pending.current.requestId)) pending.current = null
      setError('')
    } catch (e) {
      if (seq === version.current) {
        if (e.denied) setData(null)
        setError(e.denied || !window.Telegram?.WebApp?.initData ? e.message : 'Не удалось обновить данные')
      }
    }
  }

  useEffect(() => {
    const tg = window.Telegram?.WebApp
    function theme() {
      const dark = tg?.colorScheme === 'dark'
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
      if (tg?.isVersionAtLeast?.('6.9')) {
        tg.setHeaderColor(dark ? '#102823' : '#f5f9f4')
        tg.setBackgroundColor(dark ? '#102823' : '#f5f9f4')
      }
    }
    theme()
    tg?.ready()
    tg?.expand?.()
    tg?.onEvent('themeChanged', theme)
    tg?.onEvent('activated', refresh)
    let timer
    function toast(e) {
      setNotice(e.detail)
      clearTimeout(timer)
      timer = setTimeout(() => setNotice(''),3200)
    }
    window.addEventListener('notice',toast)
    document.addEventListener('visibilitychange',refresh)
    const interval = setInterval(refresh,45000)
    const initial = setTimeout(refresh,0)
    return () => {
      clearTimeout(initial)
      clearTimeout(timer)
      clearInterval(interval)
      tg?.offEvent('themeChanged', theme)
      tg?.offEvent('activated', refresh)
      document.removeEventListener('visibilitychange',refresh)
      window.removeEventListener('notice',toast)
    }
  }, [])

  useEffect(() => {
    if (!event.id) return
    const reset = setTimeout(() => setEvent({ id:0 }),1500)
    return () => clearTimeout(reset)
  },[event.id])

  async function change(action,payload) {
    if (locked.current) return false
    locked.current = true
    ++version.current
    setBusy(true)
    try {
      const adding = action === 'add'
      if (adding) {
        if (pending.current?.amount !== payload.amount) pending.current = { ...payload, requestId:crypto.randomUUID() }
        payload = pending.current
      }
      const result = await request(action,payload,adding ? 'add-water' : 'user-action')
      if (adding) {
        pending.current = null
        if (!result.duplicate) setEvent({ id:Date.now(), bloom:result.stage > data.state.stage })
        showToast(result.duplicate ? 'Данные обновлены' : result.stage > data.state.stage ? 'Новый этап · ' + result.title : 'Записано ' + payload.amount + ' мл')
      }
      if (action === 'settings') {
        setTab('Сегодня')
        window.scrollTo(0,0)
        showToast('Настройки сохранены')
      } else setData(old => ({ ...old,state:result }))
      setError('')
      return true
    } catch (e) {
      showToast(e.message.startsWith('Введи') || e.message.startsWith('Проверь') ? e.message : 'Проверь результат в истории перед повтором')
      return false
    } finally {
      locked.current = false
      setBusy(false)
      if (action === 'settings' || pending.current) refresh()
    }
  }

  if (!data) return <main className="loading"><h1>🌱 Family Water</h1>{error || 'Открываем сад…'}
    {error && <button onClick={refresh}>Повторить</button>}</main>
  const { me,state,admin } = data
  return <main>
    <header><h1>{tab === 'Сегодня' ? 'Мой сад' : tab}</h1>
      <button className="profile" aria-label="Профиль" onClick={() => { setTab(tab === 'Профиль' ? 'Сегодня' : 'Профиль'); window.scrollTo(0,0) }}><Icon name="Профиль"/></button></header>
    {error && <button onClick={refresh}>{error} · Повторить</button>}
    {tab === 'Сегодня' && <Today {...{ state,event,busy,change }}/>}
    {tab === 'История' && <History {...{ state,busy,change }}/>}
    {tab === 'Семья' && <Family me={me} onSettings={() => setTab('Профиль')}/>}
    {tab === 'Профиль' && <Settings {...{ me,admin,busy,change }} onAdmin={() => setTab('Управление')}/>}
    {tab === 'Управление' && admin && <Suspense fallback="Загрузка…"><Admin/></Suspense>}
    <nav>{['Сегодня','История','Семья'].map(name =>
      <button key={name} aria-current={tab === name ? 'page' : undefined} onClick={() => { setTab(name); window.scrollTo(0,0) }}>
        <Icon name={name}/>{name}</button>)}</nav>
    {notice && <div role="status">{notice}</div>}
  </main>
}