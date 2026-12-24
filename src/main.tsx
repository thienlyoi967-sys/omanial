import { createRoot } from 'react-dom/client'
import { useEffect, useState, type FormEvent } from 'react'
import { BrowserRouter, Routes, Route, Link, NavLink, useLocation, Navigate, useNavigate, useParams } from 'react-router-dom'
import { createClient, type Session } from '@supabase/supabase-js'
import Writer from './Writer'
import Translate from './Translate'
import Solver from './Solver'
import Coder from './Coder'
import DocumentPage from './Document'
import Ideas from './Ideas'
import { History, Data, Voice, Profile, AdminData, AdminMore, Notifications } from './Extra'
import Slides from './Slides'
import Image from './Image'
import Creator from './Creator'
import { t, aiFetch, applyLang, currentName, LangPicker } from './i18n'
import './index.css'

const url = import.meta.env.VITE_SUPABASE_URL, key = import.meta.env.VITE_SUPABASE_ANON_KEY
applyLang()
const COMING = ['research', 'video']
const Soon = ({ name }: { name: string }) => <div className="card"><h2 className="text-xl font-bold">{name}</h2><p>🚧 {t('soon')}</p></div>
const db = url && key ? createClient(url, key, { global: { fetch: aiFetch } }) : null
type Mod = { slug: string; name: string; enabled: boolean }

function Auth() {
  const [mode, setMode] = useState<'in' | 'up' | 'forgot'>('in')
  const [email, setEmail] = useState(''), [pw, setPw] = useState(''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setMsg('')
    const a = db!.auth
    const { error } = mode === 'in' ? await a.signInWithPassword({ email, password: pw })
      : mode === 'up' ? await a.signUp({ email, password: pw, options: { emailRedirectTo: location.origin } })
      : await a.resetPasswordForEmail(email, { redirectTo: location.origin + '/reset' })
    setMsg(error ? error.message : mode === 'in' ? '' : t('checkmail')); setBusy(false)
  }
  return <div className="login"><form onSubmit={submit} className="card glow w-full max-w-md space-y-4">
    <div className="text-center"><div className="logo text-6xl">∞</div><h1 className="text-3xl font-extrabold">OMNIA AI</h1><p className="text-sm opacity-80">One Platform. Infinite Intelligence.</p></div>
    <div className="grid grid-cols-2 gap-2">{(['in', 'up'] as const).map(k => <button type="button" key={k} className={mode === k ? 'btn' : 'card'} onClick={() => { setMode(k); setMsg('') }}>{t(k === 'in' ? 'login' : 'register')}</button>)}</div>
    <h2 className="text-center text-xl font-bold">{t(mode === 'in' ? 'welcome' : mode === 'up' ? 'newacc' : 'reset')}</h2>
    <input className="in" type="email" required placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} />
    {mode !== 'forgot' && <input className="in" type="password" required minLength={8} placeholder={t('password')} value={pw} onChange={e => setPw(e.target.value)} />}
    <button className="btn w-full" disabled={busy}>{t(mode === 'in' ? 'login' : mode === 'up' ? 'register' : 'sendlink')}</button>
    <p role="status">{msg}</p>
    <button type="button" className="text-sm underline" onClick={() => setMode(mode === 'forgot' ? 'in' : 'forgot')}>{t(mode === 'forgot' ? 'back' : 'forgot')}</button>
  </form><details className="card w-full max-w-md"><summary>🌐 {currentName()}</summary><LangPicker /></details></div>
}

function Reset() {
  const [pw, setPw] = useState(''), [msg, setMsg] = useState('')
  return <form className="card mx-auto mt-16 max-w-sm space-y-3" onSubmit={async e => { e.preventDefault(); const { error } = await db!.auth.updateUser({ password: pw }); setMsg(error?.message ?? '✅') }}>
    <input className="in" type="password" required minLength={8} placeholder={t('password')} value={pw} onChange={e => setPw(e.target.value)} />
    <button className="btn">{t('reset')}</button><p role="status">{msg}</p><Link to="/">{t('home')}</Link>
  </form>
}

const INFO: Record<string, [string, string]> = {
  writer: ['✒️', 'Sáng tạo nội dung, bài luận'], image: ['🖼️', 'Biến ý tưởng thành ảnh'], document: ['📄', 'Báo cáo, kế hoạch'], translate: ['🌐', 'Dịch đa ngôn ngữ'],
  solver: ['🧮', 'Giải Toán, Lý, Hóa'], slides: ['📊', 'Bài thuyết trình'], coder: ['💻', 'Viết code, sửa lỗi'], research: ['🔎', 'Tìm kiếm, tổng hợp'],
  creator: ['🤖', 'Tự tạo AI của bạn'],
  voice: ['🎙️', 'Giọng nói AI'], video: ['🎬', 'Sản xuất video'], data: ['📈', 'Phân tích, biểu đồ'], ideas: ['💡', 'Phát triển ý tưởng'],
}

function Home({ mods }: { mods: Mod[] }) {
  return <div className="space-y-4">
    <header className="hero"><p className="text-lg">{'👋 ' + t('hello')}</p><h1 className="text-3xl font-extrabold sm:text-4xl">{t('ask')}</h1><Link to="/m/writer" className="btn mt-4 inline-block">{'🚀 ' + t('start')}</Link></header>
    <h2 className="text-lg font-bold">{'✨ ' + t('tools')}</h2>
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{mods.map(m => <Link key={m.slug} to={'/m/' + m.slug} className="card tool">
      <span className="text-3xl">{INFO[m.slug]?.[0]}</span><b className="block">{m.name}</b>
      <span className="block text-sm opacity-75">{t(m.slug)}</span>{COMING.includes(m.slug) ? <span className="text-xs text-cyan-300">{t('soon')}</span> : !m.enabled && <span className="text-xs text-amber-300">{t('unset')}</span>}</Link>)}</div>
  </div>
}

function Module({ mods }: { mods: Mod[] }) {
  const { slug } = useParams(), m = mods.find(x => x.slug === slug)
  const [q, setQ] = useState(''), [out, setOut] = useState(''), [busy, setBusy] = useState(false)
  const [hist, setHist] = useState<{ id: string; prompt: string; ai_task_results: { content: string }[] | { content: string } | null }[]>([])
  const load = () => db!.from('ai_tasks').select('id,prompt,ai_task_results(content)').eq('module', slug!).order('created_at', { ascending: false }).limit(10).then(r => setHist((r.data as any) ?? []))
  useEffect(() => { setQ(''); setOut(''); load() }, [slug])
  if (!m) return <p>Không tìm thấy module.</p>
  async function run() {
    setBusy(true); setOut('Đang xử lý…')
    const { data, error } = await db!.functions.invoke('ai-gateway', { body: { module: slug, prompt: q } })
    if (error) { const b = await (error as any).context?.json?.().catch(() => null); setOut('Lỗi: ' + (b?.error ?? error.message)) }
    else setOut(data.content)
    setBusy(false); load()
  }
  const first = (r: any) => (Array.isArray(r) ? r[0] : r)?.content
  return <div className="space-y-3">
    <h2 className="text-2xl font-bold">{m.name}</h2>
    {!m.enabled && <p className="card">Module này chưa được cấu hình.</p>}
    <textarea className="in" rows={6} maxLength={8000} value={q} onChange={e => setQ(e.target.value)} placeholder="Nhập yêu cầu…" />
    <button className="btn" disabled={!m.enabled || busy || !q.trim()} onClick={run}>Thực hiện</button>
    {out && <div className="card whitespace-pre-wrap" role="status">{out}<br />{!busy && <button className="underline" onClick={() => navigator.clipboard.writeText(out)}>Sao chép</button>}</div>}
    <h3 className="font-bold">Lịch sử</h3>
    {hist.map(h => <button key={h.id} className="card block w-full text-left" onClick={() => { setQ(h.prompt); setOut(first(h.ai_task_results) ?? '') }}>{h.prompt.slice(0, 80)}</button>)}
  </div>
}

function Admin() {
  const [list, setList] = useState<Mod[]>([]), [msg, setMsg] = useState('')
  const load = () => db!.from('ai_modules').select('*').order('sort').then(r => setList(r.data ?? []))
  useEffect(() => { load() }, [])
  return <div className="card space-y-2"><h2 className="text-xl font-bold">Quản lý module</h2>{list.map(m => <label key={m.slug} className="flex gap-2">
    <input type="checkbox" checked={m.enabled} onChange={async () => { const { error } = await db!.from('ai_modules').update({ enabled: !m.enabled }).eq('slug', m.slug); setMsg(error?.message ?? 'Đã lưu. Tải lại trang để cập nhật menu.'); load() }} />{m.name}</label>)}<p>{msg}</p></div>
}

function App() {
  const [s, setS] = useState<Session | null | undefined>(undefined)
  const [unread, setUnread] = useState(0)
  const [, setLangTick] = useState(0)
  useEffect(() => { const f = () => setLangTick(x => x + 1); addEventListener('lang', f); return () => removeEventListener('lang', f) }, [])
  const [mods, setMods] = useState<Mod[]>([]), [admin, setAdmin] = useState(false), nav = useNavigate()
  const slug = useLocation().pathname.split('/')[2]
  const on = (k: string) => !!mods.find(m => m.slug === k)?.enabled
  useEffect(() => {
    db!.auth.getSession().then(r => setS(r.data.session))
    const { data } = db!.auth.onAuthStateChange((ev, x) => { setS(x); if (ev === 'PASSWORD_RECOVERY') nav('/reset') })
    return () => data.subscription.unsubscribe()
  }, [])
  useEffect(() => {
    if (!s) return
    const count = async () => { const [n, r] = await Promise.all([db!.from('notifications').select('id').limit(100), db!.from('notification_reads').select('notification_id')]); const seen = new Set((r.data ?? []).map(x => x.notification_id)); setUnread((n.data ?? []).filter(x => !seen.has(x.id)).length) }
    count(); addEventListener('notif', count); return () => removeEventListener('notif', count)
  }, [s?.user.id])
  useEffect(() => {
    if (!s) return
    db!.from('ai_modules').select('*').order('sort').then(r => setMods(r.data ?? []))
    db!.from('user_roles').select('role').eq('user_id', s.user.id).then(r => setAdmin(!!r.data?.some(x => x.role !== 'user')))
  }, [s?.user.id])
  if (s === undefined) return <p className="p-6">Đang tải…</p>
  if (!s) return <Auth />
  return <div className="shell">
    <nav className="side"><Link to="/" className="font-extrabold"><span className="logo text-3xl">∞</span> OMNIA AI</Link>
      <NavLink to="/" end>{'🏠 ' + t('home')}</NavLink>{mods.map(m => <NavLink key={m.slug} to={'/m/' + m.slug}>{INFO[m.slug]?.[0]} {m.name.replace('OMNIA ', '')}</NavLink>)}
      {admin && <NavLink to="/admin">{'👑 ' + t('admin')}</NavLink>}<NavLink to="/language">🌐 {t('language')}</NavLink>
      
      <NavLink to="/notifications">🔔 {t('notif')}{unread > 0 && <b className="ml-1 rounded-full bg-rose-500 px-2 text-xs">{unread}</b>}</NavLink>
      <NavLink to="/profile">{'👤 ' + t('profile')}</NavLink>
      <button onClick={() => { const r = document.documentElement; r.dataset.theme = r.dataset.theme === 'light' ? '' : 'light'; try { localStorage.setItem('theme', r.dataset.theme) } catch {} }}>{'🌓 ' + t('theme')}</button>
      <button onClick={() => db!.auth.signOut()}>{'🚪 ' + t('signout')}</button></nav>
    <main className="min-w-0 p-4">
    <Routes><Route path="/" element={<Home mods={mods} />} /><Route path="/m/writer" element={<Writer db={db!} enabled={!!mods.find(m => m.slug === 'writer')?.enabled} />} /><Route path="/m/translate" element={<Translate db={db!} enabled={!!mods.find(m => m.slug === 'translate')?.enabled} />} /><Route path="/m/solver" element={<Solver db={db!} enabled={!!mods.find(m => m.slug === 'solver')?.enabled} />} /><Route path="/m/coder" element={<Coder db={db!} enabled={!!mods.find(m => m.slug === 'coder')?.enabled} />} /><Route path="/m/document" element={<DocumentPage db={db!} enabled={!!mods.find(m => m.slug === 'document')?.enabled} />} /><Route path="/m/ideas" element={<Ideas db={db!} enabled={!!mods.find(m => m.slug === 'ideas')?.enabled} />} /><Route path="/m/data" element={<Data enabled={on('data')} />} /><Route path="/m/voice" element={<Voice enabled={on('voice')} />} /><Route path="/profile" element={<Profile db={db!} />} /><Route path="/m/slides" element={<Slides db={db!} enabled={on('slides')} />} /><Route path="/m/image" element={<Image db={db!} enabled={on('image')} />} /><Route path="/m/research" element={<Soon name="OMNIA RESEARCH" />} /><Route path="/m/video" element={<Soon name="OMNIA VIDEO" />} /><Route path="/notifications" element={<Notifications db={db!} />} /><Route path="/m/creator" element={<Creator db={db!} enabled={on('creator')} />} /><Route path="/m/creator/:id" element={<Creator db={db!} enabled={on('creator')} />} /><Route path="/language" element={<LangPicker />} /><Route path="/m/:slug" element={<Module mods={mods} />} /><Route path="/reset" element={<Reset />} />
      <Route path="/admin" element={admin ? <><Admin /><AdminData db={db!} /><AdminMore db={db!} /></> : <Navigate to="/" />} /></Routes>
      {['translate', 'solver', 'coder', 'document', 'ideas', 'slides'].includes(slug) && <History key={slug} db={db!} slug={slug} />}
    </main>
  </div>
}

try { document.documentElement.dataset.theme = localStorage.getItem('theme') ?? '' } catch {}
createRoot(document.getElementById('root')!).render(db ? <BrowserRouter><App /></BrowserRouter> : <p className="p-6">Chưa cấu hình Supabase. Hãy tạo file .env theo .env.example.</p>)
