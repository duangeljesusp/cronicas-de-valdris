import React, { useState } from 'react';
import { Download, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from './usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`flex items-center gap-2 rounded border border-sky-400/50 bg-sky-950/90 text-sky-100 hover:bg-sky-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'px-2.5 py-1.5 text-xs font-medium' : 'px-4 py-2.5 text-sm font-semibold'
        }`}
      >
        <Download className="w-4 h-4 text-sky-300" />
        <span>Instalar App (PWA)</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`flex items-center gap-2 rounded border border-amber-500/40 bg-[#141a26] text-amber-100 hover:bg-[#1e2636] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            compact ? 'px-2.5 py-1.5 text-xs font-medium' : 'px-4 py-2.5 text-sm font-semibold'
          }`}
        >
          <Download className="w-4 h-4 text-amber-400" />
          <span>Instalar en iOS</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 pointer-events-auto">
            <div className="valdris-panel w-full max-w-sm rounded-lg p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-display text-base font-bold text-amber-200">
                  Instalar Aetherion en iOS
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Cerrar guía de instalación"
                  className="p-1 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-sm text-slate-300 leading-relaxed">
                1. Pulsa el botón <strong>Compartir</strong> en la barra inferior de Safari.
                <br />
                2. Selecciona <strong>Añadir a pantalla de inicio</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full py-2 rounded bg-amber-600 hover:bg-amber-500 text-slate-950 font-semibold text-sm cursor-pointer"
              >
                Entendido
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed top-2 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded border border-amber-500/50 bg-[#1a140c] px-3 py-1.5 text-xs font-medium text-amber-200 pointer-events-none">
      <WifiOff className="w-3.5 h-3.5 text-amber-400" />
      <span>Sin conexión — Modo offline con progreso local activo</span>
    </div>
  );
};
