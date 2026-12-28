import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { LayoutGrid, RotateCcw, ShieldCheck, Sparkles } from 'lucide-react';
import { IS_DEMO_MODE, setAdminToken } from '../lib/api';
import { resetDemoDatabase } from '../lib/demoBackend';

const DEMO_CLIENT_PATH = '/c/alexsandra-psicologa?t=demo2026token';
const DEMO_REQUEST_PATH = '/c/alexsandra-psicologa?t=demo2026token&view=solicitar';

export const DemoFloatingBar: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();

  if (!IS_DEMO_MODE) return null;

  const isAdmin = location.pathname.startsWith('/admin');
  const isRequests =
    location.pathname.startsWith('/c/') && location.search.includes('view=solicitar');
  const isClientApproval = location.pathname.startsWith('/c/') && !isRequests;

  const openAdmin = () => {
    setAdminToken('demo_admin_session_active');
    navigate('/admin');
  };

  return (
    <div className="bg-neutral-950 text-white border-b border-white/10 px-3 sm:px-5 py-2 text-xs z-50 relative">
      <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[10px] font-extrabold uppercase tracking-wider">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            Demo Interativa
          </span>
          <span className="text-neutral-300 hidden md:inline">
            Explore livremente o Painel ADM e o Portal da Cliente (alterações salvas no seu navegador).
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={openAdmin}
            className={`px-2.5 py-1 rounded-lg font-bold inline-flex items-center gap-1.5 transition ${
              isAdmin
                ? 'bg-white text-neutral-950'
                : 'bg-white/10 hover:bg-white/20 text-white'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Painel ADM</span>
          </button>

          <button
            type="button"
            onClick={() => navigate(DEMO_CLIENT_PATH)}
            className={`px-2.5 py-1 rounded-lg font-bold inline-flex items-center gap-1.5 transition ${
              isClientApproval
                ? 'bg-white text-neutral-950'
                : 'bg-white/10 hover:bg-white/20 text-white'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Portal Cliente</span>
          </button>

          <button
            type="button"
            onClick={() => navigate(DEMO_REQUEST_PATH)}
            className={`px-2.5 py-1 rounded-lg font-bold inline-flex items-center gap-1.5 transition ${
              isRequests
                ? 'bg-white text-neutral-950'
                : 'bg-white/10 hover:bg-white/20 text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Solicitar Criativo</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (window.confirm('Restaurar os dados iniciais da demonstração?')) {
                resetDemoDatabase();
              }
            }}
            className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/15 text-neutral-300 hover:text-white inline-flex items-center gap-1 transition ml-1"
            title="Restaurar dados iniciais da demonstração"
          >
            <RotateCcw className="w-3 h-3" />
            <span className="hidden sm:inline">Resetar</span>
          </button>
        </div>
      </div>
    </div>
  );
};
