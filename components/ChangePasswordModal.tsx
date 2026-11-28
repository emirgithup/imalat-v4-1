import React, { useState } from 'react';
import { supabase } from '../supabaseClient';

interface ChangePasswordModalProps {
  email: string;
  onClose: () => void;
  onSuccess: () => void;
}

const inputClass =
  'w-full h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-text-primary-light dark:text-text-primary-dark focus:outline-none focus:ring-2 focus:ring-primary/40';

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({ email, onClose, onSuccess }) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!currentPassword || !newPassword || !confirmPassword) {
      setError('Lütfen tüm alanları doldurun.');
      return;
    }
    if (newPassword.length < 6) {
      setError('Yeni şifre en az 6 karakter olmalıdır.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Yeni şifreler birbiriyle eşleşmiyor.');
      return;
    }
    if (newPassword === currentPassword) {
      setError('Yeni şifre mevcut şifreden farklı olmalıdır.');
      return;
    }

    setIsSaving(true);
    try {
      // Mevcut şifreyi doğrula (açık kalmış bir oturumdan şifre değiştirilmesini önler)
      const { error: verifyError } = await supabase.auth.signInWithPassword({ email, password: currentPassword });
      if (verifyError) throw new Error('Mevcut şifre hatalı.');

      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
      if (updateError) throw updateError;

      onSuccess();
    } catch (err: any) {
      setError(err.message || 'Şifre değiştirilemedi.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[300] bg-black/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="change-password-title"
        className="w-full max-w-sm bg-white dark:bg-card-dark rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl p-7 flex flex-col gap-4"
      >
        <div className="flex items-center justify-between">
          <h2 id="change-password-title" className="text-lg font-extrabold text-text-primary-light dark:text-text-primary-dark">Şifre Değiştir</h2>
          <button type="button" onClick={onClose} aria-label="Kapat" className="text-slate-400 hover:text-slate-600">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
        <p className="text-xs text-text-secondary-light dark:text-text-secondary-dark truncate">{email}</p>

        <label className="flex flex-col gap-1.5 text-xs font-bold text-text-secondary-light dark:text-text-secondary-dark">
          Mevcut Şifre
          <input type="password" autoComplete="current-password" autoFocus value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className={inputClass} />
        </label>
        <label className="flex flex-col gap-1.5 text-xs font-bold text-text-secondary-light dark:text-text-secondary-dark">
          Yeni Şifre
          <input type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className={inputClass} />
        </label>
        <label className="flex flex-col gap-1.5 text-xs font-bold text-text-secondary-light dark:text-text-secondary-dark">
          Yeni Şifre (Tekrar)
          <input type="password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className={inputClass} />
        </label>

        {error && <p role="alert" className="text-xs font-bold text-red-600">{error}</p>}

        <button type="submit" disabled={isSaving} className="h-11 rounded-xl bg-primary text-white text-sm font-bold shadow-lg hover:bg-blue-600 disabled:opacity-60">
          {isSaving ? 'Kaydediliyor...' : 'Şifreyi Güncelle'}
        </button>
      </form>
    </div>
  );
};
