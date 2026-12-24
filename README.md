# OMNIA AI – nền móng (giai đoạn 1–4)

## Cài đặt
1. Tạo project trên supabase.com (dùng project mới, trống).
2. SQL Editor: dán và chạy `supabase/migrations/001_core.sql`.
3. Triển khai cổng AI:
   npx supabase login
   npx supabase link --project-ref <ref>
   npx supabase secrets set GEMINI_API_KEY=... GEMINI_MODEL=<tên model lấy trong Google AI Studio> SITE_URL=http://localhost:5173
   npx supabase functions deploy ai-gateway
4. Sao chép `.env.example` thành `.env`, điền URL và anon key (không bao giờ điền service_role).
5. `npm install` rồi `npm run dev`.
6. Authentication > URL Configuration: đặt Site URL, thêm redirect `http://localhost:5173/**`.

## Cấp quyền Super Admin (chạy trong SQL Editor)
insert into user_roles select id,'super_admin' from auth.users where email='EMAIL_CUA_BAN';

## Netlify
Build `npm run build`, publish `dist`, thêm 2 biến VITE_*. Đổi SITE_URL thành địa chỉ Netlify.

## Chưa làm
Giao diện theo ảnh thiết kế, hồ sơ, quản lý phiên, song ngữ, sáng/tối, image/slides/research/voice/video/data,
xuất file, Admin đầy đủ, các bảng còn lại.
