import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import Pptx from 'pptxgenjs'

type Slide = { title: string; points: string }

export default function Slides({ db, enabled }: { db: SupabaseClient; enabled: boolean }) {
  const [topic, setTopic] = useState(''), [n, setN] = useState(5), [slides, setSlides] = useState<Slide[]>([])
  const [msg, setMsg] = useState(''), [busy, setBusy] = useState(false)
  const edit = (i: number, p: Partial<Slide>) => setSlides(s => s.map((x, k) => k === i ? { ...x, ...p } : x))

  async function create() {
    if (slides.length && !confirm('Thay bộ slide đang soạn?')) return
    setBusy(true); setMsg('Đang tạo slide…')
    const { data, error } = await db.functions.invoke('ai-gateway', { body: { module: 'slides', prompt: `Tạo ${n} slide về: ${topic}` } })
    if (error) { const b = await (error as any).context?.json?.().catch(() => null); setMsg('Lỗi: ' + (b?.error ?? error.message)) }
    else try {
      const list = JSON.parse(data.content.slice(data.content.indexOf('['), data.content.lastIndexOf(']') + 1))
      setSlides(list.map((x: any) => ({ title: String(x.title ?? ''), points: [x.points ?? []].flat().join('\n') }))); setMsg('Xong, bạn sửa trực tiếp được.')
    } catch { setMsg('AI trả sai định dạng, thử lại nhé.') }
    setBusy(false)
  }
  async function download() {
    const p = new Pptx(); p.layout = 'LAYOUT_16x9'
    for (const s of slides) {
      const page = p.addSlide(); page.background = { color: '06103D' }
      page.addText(s.title, { x: 0.5, y: 0.3, w: 9, h: 1, fontSize: 30, bold: true, color: '7DD3FC' })
      page.addText(s.points, { x: 0.5, y: 1.5, w: 9, h: 3.7, fontSize: 18, color: 'FFFFFF', valign: 'top', fit: 'shrink' })
    }
    await p.writeFile({ fileName: 'omnia-slides.pptx' })
  }

  return <div className="space-y-3"><h2 className="text-2xl font-bold">📊 OMNIA SLIDES</h2>
    {!enabled && <p className="card">Module này đang tắt.</p>}
    <input className="in" maxLength={500} placeholder="Chủ đề thuyết trình…" value={topic} onChange={e => setTopic(e.target.value)} />
    <label className="block">Số slide: {n}<input type="range" min={3} max={10} value={n} onChange={e => setN(+e.target.value)} className="w-full" /></label>
    <div className="flex gap-2"><button className="btn" disabled={!enabled || busy || !topic.trim()} onClick={create}>✨ Tạo slide</button><button className="card" disabled={!slides.length} onClick={download}>⬇ Xuất PPTX</button></div>
    <p role="status">{msg}</p>
    {slides.map((s, i) => <div key={i} className="card space-y-2"><input className="in font-bold" value={s.title} onChange={e => edit(i, { title: e.target.value })} />
      <textarea className="in" rows={5} value={s.points} onChange={e => edit(i, { points: e.target.value })} /></div>)}
  </div>
}
