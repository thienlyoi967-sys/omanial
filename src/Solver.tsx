import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'

const SUBJECTS = ['Toán', 'Vật lý', 'Hóa học', 'Khoa học tự nhiên']
const MODES: [string, string][] = [['✨ Giải chi tiết', 'Giải từng bước, giải thích rõ vì sao'], ['✅ Chỉ đáp án', 'Chỉ đưa ra đáp án cuối cùng'],
  ['💡 Gợi ý', 'Chỉ gợi ý hướng làm để học sinh tự giải, không đưa đáp án'], ['🔁 Bài tương tự', 'Ra 3 bài tương tự để luyện tập, chưa đưa đáp án']]

export default function Solver({ db, enabled }: { db: SupabaseClient; enabled: boolean }) {
  const [subject, setSubject] = useState(SUBJECTS[0]), [q, setQ] = useState('')
  const [out, setOut] = useState(''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false)

  async function run(mode: string) {
    setBusy(true); setMsg('Đang giải…'); setOut('')
    const prompt = `Môn: ${subject}. Yêu cầu: ${mode}. Viết công thức bằng ký hiệu thường (√, ², /), không dùng LaTeX hay Markdown. Nếu đề thiếu dữ kiện thì nói rõ.\n\nĐề bài: ${q}`
    const { data, error } = await db.functions.invoke('ai-gateway', { body: { module: 'solver', prompt } })
    if (error) { const b = await (error as any).context?.json?.().catch(() => null); setMsg('Lỗi: ' + (b?.error ?? error.message)) }
    else { setOut(data.content); setMsg('') }
    setBusy(false)
  }

  return <div className="space-y-4">
    <header className="hero solver"><h1 className="text-3xl font-extrabold">🧮 OMNIA SOLVER</h1><p>Giải toán, khoa học và học tập thông minh</p></header>
    {!enabled && <p className="card">Module này đang tắt.</p>}
    <div className="flex flex-wrap gap-2">{SUBJECTS.map(x => <button key={x} className={x === subject ? 'btn' : 'card'} disabled={busy} onClick={() => { setSubject(x); setOut('') }}>{x}</button>)}</div>
    <textarea className="in" rows={5} maxLength={7500} disabled={busy} placeholder="Ví dụ: Cho tam giác ABC có AB = AC = 5 cm, BC = 6 cm. Tính diện tích." value={q} onChange={e => { setQ(e.target.value); setOut('') }} />
    <div className="flex flex-wrap gap-2">{MODES.map(([name, m]) => <button key={name} className="card tool" disabled={!enabled || busy || !q.trim()} onClick={() => run(m)}>{name}</button>)}</div>
    <p role="status">{msg}</p>
    {out && <section className="card space-y-2"><div className="whitespace-pre-wrap">{out}</div>
      <p className="text-sm text-amber-300">AI có thể giải sai, hãy kiểm tra lại các bước.</p>
      <button className="underline" onClick={() => navigator.clipboard.writeText(out)}>Sao chép</button></section>}
  </div>
}
