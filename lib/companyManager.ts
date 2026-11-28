import { supabase } from '../supabaseClient';

export interface ResolvedUserCompany {
  companyId: string;
  companyName: string;
  role: 'admin' | 'user';
}

/**
 * Kullanıcının şirketini ve rolünü veritabanından okur (company_members).
 * Tek doğruluk kaynağı veritabanıdır; RLS bu bilgiye göre veri erişimini kısıtlar.
 * Kullanıcı hiçbir şirkete bağlı değilse null döner.
 */
export const fetchUserCompany = async (userId: string): Promise<ResolvedUserCompany | null> => {
  const { data, error } = await supabase
    .from('company_members')
    .select('role, company_id, companies(name)')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  const company: any = Array.isArray(data.companies) ? data.companies[0] : data.companies;
  return {
    companyId: data.company_id,
    companyName: company?.name || data.company_id,
    role: data.role === 'admin' ? 'admin' : 'user',
  };
};
