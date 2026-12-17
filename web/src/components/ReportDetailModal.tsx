import { useState } from 'react';
import { X, MapPin, Building2, Clock, Share2, Check, ThumbsUp } from 'lucide-react';
import {
  formatStatusText,
  getCategoryMeta,
  MODERATION_LABELS,
  PRIORITIES,
  STATUS_LABELS,
  type Report,
  type StatusHistoryEntry,
} from '../lib/domain';
import { getPhotoPublicUrl } from '../lib/supabase';
import CategoryIcon from './CategoryIcon';

interface Props {
  report: Report | null;
  history?: StatusHistoryEntry[];
  confirmed?: boolean;
  confirming?: boolean;
  onToggleConfirm?: (report: Report) => void;
  onClose: () => void;
}

const STEP_INDEX: Record<Report['status'], number> = {
  novo: 1,
  u_obradi: 2,
  rijeseno: 3,
};

export default function ReportDetailModal({
  report,
  history = [],
  confirmed = false,
  confirming = false,
  onToggleConfirm,
  onClose,
}: Props) {
  const [copied, setCopied] = useState(false);

  if (!report) return null;

  const cat = getCategoryMeta(report.kategorija);
  const status = STATUS_LABELS[report.status];
  const priority = PRIORITIES.find((p) => p.id === report.prioritet);
  const mod = report.moderation_status ? MODERATION_LABELS[report.moderation_status] : null;
  const photos = report.photos ?? [];
  const stepLevel = STEP_INDEX[report.status] ?? 1;

  const handleCopyShareLink = async () => {
    const shareUrl = `${window.location.origin}/?report=${encodeURIComponent(report.id)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore if clipboard permissions are blocked
    }
  };

  return (
    <dialog className="modal modal-open" open onCancel={onClose}>
      <div className="modal-box max-w-2xl bg-base-100 border border-base-300 rounded-3xl p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <CategoryIcon categoryId={report.kategorija} size="lg" />
            <div>
              <h3 className="font-extrabold text-xl tracking-tight">{cat.name}</h3>
              <p className="text-xs opacity-65 flex items-center gap-1 mt-0.5">
                <Clock className="w-3.5 h-3.5" />
                {new Date(report.created_at).toLocaleString('bs-BA')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              className="btn btn-sm btn-ghost rounded-full gap-1.5"
              onClick={() => void handleCopyShareLink()}
              title="Kopiraj link na ovu prijavu"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-success" />
                  <span className="text-xs text-success">Kopirano</span>
                </>
              ) : (
                <>
                  <Share2 className="w-4 h-4" />
                  <span className="hidden sm:inline text-xs">Kopiraj link</span>
                </>
              )}
            </button>
            <button
              type="button"
              className="btn btn-sm btn-circle btn-ghost"
              onClick={onClose}
              aria-label="Zatvori"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 mt-4">
          <div className="flex flex-wrap gap-2">
            <span className={`badge badge-soft ${status.badgeClass} font-bold`}>{status.label}</span>
            {priority && (
              <span className={`badge badge-soft ${priority.badgeClass} font-bold`}>
                Prioritet: {priority.label}
              </span>
            )}
            {report.opcina && (
              <span className="badge badge-soft badge-primary font-bold">{report.opcina}</span>
            )}
            {mod && report.moderation_status !== 'approved' && (
              <span className={`badge badge-outline ${mod.badgeClass}`}>{mod.label}</span>
            )}
          </div>

          {onToggleConfirm && (
            <button
              type="button"
              disabled={confirming}
              onClick={() => onToggleConfirm(report)}
              className={`btn btn-sm rounded-full gap-1.5 ${
                confirmed ? 'btn-primary shadow-xs' : 'btn-soft btn-primary'
              }`}
            >
              <ThumbsUp className="w-3.5 h-3.5" />
              <span>{confirmed ? 'Potvrđeno' : 'Potvrdi problem'}</span>
              <span className="badge badge-xs bg-base-100/80 text-base-content border-0 font-extrabold">
                {report.confirmations_count ?? 0}
              </span>
            </button>
          )}
        </div>

        {/* Horizontal Bento Status Progress Bar */}
        <div className="bg-base-200 rounded-2xl p-3 mt-4">
          <ul className="steps steps-horizontal w-full text-xs">
            <li className={`step ${stepLevel >= 1 ? 'step-primary font-bold' : ''}`}>Novo</li>
            <li className={`step ${stepLevel >= 2 ? 'step-primary font-bold' : ''}`}>U obradi</li>
            <li className={`step ${stepLevel >= 3 ? 'step-primary font-bold' : ''}`}>Riješeno</li>
          </ul>
        </div>

        <div className="space-y-4 mt-4">
          <div className="bg-base-200/70 rounded-2xl p-4 border border-base-300/60">
            <h4 className="text-xs uppercase font-bold opacity-60 mb-1.5">Opis problema</h4>
            <p className="whitespace-pre-wrap leading-relaxed text-sm">{report.opis}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="bg-base-200 rounded-2xl p-3.5 flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <div className="min-w-0">
                <span className="font-semibold block truncate">
                  {report.adresa || `${report.latitude.toFixed(5)}, ${report.longitude.toFixed(5)}`}
                </span>
                {report.adresa && (
                  <span className="text-[11px] opacity-60 font-mono block mt-0.5">
                    {report.latitude.toFixed(5)}, {report.longitude.toFixed(5)}
                  </span>
                )}
              </div>
            </div>
            <div className="bg-base-200 rounded-2xl p-3.5 flex items-center gap-2.5">
              <Building2 className="w-4 h-4 text-primary shrink-0" />
              <span className="font-semibold">{report.nadlezna_institucija || cat.institution}</span>
            </div>
          </div>

          {photos.length > 0 && (
            <div>
              <h4 className="text-xs uppercase font-bold opacity-60 mb-2">
                Fotografije ({photos.length})
              </h4>
              <div className="carousel carousel-center bg-base-200 rounded-2xl w-full space-x-3 p-3">
                {photos.map((photoPath, idx) => (
                  <div key={photoPath} className="carousel-item">
                    <img
                      src={getPhotoPublicUrl(photoPath)}
                      alt={`Fotografija prijave ${idx + 1}`}
                      className="rounded-2xl h-56 w-auto object-cover border border-base-300"
                      loading="lazy"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {history.length > 0 && (
            <div>
              <h4 className="text-xs uppercase font-bold opacity-60 mb-2">Historija statusa</h4>
              <ul className="timeline timeline-vertical timeline-compact">
                {history.map((entry) => (
                  <li key={entry.id}>
                    <div className="timeline-middle">
                      <span className="badge badge-xs badge-primary" />
                    </div>
                    <div className="timeline-end timeline-box rounded-2xl text-xs w-full">
                      <div className="flex justify-between gap-2 font-bold">
                        <span>
                          {formatStatusText(entry.old_status)} → {formatStatusText(entry.new_status)}
                        </span>
                        <span className="opacity-60 font-normal">
                          {new Date(entry.changed_at).toLocaleString('bs-BA')}
                        </span>
                      </div>
                      {entry.komentar && <p className="mt-1 opacity-80">{entry.komentar}</p>}
                    </div>
                    <hr />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="modal-action">
          <button type="button" className="btn btn-primary rounded-full px-6" onClick={onClose}>
            Zatvori
          </button>
        </div>
      </div>
      <div className="modal-backdrop bg-black/50 backdrop-blur-xs" onClick={onClose} />
    </dialog>
  );
}
