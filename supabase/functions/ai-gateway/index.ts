import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4'

const cors = { 'Access-Control-Allow-Origin': Deno.env.get('SITE_URL') ?? '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const SYSTEM: Record<string, string> = {
  writer: 'Bạn là trợ lý viết văn.', document: 'Bạn soạn tài liệu, báo cáo, kế hoạch.', translate: 'Bạn là dịch giả. Mặc định dịch Việt-Anh hai chiều.',
  solver: 'Bạn là gia sư, giải từng bước.', coder: 'Bạn là trợ lý lập trình.', ideas: 'Bạn giúp brainstorm và lập kế hoạch.',
  slides: 'Bạn soạn slide. Chỉ trả về JSON dạng [{"title":"...","points":["..."]}], không thêm chữ nào khác.',
}

// Đổi nhà cung cấp: viết thêm một hàm cùng kiểu này
async function gemini(system: string, prompt: string): Promise<string> {
  const key = Deno.env.get('GEMINI_API_KEY'), model = Deno.env.get('GEMINI_MODEL')
  if (!key || !model) throw new Error('Chưa cấu hình AI Provider')
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ system_instruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: prompt }] }] }),
  })
  if (!r.ok) { console.error(r.status, await r.text()); throw new Error(`Nhà cung cấp AI báo lỗi ${r.status}`) }
  const d = await r.json()
  const text = d.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('')
  if (!text) throw new Error('AI không trả về nội dung')
  return text
}

function replyRule(code: unknown) {
  if (typeof code !== 'string' || !/^[a-z]{2,3}(-[A-Za-z0-9]{2,4})?$/.test(code)) return ''
  return `\nAlways reply in ${new Intl.DisplayNames(['en'], { type: 'language' }).of(code)}, unless the user explicitly asks for another language.`
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: { user } } = await db.auth.getUser(req.headers.get('Authorization')?.replace('Bearer ', '') ?? '')
  if (!user) return json({ error: 'Bạn cần đăng nhập' }, 401)
  const body = await req.json().catch(() => null)
  const module = body?.module, prompt = body?.prompt
  if (typeof module !== 'string' || !Object.hasOwn(SYSTEM, module) || typeof prompt !== 'string' || !prompt.trim() || prompt.length > 8000) return json({ error: 'Dữ liệu không hợp lệ' }, 400)
  const { data: m } = await db.from('ai_modules').select('enabled').eq('slug', module).single()
  if (!m?.enabled) return json({ error: 'Module đang tắt' }, 403)
  const { data: mt } = await db.from('system_settings').select('value').eq('key', 'maintenance').single()
  if (mt?.value === true) return json({ error: 'Hệ thống đang bảo trì' }, 503)

  const { data: task, error } = await db.from('ai_tasks').insert({ user_id: user.id, module, prompt }).select('id').single()
  if (error) return json({ error: 'Không lưu được yêu cầu' }, 500)
  const fail = async (msg: string, status: number) => { await db.from('ai_tasks').update({ status: 'error', error: msg }).eq('id', task.id); return json({ error: msg }, status) }
  const { count } = await db.from('ai_tasks').select('id', { count: 'exact', head: true }).eq('user_id', user.id).gte('created_at', new Date(Date.now() - 60000).toISOString())
  if ((count ?? 0) > 10) return fail('Bạn gửi quá nhanh, chờ 1 phút nhé', 429)
  try {
    const content = await gemini(SYSTEM[module] + (module === 'translate' ? '' : replyRule(body.replyLang)), prompt)
    await db.from('ai_task_results').insert({ task_id: task.id, content })
    await db.from('ai_tasks').update({ status: 'done' }).eq('id', task.id)
    return json({ content })
  } catch (e) { return fail((e as Error).message, 502) }
})
