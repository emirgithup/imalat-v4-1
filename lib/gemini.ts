import { supabase } from '../supabaseClient';

export interface GenerateContentRequest {
  model: string;
  contents: unknown;
  config?: Record<string, unknown>;
}

/**
 * Gemini isteğini sunucudaki /api/gemini fonksiyonu üzerinden gönderir.
 * API anahtarı sadece sunucuda (Vercel ortam değişkeni) bulunur.
 */
export const generateContent = async (request: GenerateContentRequest): Promise<string> => {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Oturum bulunamadı.');

  const res = await fetch('/api/gemini', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify(request),
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Gemini isteği başarısız (${res.status}).`);
  return typeof json.text === 'string' ? json.text : '';
};
