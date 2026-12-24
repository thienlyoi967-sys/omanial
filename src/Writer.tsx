import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import CoverExport from './CoverExport'

const TEMPLATES = [['⭐ Viết bài luận', 'Viết một bài luận về: '], ['📖 Truyện ngắn', 'Viết một truyện ngắn về: '], ['✉️ Viết email', 'Viết một email về: '], ['📄 Báo cáo', 'Viết báo cáo về: '], ['🗓️ Lập kế hoạch', 'Lập kế hoạch cho: ']]
const ACTIONS = [['Tóm tắt', 'Tóm tắt văn bản sau'], ['Sửa chính tả, ngữ pháp', 'Sửa lỗi chính tả và ngữ pháp cho văn bản sau'], ['Viết lại hay hơn', 'Viết lại cho hay hơn văn bản sau'], ['Lập dàn ý', 'Lập dàn ý cho văn bản sau']]
type Item = { id: string; prompt: string; ai_task_results: any }

export default function Writer({ db, enabled }: { db: SupabaseClient; enabled: boolean }) {
  const [title, setTitle] = useState(''), [text, setText] = useState(''), [ask, setAsk] = useState('')
  const [msg, setMsg] = useState(''), [busy, setBusy] = useState(false), [hist, setHist] = useState<Item[]>([])
  const load = () => db.from('ai_tasks').select('id,prompt,ai_task_results(content)').eq('module', 'writer').order('created_at', { ascending: false }).limit(8).then(r => setHist((r.data as Item[]) ?? []))
  useEffect(() => { load() }, [])
  const words = text.trim() ? text.trim().split(/\s+/).length : 0

  async function run(prompt: string) {
    if (prompt.length > 8000) return setMsg('Văn bản quá dài (tối đa 8.000 ký tự).')
    if (text && !confirm('Kết quả mới sẽ thay nội dung đang soạn. Tiếp tục?')) return
    setBusy(true); setMsg('Đang viết…')
    const { data, error } = await db.functions.invoke('ai-gateway', { body: { module: 'writer', prompt } })
    if (error) { const b = await (error as any).context?.json?.().catch(() => null); setMsg('Lỗi: ' + (b?.error ?? error.message)) }
    else { setText(data.content); setMsg('Đã viết xong.') }
    setBusy(false); load()
  }
  function download() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([title + '\n\n' + text], { type: 'text/plain;charset=utf-8' }))
    a.download = (title || 'omnia-writer') + '.txt'; a.click(); URL.revokeObjectURL(a.href)
  }
  const off = busy || !enabled

  return <div className="space-y-4"><div className="space-y-4 no-print">
    <header className="hero writer"><h1 className="text-3xl font-extrabold">✒️ OMNIA WRITER</h1><p>AI viết văn, sáng tạo không giới hạn</p></header>
    {!enabled && <p className="card">Module này đang tắt.</p>}
    <div className="studio">
      <aside className="card space-y-2">{TEMPLATES.map(([name, p]) => <button key={name} className="chip" onClick={() => setAsk(p)}>{name}</button>)}</aside>
      <section className="card space-y-3">
        <input className="in" placeholder="Nhập tiêu đề bài viết…" value={title} onChange={e => setTitle(e.target.value)} />
        <textarea className="in paper" rows={14} placeholder="Bắt đầu viết ngay hôm nay!" value={text} onChange={e => setText(e.target.value)} />
        <div className="flex flex-wrap gap-3 text-sm"><span>{text.length} ký tự, {words} từ, {Math.ceil(words / 200)} phút đọc</span>
          <button className="ml-auto underline" disabled={!text} onClick={() => navigator.clipboard.writeText(text)}>Sao chép</button>
          <button className="underline" disabled={!text} onClick={download}>Tải .txt</button></div>
      </section>
      <aside className="card space-y-2">
        <img src="/robot.jpg" alt="" className="w-full rounded-xl" /><b>✨ Trợ lý AI</b>
        {ACTIONS.map(([name, p]) => <button key={name} className="chip" disabled={off || !text.trim()} onClick={() => run(p + ':\n\n' + text)}>{name}</button>)}
        <textarea className="in" rows={3} placeholder="Nhập yêu cầu của bạn…" value={ask} onChange={e => setAsk(e.target.value)} />
        <button className="btn w-full" disabled={off || !ask.trim()} onClick={() => run((title ? 'Tiêu đề: ' + title + '\n' : '') + ask)}>Gửi</button>
        <p role="status" className="text-sm">{msg}</p>
      </aside>
    </div>
    <h3 className="font-bold">Lịch sử</h3>
    {hist.map(h => <button key={h.id} className="chip" onClick={() => { const r = Array.isArray(h.ai_task_results) ? h.ai_task_results[0] : h.ai_task_results; if (r && (!text || confirm('Thay nội dung đang soạn?'))) setText(r.content) }}>{h.prompt.slice(0, 80)}</button>)}
  </div>
  <CoverExport db={db} title={title} text={text} /></div>
}
