import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  RefreshCw,
  Search,
  PlusCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Activity,
  MapPin,
  ArrowUpRight,
  ThumbsUp,
} from 'lucide-react';
import {
  CATEGORIES,
  computeStats,
  extractMunicipalities,
  filterReports,
  getCategoryMeta,
  PRIORITIES,
  STATUS_LABELS,
  type Report,
  type ReportCategoryId,
  type ReportPriorityId,
  type ReportStatus,
  type StatusHistoryEntry,
} from '../lib/domain';
import {
  fetchPublicReports,
  fetchPublicStatusHistory,
  fetchUserConfirmedReportIds,
  REPORTS_UPDATED_EVENT,
  toggleReportConfirmation,
} from '../lib/reportsApi';
import { useAuth } from '../context/AuthContext';
import { getPhotoPublicUrl } from '../lib/supabase';
import { ReportMap } from '../components/ReportMap';
import ReportDetailModal from '../components/ReportDetailModal';
import CategoryIcon from '../components/CategoryIcon';

export default function MapPortalPage() {
  const { user, ensureAnonOrUser } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedReport, setSelectedReport] = useState<Report | null>(null);
  const [selectedHistory, setSelectedHistory] = useState<StatusHistoryEntry[]>([]);
  const [confirmedIds, setConfirmedIds] = useState<Set<string>>(new Set());
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ReportCategoryId | 'all'>('all');
  const [status, setStatus] = useState<ReportStatus | 'all'>('all');
  const [priority, setPriority] = useState<ReportPriorityId | 'all'>('all');
  const [municipality, setMunicipality] = useState<string>('all');

  const openReport = useCallback(
    (report: Report) => {
      setSelectedReport(report);
      setSelectedHistory([]);
      setSearchParams({ report: report.id }, { replace: true });
      void fetchPublicStatusHistory(report.id).then((hist) => setSelectedHistory(hist));
    },
    [setSearchParams]
  );

  const closeReport = useCallback(() => {
    setSelectedReport(null);
    setSelectedHistory([]);
    if (searchParams.has('report')) {
      const next = new URLSearchParams(searchParams);
      next.delete('report');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchPublicReports();
      setReports(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Greška pri učitavanju prijava.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const onUpdated = () => void load();
    window.addEventListener(REPORTS_UPDATED_EVENT, onUpdated);
    return () => window.removeEventListener(REPORTS_UPDATED_EVENT, onUpdated);
  }, [load]);

  // Auto-open shared `?report=<id>` deep-link once reports have loaded
  useEffect(() => {
    const sharedId = searchParams.get('report');
    if (!sharedId || reports.length === 0) return;
    if (selectedReport?.id === sharedId) return;
    const match = reports.find((r) => r.id === sharedId);
    if (match) {
      setSelectedReport(match);
      void fetchPublicStatusHistory(match.id).then((hist) => setSelectedHistory(hist));
    }
  }, [searchParams, reports, selectedReport?.id]);

  useEffect(() => {
    if (!user?.id) {
      setConfirmedIds(new Set());
      return;
    }
    void fetchUserConfirmedReportIds(user.id).then((ids) => setConfirmedIds(ids));
  }, [user?.id]);

  const handleToggleConfirm = useCallback(
    async (report: Report) => {
      if (confirmingId) return;
      setConfirmingId(report.id);
      setError(null);
      try {
        const activeUser = user ?? (await ensureAnonOrUser()).user;
        if (!activeUser) throw new Error('Nije moguće uspostaviti sesiju za potvrdu prijave.');
        const wasConfirmed = confirmedIds.has(report.id);
        const { confirmed, delta } = await toggleReportConfirmation(
          report.id,
          activeUser.id,
          wasConfirmed
        );
        setConfirmedIds((prev) => {
          const next = new Set(prev);
          if (confirmed) next.add(report.id);
          else next.delete(report.id);
          return next;
        });
        setReports((prev) =>
          prev.map((r) =>
            r.id === report.id
              ? { ...r, confirmations_count: Math.max(0, (r.confirmations_count ?? 0) + delta) }
              : r
          )
        );
        setSelectedReport((prev) =>
          prev && prev.id === report.id
            ? { ...prev, confirmations_count: Math.max(0, (prev.confirmations_count ?? 0) + delta) }
            : prev
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Potvrđivanje prijave nije uspjelo.');
      } finally {
        setConfirmingId(null);
      }
    },
    [confirmingId, confirmedIds, ensureAnonOrUser, user]
  );

  const stats = useMemo(() => computeStats(reports), [reports]);
  const municipalities = useMemo(() => extractMunicipalities(reports), [reports]);
  const filtered = useMemo(
    () => filterReports(reports, { query, category, status, priority, municipality }),
    [reports, query, category, status, priority, municipality]
  );

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-4 lg:px-6 py-6 space-y-6">
      {/* Bento Civic Soft Hero Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Teal Hero Bento Card */}
        <div className="lg:col-span-5 rounded-3xl bg-primary text-primary-content p-6 shadow-md flex flex-col justify-between gap-5 relative overflow-hidden">
          <div className="space-y-3">
            <span className="inline-flex items-center gap-2 text-xs font-bold px-3 py-1 rounded-full bg-primary-content/15 w-fit">
              <span className="w-2 h-2 rounded-full bg-accent animate-pulse" />
              Uživo • Bosna i Hercegovina
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
              Javna mapa prijava
            </h1>
            <p className="text-sm opacity-90 leading-relaxed">
              Pratite prijavljene komunalne probleme i prirodne nepogode u realnom vremenu i
              pomozite lokalnim službama da reaguju brže.
            </p>
          </div>

          <div className="space-y-4">
            <div className="bg-primary-content/12 rounded-2xl p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold">
                <span>Učinak zajednice (riješeno)</span>
                <span>{stats.resolvedPct}%</span>
              </div>
              <progress
                className="progress progress-accent w-full h-2 bg-primary-content/20"
                value={stats.resolvedPct}
                max={100}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                to="/prijavi"
                className="btn btn-sm rounded-full bg-base-100 text-base-content hover:bg-base-200 border-0 shadow-xs gap-1.5 px-4 font-bold"
              >
                <PlusCircle className="w-4 h-4 text-primary" />
                Nova prijava
              </Link>
              <button
                type="button"
                className="btn btn-sm rounded-full bg-primary-content/15 hover:bg-primary-content/25 text-primary-content border-0 gap-1.5 px-4"
                onClick={() => void load()}
                disabled={loading}
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                Osvježi
              </button>
            </div>
          </div>
        </div>

        {/* 2x2 Tactile Bento KPI Tiles */}
        <div className="lg:col-span-7 grid grid-cols-2 gap-4">
          <div className="rounded-3xl bg-base-100 border border-base-300 p-5 shadow-xs flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wide opacity-65">
                Ukupno prijava
              </span>
              <span className="inline-flex items-center justify-center w-10 h-10 rounded-2xl bg-primary/12 text-primary">
                <Activity className="w-5 h-5" />
              </span>
            </div>
            <div>
              <div className="text-3xl sm:text-4xl font-black text-primary tracking-tight">
                {stats.total}
              </div>
              <p className="text-xs opacity-65 mt-1">Odobrene javne prijave</p>
            </div>
          </div>

          <div className="rounded-3xl bg-base-100 border border-base-300 p-5 shadow-xs flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wide opacity-65">
                Nove / Aktivne
              </span>
              <span className="inline-flex items-center justify-center w-10 h-10 rounded-2xl bg-warning/15 text-warning">
                <AlertTriangle className="w-5 h-5" />
              </span>
            </div>
            <div>
              <div className="text-3xl sm:text-4xl font-black text-warning tracking-tight">
                {stats.active}
              </div>
              <p className="text-xs opacity-65 mt-1">{stats.critical} kritičnog prioriteta</p>
            </div>
          </div>

          <div className="rounded-3xl bg-base-100 border border-base-300 p-5 shadow-xs flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wide opacity-65">
                U obradi
              </span>
              <span className="inline-flex items-center justify-center w-10 h-10 rounded-2xl bg-info/15 text-info">
                <Clock className="w-5 h-5" />
              </span>
            </div>
            <div>
              <div className="text-3xl sm:text-4xl font-black text-info tracking-tight">
                {stats.inProgress}
              </div>
              <p className="text-xs opacity-65 mt-1">Preuzete od službi</p>
            </div>
          </div>

          <div className="rounded-3xl bg-base-100 border border-base-300 p-5 shadow-xs flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wide opacity-65">
                Riješeno
              </span>
              <span className="inline-flex items-center justify-center w-10 h-10 rounded-2xl bg-success/15 text-success">
                <CheckCircle2 className="w-5 h-5" />
              </span>
            </div>
            <div>
              <div className="text-3xl sm:text-4xl font-black text-success tracking-tight">
                {stats.resolved}
              </div>
              <p className="text-xs opacity-65 mt-1">{stats.resolvedPct}% ukupno riješeno</p>
            </div>
          </div>
        </div>
      </section>

      {error && (
        <div role="alert" className="alert alert-error rounded-3xl">
          <span>{error}</span>
        </div>
      )}

      {/* Bento Filter Bar */}
      <div className="rounded-3xl bg-base-100 border border-base-300 shadow-xs p-4 sm:p-5 space-y-3.5">
        <div
          className={`grid grid-cols-1 gap-3 ${
            municipalities.length > 0 ? 'md:grid-cols-5' : 'md:grid-cols-4'
          }`}
        >
          <label className="input input-bordered input-sm rounded-2xl flex items-center gap-2 md:col-span-2 w-full bg-base-200/40">
            <Search className="w-4 h-4 opacity-60" />
            <input
              type="text"
              className="grow"
              placeholder="Pretraži opis, ulicu, općinu ili instituciju..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>

          <select
            className="select select-bordered select-sm rounded-2xl w-full bg-base-200/40"
            value={status}
            onChange={(e) => setStatus(e.target.value as ReportStatus | 'all')}
            aria-label="Filter statusa"
          >
            <option value="all">Svi statusi</option>
            <option value="novo">Novo</option>
            <option value="u_obradi">U obradi</option>
            <option value="rijeseno">Riješeno</option>
          </select>

          <select
            className="select select-bordered select-sm rounded-2xl w-full bg-base-200/40"
            value={priority}
            onChange={(e) => setPriority(e.target.value as ReportPriorityId | 'all')}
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
              className="select select-bordered select-sm rounded-2xl w-full bg-base-200/40"
              value={municipality}
              onChange={(e) => setMunicipality(e.target.value)}
              aria-label="Filter općine"
            >
              <option value="all">Sve općine / gradovi</option>
              {municipalities.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={`btn btn-xs h-8 px-3 rounded-full ${
              category === 'all'
                ? 'btn-primary shadow-xs'
                : 'bg-base-200/60 hover:bg-base-200 border border-base-300 text-base-content'
            }`}
            onClick={() => setCategory('all')}
          >
            Sve kategorije ({reports.length})
          </button>
          {CATEGORIES.map((c) => {
            const active = category === c.id;
            return (
              <button
                key={c.id}
                type="button"
                className={`inline-flex items-center gap-1.5 h-8 pl-1.5 pr-3 rounded-full text-xs border transition cursor-pointer ${
                  active
                    ? 'bg-primary/15 border-primary text-base-content font-bold ring-1 ring-primary/30'
                    : 'bg-base-200/60 hover:bg-base-200 border-base-300 text-base-content/85 font-medium'
                }`}
                onClick={() => setCategory(c.id)}
              >
                <CategoryIcon categoryId={c.id} size="xs" />
                <span>{c.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Map */}
      <ReportMap reports={filtered} onSelectReport={openReport} />

      {/* Filtered Report Cards */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold flex items-center gap-2">
            Nedavne prijave
            <span className="badge badge-soft badge-primary font-bold">{filtered.length}</span>
          </h2>
        </div>

        {loading ? (
          <div className="flex justify-center py-12">
            <span className="loading loading-spinner loading-lg text-primary" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-3xl bg-base-100 border border-base-300 p-10 text-center space-y-2">
            <MapPin className="w-8 h-8 mx-auto opacity-35" />
            <p className="text-sm font-medium opacity-70">Nema prijava za odabrane filtere.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((report) => {
              const cat = getCategoryMeta(report.kategorija);
              const st = STATUS_LABELS[report.status];
              const pr = PRIORITIES.find((p) => p.id === report.prioritet);
              const thumb =
                report.photos && report.photos.length > 0
                  ? getPhotoPublicUrl(report.photos[0])
                  : null;

              return (
                <article
                  key={report.id}
                  onClick={() => openReport(report)}
                  className="card rounded-3xl bg-base-100 border border-base-300 shadow-xs hover:shadow-md hover:border-primary/50 hover:-translate-y-0.5 transition-all cursor-pointer overflow-hidden group"
                >
                  {thumb && (
                    <figure className="h-44 bg-base-200 overflow-hidden">
                      <img
                        src={thumb}
                        alt={cat.name}
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                        loading="lazy"
                      />
                    </figure>
                  )}
                  <div className="card-body p-5 gap-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CategoryIcon categoryId={report.kategorija} size="sm" />
                        <h3 className="font-bold text-base leading-tight truncate">{cat.name}</h3>
                      </div>
                      <span className={`badge badge-sm badge-soft shrink-0 ${st.badgeClass}`}>
                        {st.label}
                      </span>
                    </div>

                    <p className="text-sm opacity-80 line-clamp-2 leading-relaxed">{report.opis}</p>

                    {report.adresa && (
                      <p className="text-xs opacity-65 flex items-center gap-1 truncate">
                        <MapPin className="w-3.5 h-3.5 text-primary shrink-0" />
                        <span className="truncate">{report.adresa}</span>
                      </p>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-3 border-t border-base-200 text-xs">
                      <div className="flex items-center gap-1.5">
                        {pr && (
                          <span className={`badge badge-xs badge-soft ${pr.badgeClass}`}>
                            {pr.label}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleToggleConfirm(report);
                          }}
                          disabled={confirmingId === report.id}
                          className={`btn btn-xs rounded-full h-6 min-h-0 px-2 gap-1 ${
                            confirmedIds.has(report.id)
                              ? 'btn-primary'
                              : 'btn-ghost bg-base-200/80 hover:bg-primary/15'
                          }`}
                          title="Potvrdi ovaj problem"
                        >
                          <ThumbsUp className="w-3 h-3" />
                          <span>{report.confirmations_count ?? 0}</span>
                        </button>
                      </div>
                      <span className="inline-flex items-center gap-1 opacity-65 font-medium">
                        {new Date(report.created_at).toLocaleDateString('bs-BA')}
                        <ArrowUpRight className="w-3.5 h-3.5 opacity-60 group-hover:text-primary group-hover:opacity-100 transition" />
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <ReportDetailModal
        report={selectedReport}
        history={selectedHistory}
        confirmed={selectedReport ? confirmedIds.has(selectedReport.id) : false}
        confirming={Boolean(selectedReport && confirmingId === selectedReport.id)}
        onToggleConfirm={(r) => void handleToggleConfirm(r)}
        onClose={closeReport}
      />
    </div>
  );
}
