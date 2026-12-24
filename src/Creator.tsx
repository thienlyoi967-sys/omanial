import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import type { SupabaseClient } from '@supabase/supabase-js'

const KEYS = ['name', 'description', 'category', 'avatar', 'role_task', 'style', 'personality', 'language', 'detail', 'rules', 'model', 'use_knowledge', 'share_knowledge', 'use_clock']
const EMPTY: any = { name: '', description: '', category: 'Khác', avatar: null, role_task: '', style: '', personality: '', language: 'Tiếng Việt', detail: 'Vừa phải', rules: '', model: '', use_knowledge: true, share_knowledge: false, use_clock: false }
const pickKeys = (x: any) => Object.fromEntries(KEYS.map(k => [k, x[k]]))
const Face = ({ src }: { src?: string | null }) => src ? <img src={src} alt="" className="h-12 w-12 rounded-full object-cover" /> : <span className="text-3xl">🤖</span>

async function call(db: SupabaseClient, body: object) {
  const { data, error } = await db.functions.invoke('ai-creator', { body })
  if (error) { const b = await (error as any).context?.json?.().catch(() => null); throw new Error(b?.error ?? error.message) }
  return data
}
async function readFile(f: File): Promise<string> {
  const ext = f.name.split('.').pop()?.toLowerCase()
  if (ext === 'txt') return f.text()
  if (ext === 'docx') { // @ts-ignore
    const mammoth = (await import('mammoth')).default; return (await mammoth.extractRawText({ arrayBuffer: await f.arrayBuffer() })).value }
  if (ext === 'pdf') { // @ts-ignore
    const pdf = await import('pdfjs-dist/legacy/build/pdf.mjs') // @ts-ignore
    pdf.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')).default
    const doc = await pdf.getDocument({ data: await f.arrayBuffer(), isEvalSupported: false }).promise
    let out = ''
    for (let i = 1; i <= doc.numPages && out.length < 100000; i++) out += (await (await doc.getPage(i)).getTextContent()).items.map((x: any) => x.str ?? '').join(' ') + '\n'
    return out }
  throw new Error('Chỉ nhận PDF, DOCX, TXT')
}

export default function Creator({ db, enabled }: { db: SupabaseClient; enabled: boolean }) {
  const { id } = useParams()
  if (!enabled) return <p className="card">Module này chưa bật (hãy chạy 005_creator.sql).</p>
  return id ? <Editor key={id} db={db} id={id} /> : <Library db={db} />
}

function Library({ db }: { db: SupabaseClient }) {
  const [list, setList] = useState<any[] | null>(null), [q, setQ] = useState(''), [cat, setCat] = useState(''), [msg, setMsg] = useState('')
  const load = () => db.from('ai_bots').select('*').order('updated_at', { ascending: false }).then(r => { setList(r.data ?? []); if (r.error) setMsg(r.error.message) })
  useEffect(() => { load() }, [])
  const shown = list?.filter(b => (b.name + ' ' + b.description).toLowerCase().includes(q.toLowerCase()) && (!cat || b.category === cat))
  return <div className="space-y-3"><h2 className="text-2xl font-bold">🤖 OMNIA AI CREATOR</h2><p>Tự tạo AI của riêng bạn, không cần lập trình.</p>
    <Link to="/m/creator/new" className="btn inline-block">+ Create New AI</Link>
    <div className="grid gap-2 sm:grid-cols-2"><input className="in" placeholder="Tìm AI…" value={q} onChange={e => setQ(e.target.value)} />
      <select className="in" aria-label="Phân loại" value={cat} onChange={e => setCat(e.target.value)}><option value="">Tất cả loại</option>{[...new Set(list?.map(b => b.category))].map(c => <option key={c}>{c}</option>)}</select></div>
    <p role="status">{list === null ? 'Đang tải…' : !shown?.length ? 'Chưa có AI nào.' : msg}</p>
    <div className="grid gap-3 md:grid-cols-2">{shown?.map(b => <div key={b.id} className="card space-y-2">
      <Link to={'/m/creator/' + b.id} className="flex items-center gap-3"><Face src={b.avatar} /><span><b>{b.name}</b><small className="block">{b.category} · {b.visibility === 'public' ? 'Công khai' : 'Riêng tư'}</small></span></Link>
      <p className="text-sm">{b.description}</p>
      <div className="flex gap-4 text-sm underline"><Link to={'/m/creator/' + b.id}>Mở</Link>
        <button onClick={async () => { const { error } = await db.from('ai_bots').insert({ ...pickKeys(b), name: (b.name + ' (bản sao)').slice(0, 60) }); setMsg(error?.message ?? 'Đã nhân bản cấu hình.'); load() }}>Nhân bản</button>
        <button onClick={async () => { if (!confirm(`Xóa "${b.name}" cùng tài liệu và phiên bản?`)) return; const { error } = await db.from('ai_bots').delete().eq('id', b.id); setMsg(error?.message ?? 'Đã xóa.'); load() }}>Xóa</button></div></div>)}</div>
  </div>
}

function Editor({ db, id }: { db: SupabaseClient; id: string }) {
  const nav = useNavigate(), isNew = id === 'new'
  const [b, setB] = useState<any>(isNew ? EMPTY : null), [guest, setGuest] = useState<any>(null), [step, setStep] = useState(0)
  const [models, setModels] = useState<string[]>([]), [docs, setDocs] = useState<any[]>([]), [vers, setVers] = useState<any[]>([])
  const [desc, setDesc] = useState(''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false)
  const set = (k: string, v: unknown) => setB((x: any) => ({ ...x, [k]: v }))
  const loadDocs = () => db.from('ai_knowledge').select('id,name').eq('bot_id', id).then(r => setDocs(r.data ?? []))
  const loadVers = () => db.from('ai_bot_versions').select('*').eq('bot_id', id).order('id', { ascending: false }).limit(10).then(r => setVers(r.data ?? []))
  useEffect(() => {
    call(db, { action: 'models' }).then(r => setModels(r.models)).catch(e => setMsg(e.message))
    if (isNew) return
    db.from('ai_bots').select('*').eq('id', id).maybeSingle().then(async r => {
      if (r.data) { setB(r.data); loadDocs(); loadVers(); return }
      const p = await db.rpc('public_bot', { bot: id }); setGuest(p.data?.[0] ?? false)
    })
  }, [])

  async function work(fn: () => Promise<string | void>) {
    setBusy(true); setMsg('Đang xử lý…')
    try { setMsg(await fn() ?? '') } catch (e: any) { setMsg('Lỗi: ' + e.message) }
    setBusy(false)
  }
  const draft = () => work(async () => {
    const r = await call(db, { action: 'draft', description: desc }), c = JSON.parse(r.text)
    const max: any = { name: 60, description: 300, category: 40, role_task: 2000, style: 300, personality: 300, rules: 2000 }
    setB((x: any) => ({ ...x, ...Object.fromEntries(Object.keys(max).filter(k => c[k]).map(k => [k, String([c[k]].flat().join('\n')).slice(0, max[k])])) })); return 'Đã điền nháp, bạn xem lại rồi Lưu.'
  })
  const save = () => work(async () => {
    const r = isNew ? await db.from('ai_bots').insert(pickKeys(b)).select().single() : await db.from('ai_bots').update(pickKeys(b)).eq('id', id).select().single()
    if (r.error) throw r.error
    if (isNew) nav('/m/creator/' + r.data.id, { replace: true }); else { setB(r.data); loadVers() }
    return 'Đã lưu.'
  })
  const upload = (f?: File) => f && work(async () => {
    if (f.size > 5_000_000) throw new Error('Tệp tối đa 5 MB')
    if (docs.length >= 5 && !docs.some(d => d.name === f.name)) throw new Error('Mỗi AI tối đa 5 tài liệu')
    const text = (await readFile(f)).trim()
    if (!text) throw new Error('Không đọc được chữ (PDF dạng ảnh scan chưa hỗ trợ)')
    const { error } = await db.from('ai_knowledge').upsert({ bot_id: id, name: f.name, content: text.slice(0, 100000) }, { onConflict: 'bot_id,name' })
    if (error) throw error
    loadDocs(); return text.length > 100000 ? 'Đã lưu 100.000 ký tự đầu.' : 'Đã lưu tài liệu.'
  })
  const publish = (visibility: string) => work(async () => {
    const r = await db.from('ai_bots').update({ visibility }).eq('id', id); if (r.error) throw r.error
    set('visibility', visibility); return visibility === 'public' ? 'Đã xuất bản.' : 'Đã ngừng xuất bản.'
  })

  if (guest) return <div className="space-y-3"><div className="card flex gap-3"><Face src={guest.avatar} /><div><h2 className="text-xl font-bold">{guest.name}</h2><p>{guest.description}</p></div></div><Chat db={db} botId={id} /></div>
  if (guest === false) return <p className="card">AI này không tồn tại hoặc đã ngừng chia sẻ.</p>
  if (!b) return <p>Đang tải…</p>

  const field = (k: string, label: string, max: number, rows = 1) => <label className="block">{label}{rows > 1
    ? <textarea className="in" rows={rows} maxLength={max} value={b[k]} onChange={e => set(k, e.target.value)} />
    : <input className="in" maxLength={max} value={b[k]} onChange={e => set(k, e.target.value)} />}</label>
  const check = (k: string, label: string) => <label className="flex gap-2"><input type="checkbox" checked={b[k]} onChange={e => set(k, e.target.checked)} />{label}</label>
  const steps = ['Cơ bản', 'Tính cách', 'Mô hình & công cụ', 'Kiến thức', 'Xuất bản']
  const link = location.origin + '/m/creator/' + id

  return <div className="space-y-3"><Link to="/m/creator" className="underline">← AI của tôi</Link>
    <div className="flex flex-wrap gap-2">{steps.map((s, i) => <button key={s} className={step === i ? 'btn' : 'card'} disabled={isNew && i > 2} onClick={() => setStep(i)}>{i + 1}. {s}</button>)}</div>
    <div className="grid items-start gap-3 xl:grid-cols-2"><section className="card space-y-3">
      {step === 0 && <>{isNew && <><textarea className="in" rows={3} maxLength={2000} placeholder="Mô tả AI bạn muốn: ví dụ gia sư tiếng Anh vui tính cho học sinh lớp 7" value={desc} onChange={e => setDesc(e.target.value)} />
          <button className="card" disabled={busy || !desc.trim()} onClick={draft}>✨ Để AI điền giúp</button></>}
        {field('name', 'Tên', 60)}{field('description', 'Mô tả', 300, 2)}{field('category', 'Phân loại', 40)}{field('role_task', 'Vai trò và nhiệm vụ', 2000, 5)}
        <label className="block">Ảnh đại diện<input type="file" accept="image/*" className="in" onChange={async e => { const f = e.target.files?.[0]; if (!f) return; try { const img = await createImageBitmap(f), c = document.createElement('canvas'), s = Math.min(img.width, img.height); c.width = c.height = 128; c.getContext('2d')!.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 128, 128); set('avatar', c.toDataURL('image/jpeg', 0.8)) } catch { setMsg('Không đọc được ảnh') } }} /></label><Face src={b.avatar} /></>}
      {step === 1 && <>{field('personality', 'Tính cách', 300)}{field('style', 'Phong cách giao tiếp', 300)}{field('language', 'Ngôn ngữ', 40)}
        <label className="block">Mức độ chi tiết<select className="in" value={b.detail} onChange={e => set('detail', e.target.value)}>{['Ngắn gọn', 'Vừa phải', 'Chi tiết'].map(x => <option key={x}>{x}</option>)}</select></label>{field('rules', 'Quy tắc phản hồi', 2000, 4)}</>}
      {step === 2 && <><label className="block">Mô hình AI<select className="in" value={b.model} onChange={e => set('model', e.target.value)}><option value="">Tự động</option>{models.map(x => <option key={x}>{x}</option>)}</select></label>
        {!models.length && <p>Chưa có mô hình nào được cấu hình.</p>}<b>Công cụ (chỉ đọc, không tự thực hiện hành động nào)</b>{check('use_knowledge', 'Tra cứu tài liệu của AI')}{check('use_clock', 'Biết ngày giờ hiện tại')}</>}
      {step === 3 && <><p className="text-sm">PDF, DOCX, TXT. Tối đa 5 tệp, mỗi tệp 5 MB. Tải lại tệp cùng tên để cập nhật.</p><input type="file" accept=".pdf,.docx,.txt" className="in" disabled={busy} onChange={e => { upload(e.target.files?.[0]); e.target.value = '' }} />
        {!docs.length && <p>Chưa có tài liệu.</p>}{docs.map(d => <p key={d.id} className="flex justify-between">{d.name}<button className="underline" onClick={async () => { if (confirm('Xóa tài liệu này?')) { await db.from('ai_knowledge').delete().eq('id', d.id); loadDocs() } }}>Xóa</button></p>)}</>}
      {step === 4 && <>{check('share_knowledge', 'Cho người khác hỏi dựa trên tài liệu của tôi (họ có thể moi được nội dung). Nhớ bấm Lưu.')}
        {b.visibility === 'public' ? <><input className="in" readOnly value={link} aria-label="Liên kết chia sẻ" /><div className="flex gap-2"><button className="card" onClick={() => navigator.clipboard.writeText(link).then(() => setMsg('Đã chép liên kết.'))}>Sao chép</button><button className="card" onClick={() => publish('private')}>Ngừng xuất bản</button></div></>
          : <button className="btn" disabled={busy} onClick={() => confirm('Ai đăng nhập và có liên kết đều trò chuyện được với AI này. Xuất bản?') && publish('public')}>🌍 Xuất bản công khai</button>}
        <b>Phiên bản trước</b>{!vers.length && <p>Chưa có.</p>}{vers.map(v => <p key={v.id} className="flex justify-between text-sm">{new Date(v.created_at).toLocaleString(document.documentElement.lang)} · {v.config.name}<button className="underline" onClick={() => { setB({ ...b, ...pickKeys(v.config) }); setMsg('Đã nạp bản cũ, bấm Lưu để áp dụng.') }}>Khôi phục</button></p>)}</>}
      <button className="btn" disabled={busy || !b.name.trim()} onClick={save}>💾 Lưu</button><p role="status">{msg}</p></section>
      {isNew ? <p className="card">Lưu AI để bắt đầu trò chuyện thử.</p> : <Chat db={db} botId={id} />}</div>
  </div>
}

function Chat({ db, botId }: { db: SupabaseClient; botId: string }) {
  const [list, setList] = useState<{ role: string; text: string }[]>([]), [q, setQ] = useState(''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false)
  async function send() {
    if (busy || !q.trim()) return
    const next = [...list, { role: 'user', text: q }]
    setBusy(true); setMsg('AI đang trả lời…')
    try { const r = await call(db, { action: 'chat', botId, messages: next.slice(-9).map(x => ({ ...x, text: x.text.slice(0, 3000) })) }); setList([...next, { role: 'model', text: r.text }]); setQ(''); setMsg('Mô hình: ' + r.model) }
    catch (e: any) { setMsg('Lỗi: ' + e.message) }
    setBusy(false)
  }
  return <section className="card space-y-2"><div className="flex justify-between"><b>💬 Trò chuyện (dùng bản đã lưu)</b><button className="underline" onClick={() => setList([])}>Xóa chat</button></div>
    <div className="max-h-96 space-y-2 overflow-y-auto">{!list.length && <p>Hãy gửi tin nhắn đầu tiên.</p>}{list.map((x, i) => <p key={i} className={'chip whitespace-pre-wrap ' + (x.role === 'user' ? 'ml-8' : 'mr-8')}>{x.text}</p>)}</div>
    <textarea className="in" rows={2} maxLength={3000} placeholder="Nhập tin nhắn…" value={q} onChange={e => setQ(e.target.value)} />
    <button className="btn" disabled={busy || !q.trim()} onClick={send}>Gửi</button><p role="status" className="text-sm">{msg}</p></section>
}
