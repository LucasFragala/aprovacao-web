import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, ExternalLink, Lock } from 'lucide-react';
import { IS_DEMO_MODE, adminLogin, buildClientPortalUrl, fetchDemoLink } from '../lib/api';

export const AdminLoginPage: React.FC = () => {
  const navigate = useNavigate();
  const [password, setPassword] = useState(IS_DEMO_MODE ? 'admin123' : '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [demoUrl, setDemoUrl] = useState<string | null>(null);

  useEffect(() => {
    fetchDemoLink().then((res) => {
      if (res?.slug && res?.token) {
        setDemoUrl(buildClientPortalUrl(res.slug, res.token));
      } else if (res?.url) {
        setDemoUrl(res.url);
      }
    });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await adminLogin(password);
      navigate('/admin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao entrar.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F7F9] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl border border-neutral-200 p-8 shadow-[0_20px_50px_-20px_rgba(15,23,42,0.12)]">
        <div className="w-12 h-12 rounded-2xl bg-neutral-950 text-white flex items-center justify-center mb-5">
          <Lock className="w-5 h-5" />
        </div>
        <h1 className="text-2xl font-extrabold text-neutral-950 tracking-tight">
          Painel da Agência
        </h1>
        <p className="text-sm text-neutral-500 mt-1.5">
          Gerencie a base de clientes, monte o grid do Instagram e acompanhe aprovações e ajustes.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-1.5">
              Senha do Administrador
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Digite sua senha (padrão local: admin123)"
              required
              className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-900 focus:bg-white focus:border-neutral-900 focus:outline-none transition"
            />
          </div>

          {error && (
            <p className="text-xs font-medium text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-neutral-950 hover:bg-neutral-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition disabled:opacity-50"
          >
            <span>{loading ? 'Entrando...' : 'Entrar no painel ADM'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        {demoUrl && (
          <div className="mt-6 pt-5 border-t border-neutral-100 text-center">
            <p className="text-xs text-neutral-500 mb-2">Quer testar a visão do cliente agora?</p>
            <a
              href={demoUrl}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline"
            >
              <span>Abrir portal demo (Alexsandra Clemente)</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}
      </div>
    </div>
  );
};
