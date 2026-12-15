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
} from 'lucide-react';
import {
  CATEGORIES,
  computeStats,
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
import { fetchPublicReports, fetchPublicStatusHistory } from '../lib/reportsApi';
import { getPhotoPublicUrl } from '../lib/supabase';
import { ReportMap } from '../components/ReportMap';
import ReportDetailModal from '../components/ReportDetailModal';

export default function MapPortalPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedReport, setSelectedReport] = useState<Report | null>(null);
  const [selectedHistory, setSelectedHistory] = useState<StatusHistoryEntry[]>([]);

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<ReportCategoryId | 'all'>('all');
  const [status, setStatus] = useState<ReportStatus | 'all'>('all');
  const [priority, setPriority] = useState<ReportPriorityId | 'all'>('all');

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

  const stats = useMemo(() => computeStats(reports), [reports]);
  const filtered = useMemo(
    () => filterReports(reports, { query, category, status, priority }),
    [reports, query, category, status, priority]
  );

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      {/* Hero / Quick Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
            Javna mapa prijava — Bosna i Hercegovina
          </h1>
          <p className="text-sm opacity-75 mt-1">
            Pratite prijavljene komunalne probleme i prirodne nepogode u realnom vremenu.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="btn btn-outline btn-sm gap-2"
            onClick={() => void load()}
            disabled={loading}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Osvježi
          </button>
          <Link to="/prijavi" className="btn btn-primary btn-sm gap-2">
            <PlusCircle className="w-4 h-4" />
            Nova prijava
          </Link>
        </div>
      </div>

      {/* DaisyUI Stats Strip */}
      <div className="stats stats-vertical sm:stats-horizontal shadow-sm bg-base-100 border border-base-300 w-full">
        <div className="stat">
          <div className="stat-figure text-primary">
            <Activity className="w-7 h-7" />
          </div>
          <div className="stat-title">Ukupno prijava</div>
          <div className="stat-value text-primary">{stats.total}</div>
          <div className="stat-desc">Odobrene javne prijave</div>
        </div>

        <div className="stat">
          <div className="stat-figure text-warning">
            <AlertTriangle className="w-7 h-7" />
          </div>
          <div className="stat-title">Nove / Aktivne</div>
          <div className="stat-value text-warning">{stats.active}</div>
          <div className="stat-desc">{stats.critical} kritičnog prioriteta</div>
        </div>

        <div className="stat">
          <div className="stat-figure text-info">
            <Clock className="w-7 h-7" />
          </div>
          <div className="stat-title">U obradi</div>
          <div className="stat-value text-info">{stats.inProgress}</div>
          <div className="stat-desc">Preuzete od službi</div>
        </div>

        <div className="stat">
          <div className="stat-figure text-success">
            <CheckCircle2 className="w-7 h-7" />
          </div>
          <div className="stat-title">Riješeno</div>
          <div className="stat-value text-success">{stats.resolved}</div>
          <div className="stat-desc">{stats.resolvedPct}% ukupno riješeno</div>
        </div>
      </div>

      {error && (
        <div role="alert" className="alert alert-error">
          <span>{error}</span>
        </div>
      )}

      {/* Filter Bar */}
      <div className="card bg-base-100 border border-base-300 shadow-xs">
        <div className="card-body p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <label className="input input-bordered input-sm flex items-center gap-2 md:col-span-2 w-full">
              <Search className="w-4 h-4 opacity-60" />
              <input
                type="text"
                className="grow"
                placeholder="Pretraži opis, kategoriju ili instituciju..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>

            <select
              className="select select-bordered select-sm w-full"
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
              className="select select-bordered select-sm w-full"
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
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={`btn btn-xs rounded-full ${category === 'all' ? 'btn-primary' : 'btn-ghost border border-base-300'}`}
              onClick={() => setCategory('all')}
            >
              Sve kategorije ({reports.length})
            </button>
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`btn btn-xs rounded-full ${category === c.id ? 'btn-primary' : 'btn-ghost border border-base-300'}`}
                onClick={() => setCategory(c.id)}
              >
                {c.icon} {c.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Live Map */}
      <ReportMap reports={filtered} onSelectReport={openReport} />

      {/* Filtered Report Cards */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">
            Nedavne prijave <span className="badge badge-neutral ml-1">{filtered.length}</span>
          </h2>
        </div>

        {loading ? (
          <div className="flex justify-center py-12">
            <span className="loading loading-spinner loading-lg text-primary" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="card bg-base-100 border border-base-300">
            <div className="card-body items-center text-center py-10">
              <p className="opacity-70">Nema prijava za odabrane filtere.</p>
            </div>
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
                  className="card bg-base-100 border border-base-300 shadow-xs hover:shadow-md hover:border-primary/50 transition cursor-pointer overflow-hidden"
                >
                  {thumb && (
                    <figure className="h-44 bg-base-200 overflow-hidden">
                      <img
                        src={thumb}
                        alt={cat.name}
                        className="w-full h-full object-cover"
                        loading="lazy"
                      />
                    </figure>
                  )}
                  <div className="card-body p-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="card-title text-base">
                        <span>{cat.icon}</span>
                        <span>{cat.name}</span>
                      </h3>
                      <span className={`badge badge-sm ${st.badgeClass}`}>{st.label}</span>
                    </div>
                    <p className="text-sm opacity-80 line-clamp-2">{report.opis}</p>
                    <div className="card-actions justify-between items-center mt-2 pt-2 border-t border-base-200 text-xs">
                      {pr && <span className={`badge badge-xs ${pr.badgeClass}`}>{pr.label}</span>}
                      <span className="opacity-60">
                        {new Date(report.created_at).toLocaleDateString('bs-BA')}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <ReportDetailModal
        report={selectedReport}
        history={selectedHistory}
        onClose={closeReport}
      />
    </div>
  );
}
