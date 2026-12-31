import React from 'react';
import {LocateFixed, MapPinOff, RefreshCw, Settings, X} from 'lucide-react';
import {openNativeAppSettings} from '../utils/notifications';

export type GpsIssueType = 'denied' | 'disabled' | 'unsupported' | 'policy';

interface GpsPromptDialogProps {
  issue: GpsIssueType;
  onRetry: () => void;
  onClose: () => void;
}

export const GpsPromptDialog: React.FC<GpsPromptDialogProps> = ({
  issue,
  onRetry,
  onClose,
}) => {
  const isDenied = issue === 'denied';
  const isPolicy = issue === 'policy';
  const isUnsupported = issue === 'unsupported';

  const title = isUnsupported
    ? 'GPS não disponível neste aparelho'
    : isPolicy
      ? 'Localização bloqueada nesta janela'
      : isDenied
        ? 'Permita o acesso à localização'
        : 'Ative o GPS do aparelho';

  const description = isUnsupported
    ? 'Este dispositivo ou navegador não oferece suporte à leitura de coordenadas GPS.'
    : isPolicy
      ? 'A janela de visualização atual está bloqueando o acesso à localização. Abra o Calha diretamente no navegador (ou no aplicativo instalado) para liberar o GPS normalmente.'
      : isDenied
        ? 'O acesso à localização foi negado ou desativado no Android/navegador. Veja como liberar novamente para que o Calha funcione somente com GPS:'
        : 'O GPS parece estar desligado ou sem sinal de satélite no momento. Ative a Localização nas configurações rápidas do celular e, se possível, vá para uma área aberta.';

  const hasNativeBridge = typeof window !== 'undefined' && 'CalhaNative' in window;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/45 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="gps-prompt-title"
    >
      <div className="w-full max-w-sm rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-2xl dark:bg-slate-900">
        <div className="flex items-start justify-between gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
            {isDenied || isUnsupported || isPolicy ? (
              <MapPinOff className="h-5 w-5" />
            ) : (
              <LocateFixed className="h-5 w-5" />
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            aria-label="Fechar aviso de GPS"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <h3
          id="gps-prompt-title"
          className="mt-3 text-base font-semibold text-slate-900 dark:text-white"
        >
          {title}
        </h3>

        <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {description}
        </p>

        {isDenied && (
          <ol className="mt-3 space-y-1.5 rounded-xl bg-slate-100/80 p-3 text-xs leading-relaxed text-slate-700 dark:bg-slate-800/80 dark:text-slate-200">
            <li>
              <strong>No APK / Android:</strong> Configurações → Apps → <strong>Calha</strong> (ou <strong>Chrome</strong>, se gerado pelo PWABuilder) → Permissões → <strong>Localização → Permitir</strong>.
            </li>
            <li>
              <strong>Se a opção não aparecer no APK:</strong> gere o APK novamente usando <code>android/app/src/main/AndroidManifest.xml</code>, que já inclui <code>ACCESS_FINE_LOCATION</code> e <code>ACCESS_COARSE_LOCATION</code>.
            </li>
            <li>
              <strong>No navegador:</strong> toque no ícone de cadeado ou configurações ao lado do endereço e permita <strong>Localização</strong>.
            </li>
          </ol>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Agora não
          </button>
          {isDenied && hasNativeBridge && (
            <button
              type="button"
              onClick={() => {
                if (!openNativeAppSettings()) onRetry();
              }}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-cyan-700 px-3 py-2 text-sm font-medium text-cyan-800 hover:bg-cyan-50 dark:border-cyan-400 dark:text-cyan-300 dark:hover:bg-cyan-950/40"
            >
              <Settings className="h-4 w-4" />
              Ajustes
            </button>
          )}
          {!isUnsupported && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-cyan-700 px-3 py-2 text-sm font-medium text-white hover:bg-cyan-800"
            >
              <RefreshCw className="h-4 w-4" />
              Tentar novamente
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
