import { useState } from 'react'
import registry from './locales/languages.json'

const files = import.meta.glob('./locales/*.json', { eager: true, import: 'default' }) as Record<string, Record<string, string>>
const ALL = Object.entries(registry as Record<string, string[][]>).flatMap(([region, list]) => list.map(([code, name, country]) => ({ code, name, region, flag: String.fromCodePoint(...[...country].map(c => 127397 + c.charCodeAt(0))) })))
const dictFor = (code: string) => files[`./locales/${code}.json`] ?? files[`./locales/${code.split('-')[0]}.json`] ?? (code.startsWith('pt') ? files['./locales/pt-BR.json'] : undefined)
const read = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const write = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch {} }
let ui = read('ui') ?? (read('lang') === 'en' ? 'en-US' : 'vi'), reply = read('reply') ?? 'auto'

export function applyLang() {
  document.documentElement.lang = ui
  document.documentElement.dir = ['ar', 'he', 'fa', 'ur'].includes(ui.split('-')[0]) ? 'rtl' : 'ltr'
}
export const t = (key: string) => dictFor(ui)?.[key] ?? files['./locales/en.json'][key] ?? key
export const currentName = () => ALL.find(l => l.code === ui)?.name ?? ui

// Gửi kèm ngôn ngữ trả lời cho mọi lời gọi hàm AI
export const aiFetch: typeof fetch = (input, init) => {
  if (String(input).includes('/functions/v1/') && typeof init?.body === 'string') {
    try { init = { ...init, body: JSON.stringify({ ...JSON.parse(init.body), replyLang: reply }) } } catch {}
  }
  return fetch(input, init)
}

export function LangPicker() {
  const [mode, setMode] = useState<'ui' | 'reply'>('ui'), [q, setQ] = useState(''), [, redraw] = useState(0)
  const usable = ALL.filter(l => mode === 'reply' || dictFor(l.code))
  const browser = navigator.languages.map(n => usable.find(l => l.code.toLowerCase() === n.toLowerCase()) ?? usable.find(l => l.code.split('-')[0] === n.split('-')[0])).find(Boolean)
  const english = new Intl.DisplayNames(['en'], { type: 'language' }), region = new Intl.DisplayNames([ui], { type: 'region' })
  const shown = usable.filter(l => `${l.name} ${l.code} ${english.of(l.code)}`.toLowerCase().includes(q.toLowerCase()))
  const active = mode === 'ui' ? ui : reply
  function choose(code: string) {
    if (mode === 'ui') { ui = code; write('ui', code); applyLang() } else { reply = code; write('reply', code) }
    redraw(x => x + 1); window.dispatchEvent(new Event('lang'))
  }
  const item = (code: string, label: string) => <button type="button" key={code} className={code === active ? 'btn' : 'chip'} aria-pressed={code === active} onClick={() => choose(code)}>{label}</button>
  return <div className="space-y-3">
    <div className="flex flex-wrap gap-2">{(['ui', 'reply'] as const).map(m => <button type="button" key={m} className={mode === m ? 'btn' : 'card'} onClick={() => setMode(m)}>{t(m)}</button>)}</div>
    <input className="in" placeholder={t('search')} value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.preventDefault() }} />
    {mode === 'reply' && item('auto', '✨ ' + t('auto'))}
    {browser && browser.code !== active && <div>{t('suggest')}{item(browser.code, browser.flag + ' ' + browser.name)}</div>}
    <div className="max-h-96 space-y-2 overflow-y-auto">{Object.keys(registry).map(r => { const list = shown.filter(l => l.region === r); return !!list.length && <div key={r}><b>{region.of(r)}</b><div className="grid grid-cols-2 gap-2">{list.map(l => item(l.code, l.flag + ' ' + l.name))}</div></div> })}</div>
  </div>
}
