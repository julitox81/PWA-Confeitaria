/**
 * Arquivo: src/app/login/page.tsx
 * Módulo: Tela de Autenticação do Sistema
 * Desenvolvido por: Júlio Carnicelli
 */

'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { useRouter } from 'next/navigation';
import { Store, Lock, Mail, ArrowRight } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    document.title = `Login | Desenvolvido por Júlio Carnicelli`;
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) throw error;

      if (data.user) {
        const { data: userStores, error: storeError } = await supabase
          .from('user_stores')
          .select('role, store_id')
          .eq('user_id', data.user.id);

        if (storeError || !userStores || userStores.length === 0) {
          setErrorMsg('Este usuário não está vinculado a nenhuma loja.');
          await supabase.auth.signOut();
          setLoading(false);
          return;
        }

        const isAdmin = userStores.some((s) => s.role === 'admin');
        if (isAdmin) {
          router.push('/admin');
        } else {
          router.push('/');
        }
      }
    } catch (err: any) {
      console.error('Erro no login:', err);
      setErrorMsg(err.message || 'E-mail ou senha incorretos.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-between p-4">
      <div className="flex-1 flex items-center justify-center">
        <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-8 border border-slate-200 space-y-6">
          <div className="text-center space-y-2">
            <div className="inline-flex bg-pink-100 p-3 rounded-xl text-pink-600 mb-2">
              <Store className="w-8 h-8" />
            </div>
            <h1 className="text-2xl font-bold text-slate-800">Painel de Confeitarias</h1>
            <p className="text-xs text-slate-500">Entre com suas credenciais para acessar a operação</p>
          </div>

          {errorMsg && (
            <div className="bg-red-50 border border-red-200 text-red-600 text-xs p-3 rounded-lg text-center font-medium">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">E-mail</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="email"
                  required
                  placeholder="seu@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full text-xs pl-9 pr-3 py-2.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-pink-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Senha</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="password"
                  required
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full text-xs pl-9 pr-3 py-2.5 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-pink-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-pink-600 hover:bg-pink-700 text-white font-semibold text-xs py-3 rounded-lg transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shadow-sm"
            >
              {loading ? 'Entrando...' : 'Entrar no Sistema'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="text-center pt-2 border-t border-slate-100">
            <p className="text-[11px] text-slate-400">Acesso restrito a gestores e funcionários autorizados.</p>
          </div>
        </div>
      </div>

      {/* RODAPÉ DO LOGIN */}
      <footer className="py-4 text-center text-xs text-slate-400">
        <span>Desenvolvido por Júlio Carnicelli</span>
      </footer>
    </div>
  );
}