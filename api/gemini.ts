// Vercel Function: Gemini anahtarını tarayıcıya göstermeden istekleri iletir.
// Sadece oturum açmış şirket adminleri kullanabilir (uygulamada AI özellikleri admin ekranında).
import { GoogleGenAI } from '@google/genai';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../supabaseConfig.js'; // ESM: Vercel'de uzantı gerekli

const ALLOWED_MODELS = new Set(['gemini-2.5-flash']);

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

export async function POST(request: Request): Promise<Response> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return json(500, { error: 'Sunucuda GEMINI_API_KEY tanımlı değil.' });

  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return json(401, { error: 'Oturum gerekli.' });

  // Kullanıcının kendi token'ıyla sorgu: RLS sadece kendi üyeliğini gösterir
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: userError } = await supabase.auth.getUser(token);
  if (userError || !userData.user) return json(401, { error: 'Oturum geçersiz.' });

  const { data: member, error: memberError } = await supabase
    .from('company_members')
    .select('role')
    .eq('user_id', userData.user.id)
    .maybeSingle();
  if (memberError) return json(500, { error: 'Yetki kontrolü yapılamadı.' });
  if (member?.role !== 'admin') return json(403, { error: 'Bu özellik sadece şirket adminleri içindir.' });

  let body: any;
  try {
    body = await request.json();
  } catch {
    return json(400, { error: 'Geçersiz istek.' });
  }
  if (!body || typeof body.model !== 'string' || !ALLOWED_MODELS.has(body.model) || !body.contents) {
    return json(400, { error: 'Geçersiz model veya içerik.' });
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: body.model,
      contents: body.contents,
      ...(body.config && typeof body.config === 'object' ? { config: body.config } : {}),
    });
    return json(200, { text: response.text ?? '' });
  } catch (err: any) {
    console.error('Gemini error:', err);
    return json(502, { error: 'Gemini yanıt vermedi.' });
  }
}
