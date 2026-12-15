import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ShieldAlert, ShieldCheck, Check, XCircle, Eye, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  computeStats,
  getCategoryMeta,
  MODERATION_LABELS,
  PRIORITIES,
  STATUS_LABELS,
  type ModerationStatus,
  type Report,
  type ReportStatus,
  type StatusHistoryEntry,
} from '../lib/domain';
import {
  fetchAllReportsForModeration,
  fetchStatusHistory,
  updateReportModeration,
} from '../lib/reportsApi';
import { getPhotoPublicUrl } from '../lib/supabase';

export default function AdminDashboardPage() {
  const { user, isAnonymous, role, authReady, signIn } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'pending' | 'all' | 'rejected'>('pending');

  const [editing, setEditing] = useState<Report | null>(null);
  const [editStatus, setEditStatus] = useState<ReportStatus>('novo');
  const [editModeration, setEditModeration] = useState<ModerationStatus>('approved');
  const [editReason, setEditReason] = useState('');
  const [editHistory, setEditHistory] = useState<StatusHistoryEntry[]>([]);
  const [saving, setSaving] = useState(false);

  const isStaff = role === 'admin' || role === 'moderator';

  const loadReports = useCallback(async () => {
    if (!isStaff) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAllReportsForModeration();
      setReports(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Greška pri učitavanju prijava.');
    } finally {
      setLoading(false);
    }
  }, [isStaff]);

  useEffect(() => {
    if (isStaff) {
      void loadReports();
    }
  }, [isStaff, loadReports]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSigningIn(true);
    try {
      await signIn(email, password);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Neuspješna prijava.');
    } finally {
      setSigningIn(false);
    }
  };

  const openTriageModal = async (report: Report) => {
    setEditing(report);
    setEditStatus(report.status);
    setEditModeration(report.moderation_status ?? 'approved');
    setEditReason(report.moderation_reason ?? '');
    const hist = await fetchStatusHistory(report.id);
    setEditHistory(hist);
  };

  const handleQuickModeration = async (report: Report, moderation: ModerationStatus) => {
    setError(null);
    try {
      const updated = await updateReportModeration(report.id, {
        status: report.status,
        moderation_status: moderation,
        moderation_reason:
          moderation === 'rejected' ? 'Odbijeno od strane moderatora' : 'Odobreno',
      });
      setReports((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ažuriranje nije uspjelo.');
    }
  };

  const handleSaveTriage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await updateReportModeration(editing.id, {
        status: editStatus,
        moderation_status: editModeration,
        moderation_reason: editReason,
      });
      setReports((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setEditing(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Greška pri spremanju izmjena.');
    } finally {
      setSaving(false);
    }
  };

  const stats = useMemo(() => computeStats(reports), [reports]);
  const visibleReports = useMemo(() => {
    if (activeTab === 'pending') {
      return reports.filter((r) => r.moderation_status === 'pending');
    }
    if (activeTab === 'rejected') {
      return reports.filter((r) => r.moderation_status === 'rejected');
    }
    return reports;
  }, [reports, activeTab]);

  if (!authReady) {
    return (
      <div className="flex justify-center py-20">
        <span className="loading loading-spinner loading-lg text-primary" />
      </div>
    );
  }

  if (isAnonymous || !user) {
    return (
      <div className="max-w-md mx-auto px-4 py-12">
        <div className="card bg-base-100 border border-base-300 shadow-md">
          <div className="card-body space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-primary/15 text-primary">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-xl font-bold">Prijava za moderatore</h1>
                <p className="text-xs opacity-70">Zaštićeni pristup općinskim i admin službama</p>
              </div>
            </div>

            {authError && (
              <div role="alert" className="alert alert-error text-sm">
                <span>{authError}</span>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-3">
              <fieldset className="fieldset">
                <legend className="fieldset-legend">Email</legend>
                <input
                  type="email"
                  className="input input-bordered w-full"
                  placeholder="admin@primjer.ba"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </fieldset>

              <fieldset className="fieldset">
                <legend className="fieldset-legend">Lozinka</legend>
                <input
                  type="password"
                  className="input input-bordered w-full"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </fieldset>

              <button type="submit" className="btn btn-primary w-full mt-2" disabled={signingIn}>
                {signingIn ? <span className="loading loading-spinner loading-sm" /> : 'Prijavi se'}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  if (!isStaff) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12">
        <div role="alert" className="alert alert-warning shadow-sm flex-col items-start gap-3">
          <div className="flex items-center gap-2 font-bold">
            <ShieldAlert className="w-5 h-5" />
            <span>Nemate moderatorske ili administratorske ovlasti</span>
          </div>
          <p className="text-sm">
            Prijavljeni ste kao <strong>{user.email}</strong> (uloga: <code>{role}</code>). Da
            biste upravljali prijavama, dodijelite ovom računu ulogu <code>admin</code> u Supabase
            SQL Editoru:
          </p>
          <pre className="mockup-code w-full text-xs p-4 overflow-x-auto bg-neutral text-neutral-content rounded-box">
            <code>{`INSERT INTO public.user_roles (user_id, role)\nVALUES ('${user.id}', 'admin')\nON CONFLICT (user_id) DO UPDATE SET role = 'admin';`}</code>
          </pre>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold flex items-center gap-2">
            <ShieldCheck className="w-7 h-7 text-primary" />
            Admin &amp; Moderacijski Panel
          </h1>
          <p className="text-sm opacity-75">
            Pregledajte pristigle fotografije, odobrite prijave i ažurirajte status rješavanja.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-outline btn-sm gap-2"
          onClick={() => void loadReports()}
          disabled={loading}
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Osvježi red
        </button>
      </div>

      {/* Stats */}
      <div className="stats stats-vertical sm:stats-horizontal bg-base-100 border border-base-300 shadow-xs w-full">
        <div className="stat">
          <div className="stat-title">Čeka moderaciju</div>
          <div className="stat-value text-warning">{stats.pendingModeration}</div>
        </div>
        <div className="stat">
          <div className="stat-title">Ukupno u bazi</div>
          <div className="stat-value">{stats.total}</div>
        </div>
        <div className="stat">
          <div className="stat-title">Kritične prijave</div>
          <div className="stat-value text-error">{stats.critical}</div>
        </div>
        <div className="stat">
          <div className="stat-title">Riješeno</div>
          <div className="stat-value text-success">{stats.resolved}</div>
        </div>
      </div>

      {error && (
        <div role="alert" className="alert alert-error">
          <span>{error}</span>
        </div>
      )}

      {/* DaisyUI Tabs */}
      <div role="tablist" className="tabs tabs-box bg-base-100 border border-base-300 p-1 w-fit">
        <button
          type="button"
          role="tab"
          className={`tab gap-2 ${activeTab === 'pending' ? 'tab-active' : ''}`}
          onClick={() => setActiveTab('pending')}
        >
          Na čekanju
          <span className="badge badge-warning badge-xs">{stats.pendingModeration}</span>
        </button>
        <button
          type="button"
          role="tab"
          className={`tab ${activeTab === 'all' ? 'tab-active' : ''}`}
          onClick={() => setActiveTab('all')}
        >
          Sve prijave ({reports.length})
        </button>
        <button
          type="button"
          role="tab"
          className={`tab ${activeTab === 'rejected' ? 'tab-active' : ''}`}
          onClick={() => setActiveTab('rejected')}
        >
          Odbijene
        </button>
      </div>

      {/* Moderation Table */}
      <div className="card bg-base-100 border border-base-300 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="table table-zebra">
            <thead>
              <tr>
                <th>Prijava</th>
                <th>Opis</th>
                <th>Status</th>
                <th>Moderacija</th>
                <th>Datum</th>
                <th className="text-right">Akcije</th>
              </tr>
            </thead>
            <tbody>
              {visibleReports.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-10 opacity-65">
                    Nema prijava u ovom prikazu.
                  </td>
                </tr>
              ) : (
                visibleReports.map((report) => {
                  const cat = getCategoryMeta(report.kategorija);
                  const st = STATUS_LABELS[report.status];
                  const modKey = report.moderation_status ?? 'approved';
                  const mod = MODERATION_LABELS[modKey];
                  const pr = PRIORITIES.find((p) => p.id === report.prioritet);
                  const thumb =
                    report.photos && report.photos.length > 0
                      ? getPhotoPublicUrl(report.photos[0])
                      : null;

                  return (
                    <tr key={report.id}>
                      <td>
                        <div className="flex items-center gap-3">
                          {thumb ? (
                            <div className="avatar">
                              <div className="mask mask-squircle w-11 h-11">
                                <img src={thumb} alt={cat.name} />
                              </div>
                            </div>
                          ) : (
                            <span className="text-2xl">{cat.icon}</span>
                          )}
                          <div>
                            <div className="font-bold text-sm">{cat.name}</div>
                            {pr && (
                              <span className={`badge badge-xs ${pr.badgeClass}`}>{pr.label}</span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="max-w-xs">
                        <p className="text-xs line-clamp-2">{report.opis}</p>
                        <p className="text-[11px] opacity-60 mt-0.5">
                          {report.nadlezna_institucija || cat.institution}
                        </p>
                      </td>
                      <td>
                        <span className={`badge badge-sm ${st.badgeClass}`}>{st.label}</span>
                      </td>
                      <td>
                        <span className={`badge badge-sm badge-outline ${mod.badgeClass}`}>
                          {mod.label}
                        </span>
                      </td>
                      <td className="text-xs opacity-75 whitespace-nowrap">
                        {new Date(report.created_at).toLocaleString('bs-BA')}
                      </td>
                      <td>
                        <div className="flex justify-end gap-1">
                          {modKey !== 'approved' && (
                            <button
                              type="button"
                              className="btn btn-success btn-xs"
                              title="Odobri"
                              onClick={() => void handleQuickModeration(report, 'approved')}
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {modKey !== 'rejected' && (
                            <button
                              type="button"
                              className="btn btn-error btn-xs btn-outline"
                              title="Odbij"
                              onClick={() => void handleQuickModeration(report, 'rejected')}
                            >
                              <XCircle className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-ghost btn-xs gap-1"
                            onClick={() => void openTriageModal(report)}
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Obradi
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Triage & Status Edit Modal */}
      {editing && (
        <dialog className="modal modal-open" open onCancel={() => setEditing(null)}>
          <div className="modal-box max-w-2xl bg-base-100 border border-base-300">
            <h3 className="font-bold text-lg">
              Obrada prijave — {getCategoryMeta(editing.kategorija).name}
            </h3>
            <p className="text-xs opacity-70 mt-1">{editing.opis}</p>

            {editing.photos && editing.photos.length > 0 && (
              <div className="carousel carousel-center bg-base-200 rounded-box w-full space-x-3 p-3 mt-4">
                {editing.photos.map((p, idx) => (
                  <div key={p} className="carousel-item">
                    <img
                      src={getPhotoPublicUrl(p)}
                      alt={`Dokaz ${idx + 1}`}
                      className="rounded-box h-48 object-cover"
                    />
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleSaveTriage} className="space-y-4 mt-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <fieldset className="fieldset">
                  <legend className="fieldset-legend">Status rješavanja</legend>
                  <select
                    className="select select-bordered w-full"
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as ReportStatus)}
                  >
                    <option value="novo">Novo</option>
                    <option value="u_obradi">U obradi</option>
                    <option value="rijeseno">Riješeno</option>
                  </select>
                </fieldset>

                <fieldset className="fieldset">
                  <legend className="fieldset-legend">Status moderacije</legend>
                  <select
                    className="select select-bordered w-full"
                    value={editModeration}
                    onChange={(e) => setEditModeration(e.target.value as ModerationStatus)}
                  >
                    <option value="pending">Na čekanju</option>
                    <option value="approved">Odobreno (javno vidljivo)</option>
                    <option value="rejected">Odbijeno (skriveno)</option>
                  </select>
                </fieldset>
              </div>

              <fieldset className="fieldset">
                <legend className="fieldset-legend">Bilješka moderatora (audit log)</legend>
                <textarea
                  className="textarea textarea-bordered w-full"
                  rows={2}
                  placeholder="Npr. Proslijeđeno Vatrogasnoj brigadi Sarajevo..."
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                />
              </fieldset>

              {editHistory.length > 0 && (
                <div>
                  <p className="text-xs font-bold opacity-65 mb-2">Dosadašnje izmjene</p>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto text-xs">
                    {editHistory.map((h) => (
                      <div key={h.id} className="bg-base-200 rounded-lg p-2 flex justify-between">
                        <span>
                          <strong>{h.old_status ?? '—'} → {h.new_status}</strong>
                          {h.komentar ? ` — ${h.komentar}` : ''}
                        </span>
                        <span className="opacity-60">
                          {new Date(h.changed_at).toLocaleString('bs-BA')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="modal-action">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setEditing(null)}
                >
                  Odustani
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? <span className="loading loading-spinner loading-sm" /> : 'Sačuvaj izmjene'}
                </button>
              </div>
            </form>
          </div>
          <div className="modal-backdrop bg-black/50" onClick={() => setEditing(null)} />
        </dialog>
      )}
    </div>
  );
}
