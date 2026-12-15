import { useState } from 'react';
import { X, MapPin, Building2, Clock, Share2, Check } from 'lucide-react';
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

interface Props {
  report: Report | null;
  history?: StatusHistoryEntry[];
  onClose: () => void;
}

export default function ReportDetailModal({ report, history = [], onClose }: Props) {
  const [copied, setCopied] = useState(false);

  if (!report) return null;

  const cat = getCategoryMeta(report.kategorija);
  const status = STATUS_LABELS[report.status];
  const priority = PRIORITIES.find((p) => p.id === report.prioritet);
  const mod = report.moderation_status ? MODERATION_LABELS[report.moderation_status] : null;
  const photos = report.photos ?? [];

  const handleCopyShareLink = async () => {
    const shareUrl = `${window.location.origin}/?report=${encodeURIComponent(report.id)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored if clipboard permissions are blocked
    }
  };

  return (
    <dialog className="modal modal-open" open onCancel={onClose}>
      <div className="modal-box max-w-2xl bg-base-100 border border-base-300">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-3xl">{cat.icon}</span>
            <div>
              <h3 className="font-bold text-xl">{cat.name}</h3>
              <p className="text-xs opacity-65 flex items-center gap-1 mt-0.5">
                <Clock className="w-3.5 h-3.5" />
                {new Date(report.created_at).toLocaleString('bs-BA')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              className="btn btn-sm btn-ghost gap-1.5"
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

        <div className="flex flex-wrap gap-2 mt-4">
          <span className={`badge ${status.badgeClass}`}>{status.label}</span>
          {priority && (
            <span className={`badge ${priority.badgeClass}`}>Prioritet: {priority.label}</span>
          )}
          {mod && report.moderation_status !== 'approved' && (
            <span className={`badge badge-outline ${mod.badgeClass}`}>{mod.label}</span>
          )}
        </div>

        <div className="divider my-3" />

        <div className="space-y-4">
          <div>
            <h4 className="text-xs uppercase font-semibold opacity-60 mb-1">Opis problema</h4>
            <p className="whitespace-pre-wrap leading-relaxed text-sm">{report.opis}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="bg-base-200 rounded-box p-3 flex items-center gap-2">
              <MapPin className="w-4 h-4 text-primary shrink-0" />
              <span>
                {report.latitude.toFixed(5)}, {report.longitude.toFixed(5)}
              </span>
            </div>
            <div className="bg-base-200 rounded-box p-3 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-primary shrink-0" />
              <span>{report.nadlezna_institucija || cat.institution}</span>
            </div>
          </div>

          {photos.length > 0 && (
            <div>
              <h4 className="text-xs uppercase font-semibold opacity-60 mb-2">
                Fotografije ({photos.length})
              </h4>
              <div className="carousel carousel-center bg-base-200 rounded-box w-full space-x-3 p-3">
                {photos.map((photoPath, idx) => (
                  <div key={photoPath} className="carousel-item">
                    <img
                      src={getPhotoPublicUrl(photoPath)}
                      alt={`Fotografija prijave ${idx + 1}`}
                      className="rounded-box h-56 w-auto object-cover border border-base-300"
                      loading="lazy"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {history.length > 0 && (
            <div>
              <h4 className="text-xs uppercase font-semibold opacity-60 mb-2">
                Historija statusa
              </h4>
              <ul className="timeline timeline-vertical timeline-compact">
                {history.map((entry) => (
                  <li key={entry.id}>
                    <div className="timeline-middle">
                      <span className="badge badge-xs badge-primary" />
                    </div>
                    <div className="timeline-end timeline-box text-xs w-full">
                      <div className="flex justify-between gap-2 font-semibold">
                        <span>
                          {formatStatusText(entry.old_status)} → {formatStatusText(entry.new_status)}
                        </span>
                        <span className="opacity-60">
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
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Zatvori
          </button>
        </div>
      </div>
      <div className="modal-backdrop bg-black/50" onClick={onClose} />
    </dialog>
  );
}
