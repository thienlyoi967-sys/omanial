import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'

const STYLES = ['Mặc định', 'Anime', 'Chân thực', 'Fantasy', 'Tranh vẽ', '3D'], RATIOS = ['Vuông', 'Ngang 16:9', 'Dọc 9:16']
type File = { id: string; path: string; prompt: string; url?: string }

export default function Image({ db, enabled }: { db: SupabaseClient; enabled: boolean }) {
  const [p, setP] = useState(''), [style, setStyle] = useState(STYLES[0]), [ratio, setRatio] = useState(RATIOS[0])
  const [files, setFiles] = useState<File[]>([]), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false)

  async function load() {
    const r = await db.from('user_files').select('id,path,prompt').eq('kind', 'image').order('created_at', { ascending: false }).limit(12)
    const list = (r.data ?? []) as File[]
    const s = list.length ? await db.storage.from('images').createSignedUrls(list.map(x => x.path), 3600) : { data: [] as any[] }
    setFiles(list.map((x, i) => ({ ...x, url: s.data?.[i]?.signedUrl })))
  }
  useEffect(() => { load() }, [])
  async function make() {
    setBusy(true); setMsg('Đang vẽ… (có thể mất vài chục giây)')
    const prompt = `${p}. Phong cách: ${style}. Tỷ lệ khung: ${ratio}.`
    const { error } = await db.functions.invoke('ai-image', { body: { prompt } })
    if (error) { const b = await (error as any).context?.json?.().catch(() => null); setMsg('Lỗi: ' + (b?.error ?? error.message)) } else { setMsg('Xong!'); await load() }
    setBusy(false)
  }
  async function remove(f: File) {
    if (!confirm('Xóa ảnh này?')) return
    await db.storage.from('images').remove([f.path]); await db.from('user_files').delete().eq('id', f.id); load()
  }
  return <div className="space-y-3"><h2 className="text-2xl font-bold">🖼️ OMNIA IMAGE</h2>
    {!enabled && <p className="card">Module này đang tắt.</p>}
    <textarea className="in" rows={4} maxLength={800} disabled={busy} placeholder="Mô tả hình ảnh bạn muốn tạo…" value={p} onChange={e => setP(e.target.value)} />
    <div className="flex flex-wrap gap-2">{STYLES.map(x => <button key={x} className={x === style ? 'btn' : 'card'} onClick={() => setStyle(x)}>{x}</button>)}</div>
    <div className="flex flex-wrap gap-2">{RATIOS.map(x => <button key={x} className={x === ratio ? 'btn' : 'card'} onClick={() => setRatio(x)}>{x}</button>)}</div>
    <button className="btn" disabled={!enabled || busy || !p.trim()} onClick={make}>✨ Tạo ảnh ngay</button><p role="status">{msg}</p>
    <h3 className="font-bold">Ảnh của bạn</h3>
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3">{files.map(f => <figure key={f.id} className="card space-y-1">
      {f.url && <img src={f.url} alt={f.prompt} className="w-full rounded-lg" />}<figcaption className="text-xs">{f.prompt.slice(0, 60)}</figcaption>
      <div className="flex gap-3 text-sm"><a className="underline" href={f.url} download target="_blank" rel="noreferrer">Tải</a><button className="underline" onClick={() => remove(f)}>Xóa</button></div></figure>)}</div>
  </div>
}
