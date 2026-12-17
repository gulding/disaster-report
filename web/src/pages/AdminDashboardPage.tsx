import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  Check,
  XCircle,
  Eye,
  RefreshCw,
  Search,
  Trash2,
  Ban,
  UserCheck,
  Clock,
  Activity,
  AlertTriangle,
  Download,
  BarChart3,
  ThumbsUp,
  MapPin,
} from 'lucide-react';
import CategoryIcon from '../components/CategoryIcon';
import { useAuth } from '../context/AuthContext';
import {
  CATEGORIES,
  computeStats,
  extractMunicipalities,
  filterReports,
  formatStatusText,
  getCategoryMeta,
  MODERATION_LABELS,
  PRIORITIES,
  STATUS_LABELS,
  type BannedUser,
  type ModerationStatus,
  type Report,
  type ReportCategoryId,
  type ReportPriorityId,
  type ReportStatus,
  type StatusHistoryEntry,
} from '../lib/domain';
import {
  buildReportsCsv,
  computeAdminAnalytics,
  formatResolutionDurationBs,
} from '../lib/analytics';
import {
  banUser,
  deleteSpamReport,
  fetchAllReportsForModeration,
  fetchBannedUsers,
  fetchStatusHistory,
  unbanUser,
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
  const [bannedUsers, setBannedUsers] = useState<BannedUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'pending' | 'all' | 'rejected' | 'banned'>('pending');

  // Admin table filters
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<ReportCategoryId | 'all'>('all');
  const [priorityFilter, setPriorityFilter] = useState<ReportPriorityId | 'all'>('all');
  const [municipalityFilter, setMunicipalityFilter] = useState<string>('all');
  const [showAnalytics, setShowAnalytics] = useState(false);

  // Triage modal state
  const [editing, setEditing] = useState<Report | null>(null);
  const [editStatus, setEditStatus] = useState<ReportStatus>('novo');
  const [editModeration, setEditModeration] = useState<ModerationStatus>('approved');
  const [editReason, setEditReason] = useState('');
  const [editHistory, setEditHistory] = useState<StatusHistoryEntry[]>([]);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [banReason, setBanReason] = useState('');
  const [banning, setBanning] = useState(false);

  const isStaff = role === 'admin' || role === 'moderator';
  const isAdmin = role === 'admin';

  const loadData = useCallback(async () => {
    if (!isStaff) return;
    setLoading(true);
    setError(null);
    try {
      const [allReports, bans] = await Promise.all([
        fetchAllReportsForModeration(),
        fetchBannedUsers(),
      ]);
      setReports(allReports);
      setBannedUsers(bans);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Greška pri učitavanju prijava.');
    } finally {
      setLoading(false);
    }
  }, [isStaff]);

  useEffect(() => {
    if (isStaff) {
      void loadData();
    }
  }, [isStaff, loadData]);

  const bannedIds = useMemo(() => new Set(bannedUsers.map((b) => b.user_id)), [bannedUsers]);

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
    setConfirmDelete(false);
    setBanReason('');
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

  const handleDeleteReport = async () => {
    if (!editing || !isAdmin) return;
    setSaving(true);
    setError(null);
    try {
      await deleteSpamReport(editing);
      setReports((prev) => prev.filter((r) => r.id !== editing.id));
      setEditing(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Brisanje prijave nije uspjelo.');
    } finally {
      setSaving(false);
    }
  };

  const handleBanAuthor = async () => {
    if (!editing?.user_id || !user) return;
    setBanning(true);
    setError(null);
    try {
      const record = await banUser(
        editing.user_id,
        banReason || editReason || 'Zloupotreba / spam',
        user.id
      );
      setBannedUsers((prev) => [record, ...prev.filter((b) => b.user_id !== record.user_id)]);
      // Also mark current report rejected
      const updated = await updateReportModeration(editing.id, {
        status: editing.status,
        moderation_status: 'rejected',
        moderation_reason: banReason || 'Autor blokiran zbog zloupotrebe',
      });
      setReports((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setEditing(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Blokiranje korisnika nije uspjelo.');
    } finally {
      setBanning(false);
    }
  };

  const handleUnban = async (userId: string) => {
    setError(null);
    try {
      await unbanUser(userId);
      setBannedUsers((prev) => prev.filter((b) => b.user_id !== userId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Odblokiranje nije uspjelo.');
    }
  };

  const stats = useMemo(() => computeStats(reports), [reports]);
  const analytics = useMemo(() => computeAdminAnalytics(reports), [reports]);
  const municipalities = useMemo(() => extractMunicipalities(reports), [reports]);

  const visibleReports = useMemo(() => {
    const base =
      activeTab === 'pending'
        ? reports.filter((r) => r.moderation_status === 'pending')
        : activeTab === 'rejected'
          ? reports.filter((r) => r.moderation_status === 'rejected')
          : reports;

    return filterReports(base, {
      query,
      category: categoryFilter,
      status: 'all',
      priority: priorityFilter,
      municipality: municipalityFilter,
    });
  }, [reports, activeTab, query, categoryFilter, priorityFilter, municipalityFilter]);

  const handleExportCsv = () => {
    const csv = buildReportsCsv(visibleReports);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `prijavi-problem-bih-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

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
        <div className="card rounded-3xl bg-base-100 border border-base-300 shadow-md">
          <div className="card-body p-6 sm:p-7 space-y-4">
            <div className="flex items-center gap-3.5">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-primary/15 text-primary shrink-0">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-xl font-extrabold tracking-tight">Prijava za moderatore</h1>
                <p className="text-xs opacity-70">Zaštićeni pristup općinskim i admin službama</p>
              </div>
            </div>

            {authError && (
              <div role="alert" className="alert alert-error rounded-2xl text-sm">
                <span>{authError}</span>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-3">
              <fieldset className="fieldset">
                <legend className="fieldset-legend font-semibold">Email</legend>
                <input
                  type="email"
                  className="input input-bordered rounded-2xl w-full bg-base-200/40"
                  placeholder="admin@primjer.ba"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </fieldset>

              <fieldset className="fieldset">
                <legend className="fieldset-legend font-semibold">Lozinka</legend>
                <input
                  type="password"
                  className="input input-bordered rounded-2xl w-full bg-base-200/40"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </fieldset>

              <button
                type="submit"
                className="btn btn-primary rounded-full w-full mt-2 shadow-xs"
                disabled={signingIn}
              >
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
        <div
          role="alert"
          className="alert alert-warning rounded-3xl shadow-sm flex-col items-start gap-3 p-6"
        >
          <div className="flex items-center gap-2 font-bold">
            <ShieldAlert className="w-5 h-5" />
            <span>Nemate moderatorske ili administratorske ovlasti</span>
          </div>
          <p className="text-sm">
            Prijavljeni ste kao <strong>{user.email}</strong> (uloga: <code>{role}</code>). Da
            biste upravljali prijavama, dodijelite ovom računu ulogu <code>admin</code> u Supabase
            SQL Editoru:
          </p>
          <pre className="mockup-code w-full text-xs p-4 overflow-x-auto bg-neutral text-neutral-content rounded-2xl">
            <code>{`INSERT INTO public.user_roles (user_id, role)\nVALUES ('${user.id}', 'admin')\nON CONFLICT (user_id) DO UPDATE SET role = 'admin';`}</code>
          </pre>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-6 py-6 space-y-6">
      {/* Bento Header */}
      <div className="rounded-3xl bg-base-100 border border-base-300 shadow-xs p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5">
          <span className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-primary/15 text-primary shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-extrabold tracking-tight">
                Admin &amp; Moderacijski Panel
              </h1>
              <span className="badge badge-soft badge-accent badge-sm uppercase font-bold">
                {role}
              </span>
            </div>
            <p className="text-sm opacity-75 mt-0.5">
              Pregledajte pristigle fotografije, odobrite prijave, blokirajte spamere i ažurirajte
              status rješavanja.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
          <button
            type="button"
            className={`btn btn-sm rounded-full gap-1.5 px-4 ${
              showAnalytics ? 'btn-primary' : 'btn-ghost bg-base-200/80'
            }`}
            onClick={() => setShowAnalytics((v) => !v)}
          >
            <BarChart3 className="w-4 h-4" />
            Analitika
          </button>
          <button
            type="button"
            className="btn btn-soft btn-secondary btn-sm rounded-full gap-1.5 px-4"
            onClick={handleExportCsv}
            disabled={visibleReports.length === 0}
          >
            <Download className="w-4 h-4" />
            Izvezi CSV ({visibleReports.length})
          </button>
          <button
            type="button"
            className="btn btn-soft btn-primary btn-sm rounded-full gap-2 px-4"
            onClick={() => void loadData()}
            disabled={loading}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Osvježi red
          </button>
        </div>
      </div>

      {/* Collapsible Bento Analytics Panel */}
      {showAnalytics && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 rounded-3xl bg-base-100 border border-base-300 p-5 shadow-xs space-y-4">
            <h2 className="font-extrabold text-base flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-primary" />
              Ključni pokazatelji
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-base-200/75 p-3.5">
                <span className="text-[11px] font-bold opacity-65 block">
                  Prosječno rješavanje
                </span>
                <span className="text-xl font-black text-primary mt-1 block">
                  {formatResolutionDurationBs(analytics.avgResolutionHours)}
                </span>
              </div>
              <div className="rounded-2xl bg-base-200/75 p-3.5">
                <span className="text-[11px] font-bold opacity-65 block">Potvrde građana</span>
                <span className="text-xl font-black text-accent mt-1 block">
                  {analytics.totalConfirmations}
                </span>
              </div>
            </div>
            {analytics.byMunicipality.length > 0 && (
              <div className="space-y-2">
                <span className="text-xs font-bold uppercase tracking-wide opacity-65 block">
                  Najaktivnije općine / gradovi
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {analytics.byMunicipality.map((m) => (
                    <span
                      key={m.name}
                      className="badge badge-soft badge-primary rounded-full font-semibold gap-1 py-2.5 px-3"
                    >
                      {m.name}
                      <strong className="ml-0.5">{m.count}</strong>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-8 rounded-3xl bg-base-100 border border-base-300 p-5 shadow-xs space-y-3">
            <h2 className="font-extrabold text-base">Prijave po kategorijama</h2>
            <div className="space-y-2.5">
              {analytics.byCategory.map((c) => (
                <div key={c.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold">{c.name}</span>
                    <span className="opacity-70">
                      {c.total} ukupno • {c.resolved} riješeno
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-base-200 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${c.pct}%`, backgroundColor: c.color }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 4-Column Bento KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-3xl bg-base-100 border border-base-300 p-5 shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide opacity-65">
              Čeka moderaciju
            </span>
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-2xl bg-warning/15 text-warning">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div className="text-3xl font-black text-warning tracking-tight">
            {stats.pendingModeration}
          </div>
        </div>

        <div className="rounded-3xl bg-base-100 border border-base-300 p-5 shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide opacity-65">
              Ukupno u bazi
            </span>
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-2xl bg-primary/12 text-primary">
              <Activity className="w-4 h-4" />
            </span>
          </div>
          <div className="text-3xl font-black text-primary tracking-tight">{stats.total}</div>
        </div>

        <div className="rounded-3xl bg-base-100 border border-base-300 p-5 shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide opacity-65">
              Kritične prijave
            </span>
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-2xl bg-error/15 text-error">
              <AlertTriangle className="w-4 h-4" />
            </span>
          </div>
          <div className="text-3xl font-black text-error tracking-tight">{stats.critical}</div>
        </div>

        <div className="rounded-3xl bg-base-100 border border-base-300 p-5 shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide opacity-65">
              Blokirani računi
            </span>
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-2xl bg-accent/15 text-accent">
              <Ban className="w-4 h-4" />
            </span>
          </div>
          <div className="text-3xl font-black tracking-tight">{bannedUsers.length}</div>
        </div>
      </div>

      {error && (
        <div role="alert" className="alert alert-error rounded-3xl">
          <span>{error}</span>
        </div>
      )}

      {/* Bento Tabs & Filters Toolbar */}
      <div className="rounded-3xl bg-base-100 border border-base-300 p-3.5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div role="tablist" className="tabs tabs-box bg-base-200/75 rounded-2xl p-1 w-fit">
          <button
            type="button"
            role="tab"
            className={`tab rounded-xl gap-2 ${activeTab === 'pending' ? 'tab-active font-bold' : ''}`}
            onClick={() => setActiveTab('pending')}
          >
            Na čekanju
            <span className="badge badge-warning badge-xs">{stats.pendingModeration}</span>
          </button>
          <button
            type="button"
            role="tab"
            className={`tab rounded-xl ${activeTab === 'all' ? 'tab-active font-bold' : ''}`}
            onClick={() => setActiveTab('all')}
          >
            Sve ({reports.length})
          </button>
          <button
            type="button"
            role="tab"
            className={`tab rounded-xl ${activeTab === 'rejected' ? 'tab-active font-bold' : ''}`}
            onClick={() => setActiveTab('rejected')}
          >
            Odbijene
          </button>
          <button
            type="button"
            role="tab"
            className={`tab rounded-xl gap-1.5 ${activeTab === 'banned' ? 'tab-active font-bold' : ''}`}
            onClick={() => setActiveTab('banned')}
          >
            <Ban className="w-3.5 h-3.5" />
            Blokirani ({bannedUsers.length})
          </button>
        </div>

        {activeTab !== 'banned' && (
          <div className="flex flex-wrap items-center gap-2">
            <label className="input input-bordered input-sm rounded-2xl flex items-center gap-2 w-full sm:w-64 bg-base-200/40">
              <Search className="w-4 h-4 opacity-60" />
              <input
                type="text"
                className="grow"
                placeholder="Pretraži prijave..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <select
              className="select select-bordered select-sm rounded-2xl bg-base-200/40"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as ReportCategoryId | 'all')}
              aria-label="Filter kategorije"
            >
              <option value="all">Sve kategorije</option>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              className="select select-bordered select-sm rounded-2xl bg-base-200/40"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value as ReportPriorityId | 'all')}
              aria-label="Filter prioriteta"
            >
              <option value="all">Svi prioriteti</option>
              {PRIORITIES.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            {municipalities.length > 0 && (
              <select
                className="select select-bordered select-sm rounded-2xl bg-base-200/40"
                value={municipalityFilter}
                onChange={(e) => setMunicipalityFilter(e.target.value)}
                aria-label="Filter općine"
              >
                <option value="all">Sve općine</option>
                {municipalities.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
      </div>

      {/* Banned Users Tab */}
      {activeTab === 'banned' ? (
        <div className="card rounded-3xl bg-base-100 border border-base-300 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="table table-zebra">
              <thead>
                <tr>
                  <th>ID računa</th>
                  <th>Razlog blokade</th>
                  <th>Datum</th>
                  <th className="text-right">Akcija</th>
                </tr>
              </thead>
              <tbody>
                {bannedUsers.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="text-center py-10 opacity-65">
                      Nema blokiranih računa.
                    </td>
                  </tr>
                ) : (
                  bannedUsers.map((b) => (
                    <tr key={b.user_id}>
                      <td className="font-mono text-xs">{b.user_id}</td>
                      <td className="text-sm">{b.reason || '—'}</td>
                      <td className="text-xs opacity-75">
                        {new Date(b.banned_at).toLocaleString('bs-BA')}
                      </td>
                      <td className="text-right">
                        <button
                          type="button"
                          className="btn btn-xs btn-soft btn-success rounded-full gap-1"
                          onClick={() => void handleUnban(b.user_id)}
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          Odblokiraj
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Moderation Table */
        <div className="card rounded-3xl bg-base-100 border border-base-300 shadow-xs overflow-hidden">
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
                    const authorBanned = Boolean(report.user_id && bannedIds.has(report.user_id));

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
                              <CategoryIcon categoryId={report.kategorija} size="md" />
                            )}
                            <div>
                              <div className="font-bold text-sm">{cat.name}</div>
                              <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                                {pr && (
                                  <span className={`badge badge-xs badge-soft ${pr.badgeClass}`}>
                                    {pr.label}
                                  </span>
                                )}
                                {(report.confirmations_count ?? 0) > 0 && (
                                  <span className="badge badge-xs badge-soft badge-primary gap-0.5 font-bold">
                                    <ThumbsUp className="w-2.5 h-2.5" />
                                    {report.confirmations_count}
                                  </span>
                                )}
                                {authorBanned && (
                                  <span className="badge badge-xs badge-soft badge-error">
                                    Blokiran autor
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="max-w-xs">
                          <p className="text-xs line-clamp-2">{report.opis}</p>
                          {report.adresa && (
                            <p className="text-[11px] text-primary font-medium flex items-center gap-1 mt-0.5 truncate">
                              <MapPin className="w-3 h-3 shrink-0" />
                              <span className="truncate">{report.adresa}</span>
                            </p>
                          )}
                          <p className="text-[11px] opacity-60 mt-0.5">
                            {report.nadlezna_institucija || cat.institution}
                          </p>
                        </td>
                        <td>
                          <span className={`badge badge-sm badge-soft ${st.badgeClass}`}>
                            {st.label}
                          </span>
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
                          <div className="flex justify-end gap-1.5">
                            {modKey !== 'approved' && (
                              <button
                                type="button"
                                className="btn btn-success btn-xs rounded-full"
                                title="Odobri"
                                onClick={() => void handleQuickModeration(report, 'approved')}
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {modKey !== 'rejected' && (
                              <button
                                type="button"
                                className="btn btn-error btn-xs btn-soft rounded-full"
                                title="Odbij"
                                onClick={() => void handleQuickModeration(report, 'rejected')}
                              >
                                <XCircle className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn btn-ghost btn-xs rounded-full gap-1"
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
      )}

      {/* Triage, Ban & Delete Modal */}
      {editing && (
        <dialog className="modal modal-open" open onCancel={() => setEditing(null)}>
          <div className="modal-box max-w-2xl bg-base-100 border border-base-300 rounded-3xl p-6">
            <div className="flex items-start gap-3">
              <CategoryIcon categoryId={editing.kategorija} size="md" />
              <div className="min-w-0">
                <h3 className="font-extrabold text-lg leading-tight">
                  Obrada prijave — {getCategoryMeta(editing.kategorija).name}
                </h3>
                <p className="text-xs opacity-75 mt-1 whitespace-pre-wrap leading-relaxed">
                  {editing.opis}
                </p>
              </div>
            </div>

            {editing.photos && editing.photos.length > 0 && (
              <div className="carousel carousel-center bg-base-200 rounded-2xl w-full space-x-3 p-3 mt-4">
                {editing.photos.map((p, idx) => (
                  <div key={p} className="carousel-item">
                    <img
                      src={getPhotoPublicUrl(p)}
                      alt={`Dokaz ${idx + 1}`}
                      className="rounded-2xl h-48 object-cover"
                    />
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleSaveTriage} className="space-y-4 mt-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <fieldset className="fieldset">
                  <legend className="fieldset-legend font-semibold">Status rješavanja</legend>
                  <select
                    className="select select-bordered rounded-2xl w-full bg-base-200/40"
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as ReportStatus)}
                  >
                    <option value="novo">Novo</option>
                    <option value="u_obradi">U obradi</option>
                    <option value="rijeseno">Riješeno</option>
                  </select>
                </fieldset>

                <fieldset className="fieldset">
                  <legend className="fieldset-legend font-semibold">Status moderacije</legend>
                  <select
                    className="select select-bordered rounded-2xl w-full bg-base-200/40"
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
                <legend className="fieldset-legend font-semibold">
                  Bilješka moderatora (audit log)
                </legend>
                <textarea
                  className="textarea textarea-bordered rounded-2xl w-full bg-base-200/40"
                  rows={2}
                  placeholder="Npr. Proslijeđeno Vatrogasnoj brigadi Sarajevo..."
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                />
              </fieldset>

              {editHistory.length > 0 && (
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide opacity-65 mb-2">
                    Dosadašnje izmjene
                  </p>
                  <div className="space-y-1.5 max-h-36 overflow-y-auto text-xs">
                    {editHistory.map((h) => (
                      <div
                        key={h.id}
                        className="bg-base-200/75 rounded-2xl px-3 py-2 flex justify-between gap-2"
                      >
                        <span>
                          <strong>
                            {formatStatusText(h.old_status)} → {formatStatusText(h.new_status)}
                          </strong>
                          {h.komentar ? ` — ${h.komentar}` : ''}
                        </span>
                        <span className="opacity-60 shrink-0">
                          {new Date(h.changed_at).toLocaleString('bs-BA')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Anti-Abuse Controls */}
              <div className="bg-error/5 border border-error/25 rounded-2xl p-4 space-y-3">
                <p className="text-xs font-bold text-error uppercase tracking-wide">
                  Sigurnosne akcije
                </p>

                {editing.user_id && !bannedIds.has(editing.user_id) && editing.user_id !== user.id && (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      className="input input-bordered input-xs rounded-full flex-1"
                      placeholder="Razlog blokiranja autora (npr. lažne prijave)"
                      value={banReason}
                      onChange={(e) => setBanReason(e.target.value)}
                    />
                    <button
                      type="button"
                      className="btn btn-error btn-soft btn-xs rounded-full gap-1"
                      onClick={() => void handleBanAuthor()}
                      disabled={banning}
                    >
                      <Ban className="w-3.5 h-3.5" />
                      {banning ? 'Blokiranje...' : 'Blokiraj autora'}
                    </button>
                  </div>
                )}

                {editing.user_id && bannedIds.has(editing.user_id) && (
                  <p className="text-xs text-error">
                    Autor ove prijave (<code>{editing.user_id.slice(0, 8)}…</code>) je već blokiran.
                  </p>
                )}

                {isAdmin && (
                  <div className="flex items-center justify-between pt-2 border-t border-error/15">
                    {!confirmDelete ? (
                      <button
                        type="button"
                        className="btn btn-error btn-xs rounded-full gap-1"
                        onClick={() => setConfirmDelete(true)}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Trajno obriši prijavu i slike
                      </button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-error">Potvrdi brisanje?</span>
                        <button
                          type="button"
                          className="btn btn-error btn-xs rounded-full"
                          onClick={() => void handleDeleteReport()}
                          disabled={saving}
                        >
                          Da, obriši trajno
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs rounded-full"
                          onClick={() => setConfirmDelete(false)}
                        >
                          Otkaži
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="modal-action">
                <button
                  type="button"
                  className="btn btn-ghost rounded-full"
                  onClick={() => setEditing(null)}
                >
                  Odustani
                </button>
                <button
                  type="submit"
                  className="btn btn-primary rounded-full px-6"
                  disabled={saving}
                >
                  {saving ? (
                    <span className="loading loading-spinner loading-sm" />
                  ) : (
                    'Sačuvaj izmjene'
                  )}
                </button>
              </div>
            </form>
          </div>
          <div className="modal-backdrop bg-black/50 backdrop-blur-xs" onClick={() => setEditing(null)} />
        </dialog>
      )}
    </div>
  );
}
