import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'

const LANGS = ['HTML', 'JavaScript', 'TypeScript', 'React', 'Python', 'SQL']

export default function Coder({ db, enabled }: { db: SupabaseClient; enabled: boolean }) {
  const [lang, setLang] = useState('HTML'), [code, setCode] = useState(''), [ask, setAsk] = useState('')
  const [out, setOut] = useState(''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false), [preview, setPreview] = useState('')

  async function run(task: string) {
    const prompt = `Ngôn ngữ: ${lang}. ${task}\nYêu cầu thêm: ${ask || 'không có'}\n\nMã hiện tại:\n${code || '(chưa có)'}`
    if (prompt.length > 8000) return setMsg('Quá dài (tối đa 8.000 ký tự).')
    setBusy(true); setMsg('Đang xử lý…'); setOut('')
    const { data, error } = await db.functions.invoke('ai-gateway', { body: { module: 'coder', prompt } })
    if (error) { const b = await (error as any).context?.json?.().catch(() => null); setMsg('Lỗi: ' + (b?.error ?? error.message)) }
    else { setOut(data.content); setMsg('') }
    setBusy(false)
  }
  function apply() {
    const block = out.match(/```[\w-]*\n([\s\S]*?)```/)?.[1]
    if (!block) return setMsg('Không tìm thấy khối mã trong kết quả.')
    if (!code || confirm('Thay mã trong khung soạn thảo?')) setCode(block)
  }
  const off = busy || !enabled

  return <div className="space-y-4">
    <header className="hero coder"><h1 className="text-3xl font-extrabold">💻 OMNIA CODER</h1><p>Không gian lập trình AI</p></header>
    {!enabled && <p className="card">Module này đang tắt.</p>}
    <select className="in" aria-label="Ngôn ngữ lập trình" value={lang} onChange={e => { setLang(e.target.value); setPreview('') }}>{LANGS.map(l => <option key={l}>{l}</option>)}</select>
    <textarea className="in code" rows={14} spellCheck={false} placeholder="Dán hoặc viết mã ở đây…" value={code} onChange={e => setCode(e.target.value)} />
    <input className="in" placeholder="Bạn muốn làm gì? Ví dụ: tạo nút đếm số lần bấm" value={ask} onChange={e => setAsk(e.target.value)} />
    <div className="flex flex-wrap gap-2">
      <button className="btn" disabled={off || !ask.trim()} onClick={() => run('Viết mã theo yêu cầu, trả về một khối mã hoàn chỉnh.')}>✨ Viết code</button>
      <button className="card tool" disabled={off || !code.trim()} onClick={() => run('Tìm và sửa lỗi, giải thích ngắn, trả về toàn bộ mã đã sửa trong một khối mã.')}>🐞 Sửa lỗi</button>
      <button className="card tool" disabled={off || !code.trim()} onClick={() => run('Giải thích mã này cho người mới học.')}>📘 Giải thích</button>
      {lang === 'HTML' && <button className="card tool" disabled={!code.trim()} onClick={() => setPreview(code)}>▶ Chạy thử</button>}
    </div>
    <p role="status">{msg}</p>
    {out && <section className="card space-y-2"><pre className="code overflow-x-auto whitespace-pre-wrap">{out}</pre>
      <div className="flex gap-4"><button className="underline" onClick={apply}>Đưa vào khung soạn thảo</button><button className="underline" onClick={() => navigator.clipboard.writeText(out)}>Sao chép</button></div></section>}
    {preview && <iframe title="Xem trước" sandbox="allow-scripts" srcDoc={preview} className="h-80 w-full rounded-xl bg-white" />}
  </div>
}
