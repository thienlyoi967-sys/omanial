import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { AlignmentType, Document as Doc, HeadingLevel, ImageRun, Packer, PageBreak, Paragraph } from 'docx'

type Cover = { blob: Blob; url: string; w: number; h: number }
type Pic = { id: string; path: string; url?: string }

async function norm(src: Blob): Promise<Cover> {
  const bmp = await createImageBitmap(src), k = Math.min(1, 1400 / bmp.width)
  const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k), c = document.createElement('canvas')
  c.width = w; c.height = h; c.getContext('2d')!.drawImage(bmp, 0, 0, w, h)
  const blob = await new Promise<Blob>((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('Không đọc được ảnh')), 'image/png'))
  return { blob, url: URL.createObjectURL(blob), w, h }
}

export default function CoverExport({ db, title, text }: { db: SupabaseClient; title: string; text: string }) {
  const [sub, setSub] = useState(''), [author, setAuthor] = useState(''), [cover, setCover] = useState<Cover | null>(null)
  const [pics, setPics] = useState<Pic[] | null>(null), [msg, setMsg] = useState('')
  const date = new Date().toLocaleDateString(document.documentElement.lang), head = title || 'Bài viết'

  async function openLibrary() {
    setMsg('Đang mở thư viện…')
    const r = await db.from('user_files').select('id,path').eq('kind', 'image').order('created_at', { ascending: false }).limit(24)
    const list = (r.data ?? []) as Pic[]
    const s = list.length ? await db.storage.from('images').createSignedUrls(list.map(x => x.path), 3600) : { data: [] as any[] }
    setPics(list.map((x, i) => ({ ...x, url: s.data?.[i]?.signedUrl }))); setMsg(list.length ? '' : 'Thư viện chưa có ảnh. Tạo ảnh ở OMNIA IMAGE hoặc tải từ máy.')
  }
  async function pick(p: Pic) {
    try { const d = await db.storage.from('images').download(p.path); if (d.error) throw d.error; setCover(await norm(d.data)); setPics(null); setMsg('Đã chọn ảnh bìa.') }
    catch (e: any) { setMsg('Không lấy được ảnh: ' + e.message) }
  }
  async function upload(f?: File) {
    if (!f) return
    if (!f.type.startsWith('image/') || f.size > 8_000_000) return setMsg('Chọn tệp ảnh dưới 8 MB.')
    try { setCover(await norm(f)); setPics(null); setMsg('Đã chọn ảnh bìa.') } catch (e: any) { setMsg(e.message) }
  }
  async function exportDocx() {
    const kids: Paragraph[] = []
    if (cover) kids.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [new ImageRun({ type: 'png', data: await cover.blob.arrayBuffer(), transformation: { width: 560, height: Math.round(560 * cover.h / cover.w) } })] }))
    kids.push(new Paragraph({ text: head, heading: HeadingLevel.TITLE, alignment: AlignmentType.CENTER, spacing: { before: 400 } }))
    if (sub) kids.push(new Paragraph({ text: sub, alignment: AlignmentType.CENTER }))
    kids.push(new Paragraph({ text: [author, date].filter(Boolean).join(' · '), alignment: AlignmentType.CENTER }), new Paragraph({ children: [new PageBreak()] }))
    text.split('\n').forEach(l => kids.push(new Paragraph({ text: l, spacing: { after: 120 } })))
    const a = document.createElement('a')
    a.href = URL.createObjectURL(await Packer.toBlob(new Doc({ sections: [{ children: kids }] }))); a.download = head + '.docx'; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  async function exportPdf() { setMsg('Trong hộp thoại in, chọn “Lưu dạng PDF” và tắt “Đầu trang và chân trang”.'); await new Promise(r => setTimeout(r, 300)); print() }

  return <>
    <section className="card no-print space-y-2"><b>🖼️ Trang bìa và xuất file</b>
      <div className="grid gap-2 sm:grid-cols-2"><input className="in" placeholder="Phụ đề (không bắt buộc)" value={sub} onChange={e => setSub(e.target.value)} /><input className="in" placeholder="Tác giả (không bắt buộc)" value={author} onChange={e => setAuthor(e.target.value)} /></div>
      <div className="flex flex-wrap gap-2"><button className="card" onClick={openLibrary}>📚 Chọn từ thư viện ảnh</button>
        <label className="card cursor-pointer">⬆ Tải từ máy<input type="file" accept="image/*" hidden onChange={e => upload(e.target.files?.[0])} /></label>
        {cover && <button className="card" onClick={() => setCover(null)}>✖ Bỏ ảnh bìa</button>}</div>
      {pics && <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">{pics.map(p => <button key={p.id} onClick={() => pick(p)} aria-label="Chọn ảnh này">{p.url && <img src={p.url} alt="" className="aspect-square w-full rounded-lg object-cover" />}</button>)}</div>}
      {cover && <img src={cover.url} alt="Xem trước ảnh bìa" className="max-h-48 rounded-lg" />}
      <div className="flex flex-wrap gap-3"><button className="btn" disabled={!text.trim()} onClick={exportPdf}>📕 Xuất PDF có bìa</button><button className="card" disabled={!text.trim()} onClick={exportDocx}>⬇ Xuất DOCX</button></div>
      <p role="status">{msg}</p></section>
    <div className="print-only"><section className="cover">{cover && <img className="cover-img" src={cover.url} alt="" />}<h1>{head}</h1>{sub && <p className="sub">{sub}</p>}<div className="rule" /><p className="meta">{[author, date].filter(Boolean).join(' · ')}</p></section>
      <section className="doc-body">{text.split('\n').map((l, i) => l.trim() ? <p key={i}>{l}</p> : null)}</section></div>
  </>
}
