import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4'

const cors = { 'Access-Control-Allow-Origin': Deno.env.get('SITE_URL') ?? '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

async function generate(prompt: string): Promise<{ bytes: Uint8Array; mime: string }> {
  const key = Deno.env.get('GEMINI_API_KEY'), model = Deno.env.get('GEMINI_IMAGE_MODEL')
  if (!key || !model) throw new Error('Chưa cấu hình AI tạo ảnh')
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'] } }),
  })
  if (!r.ok) { console.error(r.status, await r.text()); throw new Error(`Nhà cung cấp AI báo lỗi ${r.status}`) }
  const d = await r.json()
  const part = d.candidates?.[0]?.content?.parts?.find((p: any) => p.inlineData ?? p.inline_data)
  const img = part?.inlineData ?? part?.inline_data
  if (!img?.data) throw new Error('AI không tạo được ảnh (có thể nội dung bị từ chối). Thử mô tả khác.')
  return { bytes: Uint8Array.from(atob(img.data), c => c.charCodeAt(0)), mime: img.mimeType ?? img.mime_type ?? 'image/png' }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: { user } } = await db.auth.getUser(req.headers.get('Authorization')?.replace('Bearer ', '') ?? '')
  if (!user) return json({ error: 'Bạn cần đăng nhập' }, 401)
  const prompt = (await req.json().catch(() => null))?.prompt
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 1000) return json({ error: 'Mô tả không hợp lệ (tối đa 1.000 ký tự)' }, 400)
  const { data: m } = await db.from('ai_modules').select('enabled').eq('slug', 'image').single()
  if (!m?.enabled) return json({ error: 'Module đang tắt' }, 403)
  const { data: mt } = await db.from('system_settings').select('value').eq('key', 'maintenance').single()
  if (mt?.value === true) return json({ error: 'Hệ thống đang bảo trì' }, 503)

  const { data: task, error } = await db.from('ai_tasks').insert({ user_id: user.id, module: 'image', prompt }).select('id').single()
  if (error) return json({ error: 'Không lưu được yêu cầu' }, 500)
  const fail = async (msg: string, status: number) => { await db.from('ai_tasks').update({ status: 'error', error: msg }).eq('id', task.id); return json({ error: msg }, status) }
  const { count } = await db.from('ai_tasks').select('id', { count: 'exact', head: true }).eq('user_id', user.id).eq('module', 'image').gte('created_at', new Date(Date.now() - 60000).toISOString())
  if ((count ?? 0) > 4) return fail('Tạo ảnh quá nhanh, chờ 1 phút nhé', 429)
  try {
    const { bytes, mime } = await generate(prompt)
    const path = `${user.id}/${task.id}.${mime.split('/')[1] ?? 'png'}`
    const up = await db.storage.from('images').upload(path, bytes, { contentType: mime })
    if (up.error) throw new Error('Không lưu được ảnh')
    await db.from('user_files').insert({ user_id: user.id, path, kind: 'image', prompt })
    await db.from('ai_tasks').update({ status: 'done' }).eq('id', task.id)
    return json({ path })
  } catch (e) { return fail((e as Error).message, 502) }
})
