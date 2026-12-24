import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
// @ts-ignore
import Papa from 'papaparse'

export function History({ db, slug }: { db: SupabaseClient; slug: string }) {
  const [list, setList] = useState<any[]>([])
  const load = () => db.from('ai_tasks').select('id,prompt,status,ai_task_results(content)').eq('module', slug).order('created_at', { ascending: false }).limit(10).then(r => setList(r.data ?? []))
  return <details className="card mt-4" onToggle={e => { if (e.currentTarget.open) load() }}><summary>🕘 Lịch sử</summary>
    {!list.length && <p>Chưa có gì.</p>}
    {list.map(h => <details key={h.id} className="chip mt-2"><summary>{h.prompt.split('\n').pop().slice(0, 80) || h.prompt.slice(0, 80)}</summary>
      <div className="whitespace-pre-wrap">{(Array.isArray(h.ai_task_results) ? h.ai_task_results[0] : h.ai_task_results)?.content ?? h.status}</div></details>)}
  </details>
}

export function Data({ enabled }: { enabled: boolean }) {
  const [rows, setRows] = useState<Record<string, string>[]>([]), [col, setCol] = useState(''), [msg, setMsg] = useState('')
  const cols = rows[0] ? Object.keys(rows[0]) : []
  const num = (v?: string) => v?.trim() ? Number(v) : NaN
  const vals = rows.map(r => num(r[col])).filter(Number.isFinite)
  const max = vals.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
  const sum = vals.reduce((a, b) => a + b, 0)
  function open(f?: File) {
    if (!f) return
    if (f.size > 2_000_000) return setMsg('Tệp tối đa 2 MB.')
    Papa.parse(f, { header: true, skipEmptyLines: true, complete: (r: any) => { setRows(r.data); setCol(''); setMsg(r.data.length + ' dòng. Chọn một cột số (dấu thập phân là dấu chấm).') } })
  }
  if (!enabled) return <p className="card">Module này đang tắt.</p>
  return <div className="space-y-3"><h2 className="text-2xl font-bold">📈 OMNIA DATA</h2>
    <input className="in" type="file" accept=".csv" onChange={e => open(e.target.files?.[0])} /><p>{msg}</p>
    {cols.length > 0 && <select className="in" value={col} onChange={e => setCol(e.target.value)}><option value="">Chọn cột</option>{cols.map(c => <option key={c}>{c}</option>)}</select>}
    {col && !vals.length && <p>Cột này không có số.</p>}
    {vals.length > 0 && <div className="card space-y-1"><p>Số giá trị: {vals.length}. Tổng: {sum.toLocaleString(document.documentElement.lang)}. Trung bình: {(sum / vals.length).toLocaleString(document.documentElement.lang)}</p>
      {vals.slice(0, 30).map((v, i) => <div key={i} className="flex items-center gap-2"><div className={'h-3 rounded ' + (v < 0 ? 'bg-rose-500' : 'bg-cyan-400')} style={{ width: (max ? Math.abs(v) / max * 70 : 0) + '%' }} /><span className="text-xs">{v}</span></div>)}
      {vals.length > 30 && <p className="text-xs">Biểu đồ hiện 30 giá trị đầu.</p>}</div>}
  </div>
}

export function Voice({ enabled }: { enabled: boolean }) {
  const [text, setText] = useState(''), [rate, setRate] = useState(1), [msg, setMsg] = useState('')
  useEffect(() => () => speechSynthesis.cancel(), [])
  function speak() { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'vi-VN'; u.rate = rate; speechSynthesis.speak(u) }
  function listen() {
    const R = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition
    if (!R) return setMsg('Trình duyệt này chưa hỗ trợ nhận diện giọng nói.')
    const r = new R(); r.lang = 'vi-VN'
    r.onresult = (e: any) => setText(t => (t + ' ' + e.results[0][0].transcript).trim())
    r.onerror = (e: any) => setMsg('Lỗi micro: ' + e.error); r.onend = () => setMsg(m => m === 'Đang nghe…' ? '' : m)
    setMsg('Đang nghe…'); r.start()
  }
  if (!enabled) return <p className="card">Module này đang tắt.</p>
  return <div className="space-y-3"><h2 className="text-2xl font-bold">🎙️ OMNIA VOICE</h2>
    <textarea className="in" rows={7} value={text} onChange={e => setText(e.target.value)} placeholder="Nhập văn bản hoặc bấm Ghi âm…" />
    <label className="block">Tốc độ {rate}x<input type="range" min="0.5" max="1.5" step="0.1" value={rate} onChange={e => setRate(+e.target.value)} className="w-full" /></label>
    <div className="flex gap-2"><button className="btn" disabled={!text} onClick={speak}>▶ Đọc</button><button className="card" onClick={() => speechSynthesis.cancel()}>Dừng</button><button className="card" onClick={listen}>🎤 Ghi âm</button></div><p role="status">{msg}</p></div>
}

export function Profile({ db }: { db: SupabaseClient }) {
  const [name, setName] = useState(''), [email, setEmail] = useState(''), [id, setId] = useState(''), [msg, setMsg] = useState('')
  useEffect(() => { db.auth.getUser().then(async ({ data: { user } }) => { if (!user) return; setId(user.id); setEmail(user.email ?? ''); const r = await db.from('profiles').select('display_name').eq('id', user.id).single(); setName(r.data?.display_name ?? '') }) }, [])
  return <div className="card space-y-3"><h2 className="text-xl font-bold">👤 Hồ sơ</h2><p>{email}</p>
    <input className="in" maxLength={60} placeholder="Tên hiển thị" value={name} onChange={e => setName(e.target.value)} />
    <button className="btn" disabled={!id} onClick={async () => { const { error } = await db.from('profiles').update({ display_name: name }).eq('id', id); setMsg(error?.message ?? 'Đã lưu.') }}>Lưu</button>
    <a className="block underline" href="/reset">Đổi mật khẩu</a><p role="status">{msg}</p></div>
}

export function AdminData({ db }: { db: SupabaseClient }) {
  const [d, setD] = useState<{ s: any; u: any[]; l: any[] }>({ s: null, u: [], l: [] }), [msg, setMsg] = useState('')
  useEffect(() => { Promise.all([db.rpc('admin_stats'), db.rpc('admin_users'), db.rpc('admin_logs')]).then(([s, u, l]) => { setMsg(s.error || u.error || l.error ? 'Không tải được. Đã chạy 002_admin.sql chưa?' : ''); setD({ s: s.data, u: u.data ?? [], l: l.data ?? [] }) }) }, [])
  const date = (x: string) => new Date(x).toLocaleString(document.documentElement.lang)
  return <div className="mt-4 space-y-4"><p>{msg}</p>
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{[['Người dùng', 'users'], ['Lượt dùng AI', 'tasks'], ['24 giờ qua', 'today'], ['Lỗi', 'errors']].map(([n, k]) => <div key={k} className="card">{n}<div className="text-2xl font-bold">{d.s?.[k] ?? '—'}</div></div>)}</div>
    <div className="card overflow-x-auto"><b>Người dùng</b>{d.u.map(x => <p key={x.email}>{x.email} · {x.role} · {x.tasks} lượt · {date(x.joined)}</p>)}</div>
    <div className="card overflow-x-auto"><b>Nhật ký</b>{d.l.map((x, i) => <p key={i} className="text-sm">{date(x.at)} · {x.email} · {x.module} · {x.status} {x.error}</p>)}</div></div>
}

export function Notifications({ db }: { db: SupabaseClient }) {
  const [list, setList] = useState<any[]>([])
  useEffect(() => { db.from('notifications').select('*').order('created_at', { ascending: false }).limit(50).then(async r => {
    setList(r.data ?? [])
    const u = (await db.auth.getUser()).data.user
    if (u && r.data?.length) { await db.from('notification_reads').upsert(r.data.map((n: any) => ({ user_id: u.id, notification_id: n.id }))); window.dispatchEvent(new Event('notif')) }
  }) }, [])
  return <div className="space-y-2"><h2 className="text-xl font-bold">🔔 Thông báo</h2>{!list.length && <p>Chưa có thông báo.</p>}
    {list.map(n => <div key={n.id} className="card"><b>{n.title}</b><p className="whitespace-pre-wrap">{n.body}</p><small>{new Date(n.created_at).toLocaleString(document.documentElement.lang)}</small></div>)}</div>
}

export function AdminMore({ db }: { db: SupabaseClient }) {
  const [title, setTitle] = useState(''), [body, setBody] = useState(''), [email, setEmail] = useState(''), [role, setRole] = useState('user')
  const [mt, setMt] = useState(false), [logs, setLogs] = useState<any[]>([]), [msg, setMsg] = useState('')
  const load = () => { db.from('system_settings').select('value').eq('key', 'maintenance').single().then(r => setMt(r.data?.value === true)); db.from('admin_activity_logs').select('*').order('created_at', { ascending: false }).limit(20).then(r => setLogs(r.data ?? [])) }
  useEffect(load, [])
  const done = (e: any, ok: string) => { setMsg(e?.message ?? ok); load() }
  return <div className="mt-4 space-y-4"><p role="status">{msg}</p>
    <div className="card space-y-2"><b>📣 Gửi thông báo cho tất cả</b><input className="in" maxLength={100} placeholder="Tiêu đề" value={title} onChange={e => setTitle(e.target.value)} />
      <textarea className="in" maxLength={500} rows={3} placeholder="Nội dung" value={body} onChange={e => setBody(e.target.value)} />
      <button className="btn" disabled={!title.trim()} onClick={async () => { const { error } = await db.from('notifications').insert({ title, body }); if (!error) { setTitle(''); setBody('') } done(error, 'Đã gửi.') }}>Gửi</button></div>
    <label className="card flex gap-2"><input type="checkbox" checked={mt} onChange={async () => { const { error } = await db.from('system_settings').update({ value: !mt }).eq('key', 'maintenance'); done(error, !mt ? 'Đã bật bảo trì: người dùng không gọi được AI.' : 'Đã tắt bảo trì.') }} />Chế độ bảo trì (chặn mọi lượt dùng AI)</label>
    <div className="card space-y-2"><b>🛡️ Đổi quyền (chỉ Super Admin)</b><input className="in" type="email" placeholder="Email người dùng" value={email} onChange={e => setEmail(e.target.value)} />
      <select className="in" value={role} onChange={e => setRole(e.target.value)}><option value="user">user</option><option value="admin">admin</option><option value="super_admin">super_admin</option></select>
      <button className="btn" disabled={!email} onClick={async () => { if (confirm(`Đặt ${email} thành ${role}?`)) { const { error } = await db.rpc('admin_set_role', { target_email: email, new_role: role }); done(error, 'Đã đổi quyền.') } }}>Áp dụng</button></div>
    <div className="card"><b>Nhật ký quản trị</b>{logs.map(l => <p key={l.id} className="text-sm">{new Date(l.created_at).toLocaleString(document.documentElement.lang)} · {l.action} · {l.detail}</p>)}</div></div>
}
