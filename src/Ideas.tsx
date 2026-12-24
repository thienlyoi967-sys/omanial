import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'

const SUGGEST = ['Ứng dụng học tập AI', 'Du lịch thông minh', 'Robot trợ lý cá nhân', 'Trái Đất xanh']
const MODES: [string, string][] = [['✨ Brainstorm', 'Đưa ra 8 ý tưởng khác nhau, mỗi ý một dòng giải thích ngắn'], ['⚖️ Phân tích khả thi', 'Phân tích điểm mạnh, điểm yếu, rủi ro, nguồn lực cần có'], ['🗓️ Kế hoạch hành động', 'Lập kế hoạch gồm mục tiêu, các bước, thời gian, nguồn lực, cách đánh giá']]

export default function Ideas({ db, enabled }: { db: SupabaseClient; enabled: boolean }) {
  const [topic, setTopic] = useState(''), [out, setOut] = useState(''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false)

  async function run(mode: string) {
    setBusy(true); setMsg('Đang suy nghĩ…'); setOut('')
    const { data, error } = await db.functions.invoke('ai-gateway', { body: { module: 'ideas', prompt: `${mode}. Viết văn bản thuần, không dùng Markdown.\n\nChủ đề: ${topic}` } })
    if (error) { const b = await (error as any).context?.json?.().catch(() => null); setMsg('Lỗi: ' + (b?.error ?? error.message)) }
    else { setOut(data.content); setMsg('') }
    setBusy(false)
  }

  return <div className="space-y-4">
    <header className="hero ideas"><h1 className="text-3xl font-extrabold">💡 OMNIA IDEAS</h1><p>Biến ý tưởng thành hiện thực</p></header>
    {!enabled && <p className="card">Module này đang tắt.</p>}
    <textarea className="in" rows={3} maxLength={7500} disabled={busy} placeholder="Nhập chủ đề bạn quan tâm…" value={topic} onChange={e => { setTopic(e.target.value); setOut('') }} />
    <div className="flex flex-wrap gap-2">{SUGGEST.map(x => <button key={x} className="card tool" disabled={busy} onClick={() => { setTopic(x); setOut('') }}>{x}</button>)}</div>
    <div className="flex flex-wrap gap-2">{MODES.map(([name, m]) => <button key={name} className="btn" disabled={!enabled || busy || !topic.trim()} onClick={() => run(m)}>{name}</button>)}</div>
    <p role="status">{msg}</p>
    {out && <section className="card space-y-2"><div className="whitespace-pre-wrap">{out}</div><button className="underline" onClick={() => navigator.clipboard.writeText(out)}>Sao chép</button></section>}
  </div>
}
