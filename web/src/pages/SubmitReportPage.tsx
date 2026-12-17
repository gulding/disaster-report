import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  LocateFixed,
  Shield,
  Upload,
  CheckCircle2,
  MapPin,
  Send,
  AlertTriangle,
  ThumbsUp,
} from 'lucide-react';
import {
  CATEGORIES,
  MAX_PHOTOS,
  PRIORITIES,
  validateWebReportForm,
  type Report,
  type ReportCategoryId,
  type ReportPriorityId,
} from '../lib/domain';
import {
  fetchPublicReports,
  submitWebReport,
  toggleReportConfirmation,
} from '../lib/reportsApi';
import { findNearbyDuplicates, reverseGeocodeBiH } from '../lib/geo';
import { API_GATEWAY_URL } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { LocationPickerMap } from '../components/ReportMap';
import TurnstileWidget, { TURNSTILE_SITE_KEY } from '../components/TurnstileWidget';
import CategoryIcon from '../components/CategoryIcon';

export default function SubmitReportPage() {
  const navigate = useNavigate();
  const { user, ensureAnonOrUser } = useAuth();

  const [category, setCategory] = useState<ReportCategoryId>('rupa');
  const [priority, setPriority] = useState<ReportPriorityId>('srednji');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState<{ latitude: number; longitude: number } | null>({
    latitude: 43.8563,
    longitude: 18.4131,
  });
  const [recenterSignal, setRecenterSignal] = useState(0);
  const [adresa, setAdresa] = useState<string>('');
  const [opcina, setOpcina] = useState<string | null>(null);
  const [geocoding, setGeocoding] = useState(false);
  const [existingReports, setExistingReports] = useState<Report[]>([]);
  const [confirmedDupId, setConfirmedDupId] = useState<string | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const needsCaptcha = Boolean(TURNSTILE_SITE_KEY && !user);

  useEffect(() => {
    void fetchPublicReports()
      .then((list) => setExistingReports(list))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!location) return;
    let active = true;
    const timer = window.setTimeout(() => {
      setGeocoding(true);
      void reverseGeocodeBiH(location.latitude, location.longitude).then((geo) => {
        if (!active) return;
        setAdresa(geo?.adresa ?? '');
        setOpcina(geo?.opcina ?? null);
        setGeocoding(false);
      });
    }, 350);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [location]);

  const nearbyDuplicates = useMemo(() => {
    if (!location) return [];
    return findNearbyDuplicates(existingReports, category, location, 150);
  }, [existingReports, category, location]);

  const handleConfirmDuplicate = async (report: Report) => {
    setError(null);
    try {
      const activeUser = user ?? (await ensureAnonOrUser(captchaToken ?? undefined)).user;
      if (!activeUser) throw new Error('Nije moguće uspostaviti sesiju.');
      await toggleReportConfirmation(report.id, activeUser.id, false);
      setConfirmedDupId(report.id);
      setSuccessMsg(
        'Hvala! Vaša potvrda je dodana postojećoj prijavi umjesto kreiranja duplikata.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Potvrđivanje prijave nije uspjelo.');
    }
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setError('Vaš preglednik ne podržava geolokaciju. Kliknite direktno na mapu.');
      return;
    }
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocation({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
        setRecenterSignal((s) => s + 1);
        setLocating(false);
      },
      () => {
        setError('Nije moguće dohvatiti GPS lokaciju. Kliknite na mapu da postavite tačku.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleFilesChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []).slice(0, MAX_PHOTOS);
    setFiles(picked);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const validationError = validateWebReportForm({
      category,
      description,
      priority,
      location,
      files: files.map((f) => ({ size: f.size, type: f.type })),
    });
    if (validationError) {
      setError(validationError);
      return;
    }

    if (needsCaptcha && !captchaToken) {
      setError('Molimo potvrdite sigurnosnu provjeru (Turnstile) prije slanja.');
      return;
    }

    setSubmitting(true);
    try {
      const { user: activeUser, session } = await ensureAnonOrUser(captchaToken ?? undefined);
      if (!activeUser) {
        throw new Error('Nije moguće uspostaviti sesiju.');
      }

      const result = await submitWebReport({
        user: activeUser,
        session,
        category,
        description,
        priority,
        location: location!,
        adresa: adresa.trim() || null,
        opcina,
        files,
      });

      setSuccessMsg(
        result.moderationStatus === 'pending'
          ? 'Prijava je zaprimljena i čeka kratku provjeru moderatora prije prikaza na javnoj mapi.'
          : 'Prijava je uspješno poslana i objavljena na mapi!'
      );
      setDescription('');
      setFiles([]);
      setCaptchaToken(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Greška pri slanju prijave.');
    } finally {
      setSubmitting(false);
    }
  };

  const currentStep = !category ? 1 : !location ? 2 : description.trim().length < 5 ? 3 : 4;

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-4 py-6 space-y-5">
      {/* Bento Header Banner */}
      <div className="rounded-3xl bg-base-100 border border-base-300 shadow-xs p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-extrabold tracking-tight">Nova građanska prijava</h1>
          <p className="text-sm opacity-75">
            Prijavite problem anonimno ili putem svog računa. Sistem automatski štiti od spama i
            curenja ličnih podataka.
          </p>
        </div>
        <div className="badge badge-soft badge-primary gap-1.5 py-3.5 px-3 rounded-full shrink-0 font-semibold">
          <Shield className="w-3.5 h-3.5" />
          {API_GATEWAY_URL ? 'Rust Security Gateway aktivan' : 'Supabase RLS zaštita aktivna'}
        </div>
      </div>

      {/* DaisyUI Progress Steps */}
      <div className="rounded-3xl bg-base-100 border border-base-300 shadow-xs px-4 py-4">
        <ul className="steps steps-horizontal w-full text-xs">
          <li className={`step ${currentStep >= 1 ? 'step-primary font-semibold' : ''}`}>
            Kategorija
          </li>
          <li className={`step ${currentStep >= 2 ? 'step-primary font-semibold' : ''}`}>
            Lokacija u BiH
          </li>
          <li className={`step ${currentStep >= 3 ? 'step-primary font-semibold' : ''}`}>
            Opis &amp; Prioritet
          </li>
          <li className={`step ${currentStep >= 4 ? 'step-primary font-semibold' : ''}`}>
            Slanje
          </li>
        </ul>
      </div>

      {error && (
        <div role="alert" className="alert alert-error rounded-3xl">
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div role="alert" className="alert alert-success rounded-3xl">
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          <span>{successMsg}</span>
          <button
            type="button"
            className="btn btn-sm rounded-full"
            onClick={() => navigate('/')}
          >
            Pogledaj mapu
          </button>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="card rounded-3xl bg-base-100 border border-base-300 shadow-sm"
      >
        <div className="card-body p-5 sm:p-7 space-y-6">
          {/* Category Picker */}
          <fieldset className="fieldset">
            <legend className="fieldset-legend text-base font-extrabold">
              1. Kategorija problema
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-1">
              {CATEGORIES.map((c) => {
                const active = category === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCategory(c.id)}
                    className={`flex items-center gap-3 p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                      active
                        ? 'border-primary bg-primary/10 ring-2 ring-primary/25 shadow-xs'
                        : 'border-base-300 bg-base-200/40 hover:bg-base-200/80'
                    }`}
                  >
                    <CategoryIcon categoryId={c.id} size="md" />
                    <div className="min-w-0">
                      <span className="block text-sm font-bold leading-tight">{c.name}</span>
                      <span className="block text-[11px] opacity-65 truncate mt-0.5">
                        {c.institution}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Location Picker */}
          <fieldset className="fieldset space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <legend className="fieldset-legend text-base font-extrabold">
                2. Lokacija (kliknite na mapu)
              </legend>
              <button
                type="button"
                className="btn btn-xs btn-soft btn-primary rounded-full gap-1.5 px-3"
                onClick={handleUseGps}
                disabled={locating}
              >
                <LocateFixed className="w-3.5 h-3.5" />
                {locating ? 'Lociranje...' : 'Moja GPS lokacija'}
              </button>
            </div>
            <LocationPickerMap
              value={location}
              onChange={setLocation}
              recenterSignal={recenterSignal}
            />
            {location && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="badge badge-soft badge-primary rounded-full gap-1 font-medium py-3 px-3 max-w-full">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {geocoding
                      ? 'Prepoznajem ulicu...'
                      : adresa || `${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)}`}
                  </span>
                </span>
                {opcina && !geocoding && (
                  <span className="badge badge-soft badge-neutral rounded-full py-3 px-3">
                    Općina / Grad: {opcina}
                  </span>
                )}
                <span className="opacity-55 font-mono text-[11px]">
                  {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}
                </span>
              </div>
            )}

            {/* Nearby Open Duplicate Warning */}
            {nearbyDuplicates.length > 0 && (
              <div className="rounded-2xl bg-warning/10 border border-warning/35 p-4 space-y-2.5 mt-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-warning">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    Sličan problem već je prijavljen u blizini ({nearbyDuplicates[0].distanceMeters}{' '}
                    m)
                  </span>
                </div>
                <p className="text-xs opacity-85 line-clamp-2">
                  {nearbyDuplicates[0].report.opis}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={confirmedDupId === nearbyDuplicates[0].report.id}
                    onClick={() => void handleConfirmDuplicate(nearbyDuplicates[0].report)}
                    className="btn btn-xs btn-warning rounded-full gap-1"
                  >
                    <ThumbsUp className="w-3 h-3" />
                    {confirmedDupId === nearbyDuplicates[0].report.id
                      ? 'Potvrđeno (+1)'
                      : 'Potvrdi postojeću (+1)'}
                  </button>
                  <Link
                    to={`/?report=${encodeURIComponent(nearbyDuplicates[0].report.id)}`}
                    className="btn btn-xs btn-ghost rounded-full"
                  >
                    Pogledaj prijavu
                  </Link>
                </div>
              </div>
            )}
          </fieldset>

          {/* Description & Priority */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <fieldset className="fieldset md:col-span-2">
              <legend className="fieldset-legend text-base font-extrabold">3. Opis problema</legend>
              <textarea
                className="textarea textarea-bordered rounded-2xl w-full h-36 bg-base-200/35 leading-relaxed"
                placeholder="Ukratko opišite problem i tačnu ulicu/orijentir. Nemojte unositi lične podatke (JMBG, broj telefona)..."
                maxLength={2000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
              />
              <p className="label text-xs opacity-60">{description.trim().length} / 2000 znakova</p>
            </fieldset>

            <fieldset className="fieldset">
              <legend className="fieldset-legend text-base font-extrabold">Prioritet</legend>
              <div className="flex flex-col gap-2">
                {PRIORITIES.map((p) => (
                  <label
                    key={p.id}
                    className={`flex items-center gap-3 p-3 rounded-2xl border cursor-pointer transition ${
                      priority === p.id
                        ? 'border-primary bg-primary/10 ring-1 ring-primary/25'
                        : 'border-base-300 bg-base-200/40 hover:bg-base-200/75'
                    }`}
                  >
                    <input
                      type="radio"
                      name="priority"
                      className="radio radio-primary radio-sm"
                      checked={priority === p.id}
                      onChange={() => setPriority(p.id)}
                    />
                    <span className="text-sm font-semibold">{p.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </div>

          {/* Photo Evidence */}
          <fieldset className="fieldset">
            <legend className="fieldset-legend text-base font-extrabold flex items-center gap-2">
              <Upload className="w-4 h-4 text-primary" />
              4. Fotografije (opcionalno, max {MAX_PHOTOS}, JPG/PNG/WebP do 5 MB)
            </legend>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={handleFilesChange}
              className="file-input file-input-bordered file-input-primary rounded-2xl w-full bg-base-200/35"
            />
            {files.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-2">
                {files.map((f, i) => (
                  <span
                    key={`${f.name}-${i}`}
                    className="badge badge-soft badge-primary rounded-full gap-2 py-3 px-3"
                  >
                    {f.name} ({(f.size / (1024 * 1024)).toFixed(2)} MB)
                  </span>
                ))}
              </div>
            )}
          </fieldset>

          {needsCaptcha && <TurnstileWidget onToken={setCaptchaToken} />}

          <div className="card-actions justify-end pt-2">
            <button
              type="submit"
              className="btn btn-primary btn-wide rounded-full shadow-sm gap-2"
              disabled={submitting}
            >
              {submitting ? (
                <>
                  <span className="loading loading-spinner loading-sm" />
                  Slanje...
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  Pošalji prijavu
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
