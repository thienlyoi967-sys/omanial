import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'

const LANGS: [string, string][] = [['Tiếng Việt', 'vi-VN'], ['Tiếng Anh', 'en-US'], ['Tiếng Trung', 'zh-CN'], ['Tiếng Nhật', 'ja-JP'], ['Tiếng Hàn', 'ko-KR'], ['Tiếng Pháp', 'fr-FR'], ['Tiếng Đức', 'de-DE']]

export default function Translate({ db, enabled }: { db: SupabaseClient; enabled: boolean }) {
  const [from, setFrom] = useState(0), [to, setTo] = useState(1)
  const [src, setSrc] = useState(''), [out, setOut] = useState(''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false)

  async function run() {
    setBusy(true); setMsg('Đang dịch…'); setOut('')
    const prompt = `Dịch từ ${LANGS[from][0]} sang ${LANGS[to][0]}. Chỉ trả về bản dịch, không giải thích.\n\n${src}`
    const { data, error } = await db.functions.invoke('ai-gateway', { body: { module: 'translate', prompt } })
    if (error) { const b = await (error as any).context?.json?.().catch(() => null); setMsg('Lỗi: ' + (b?.error ?? error.message)) }
    else { setOut(data.content); setMsg('') }
    setBusy(false)
  }
  function swap() { setFrom(to); setTo(from); setSrc(out || src); setOut(out ? src : '') }
  function speak() {
    speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(out); u.lang = LANGS[to][1]; speechSynthesis.speak(u)
  }
  const pick = (value: number, set: (n: number) => void, label: string) =>
    <select className="in" aria-label={label} disabled={busy} value={value} onChange={e => { set(+e.target.value); setOut('') }}>{LANGS.map((l, i) => <option key={l[1]} value={i}>{l[0]}</option>)}</select>

  return <div className="space-y-4">
    <header className="hero translate"><h1 className="text-3xl font-extrabold">🌐 OMNIA TRANSLATE</h1><p>Dịch đa ngôn ngữ, kết nối thế giới</p></header>
    {!enabled && <p className="card">Module này đang tắt.</p>}
    <div className="grid gap-3 md:grid-cols-2">
      <section className="card space-y-3">{pick(from, setFrom, 'Ngôn ngữ nguồn')}
        <textarea className="in" rows={9} maxLength={7500} disabled={busy} placeholder="Nhập văn bản cần dịch…" value={src} onChange={e => { setSrc(e.target.value); setOut('') }} />
        <div className="flex gap-4 text-sm"><span>{src.length}/7500</span><button className="ml-auto underline" disabled={busy} onClick={() => { setSrc(''); setOut('') }}>Xóa</button></div></section>
      <section className="card space-y-3">{pick(to, setTo, 'Ngôn ngữ đích')}
        <textarea className="in" rows={9} readOnly placeholder="Bản dịch" value={out} />
        <div className="flex gap-4 text-sm"><button className="underline" disabled={!out} onClick={speak}>🔊 Nghe</button><button className="underline" disabled={!out} onClick={() => navigator.clipboard.writeText(out)}>Sao chép</button></div></section>
    </div>
    <div className="flex gap-3"><button className="btn" disabled={!enabled || busy || !src.trim() || from === to} onClick={run}>Dịch ngay</button><button className="card" disabled={busy} onClick={swap}>⇄ Đảo ngữ</button></div>
    <p role="status">{msg}</p>
  </div>
}
