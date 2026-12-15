import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LocateFixed, Shield, Upload, CheckCircle2 } from 'lucide-react';
import {
  CATEGORIES,
  MAX_PHOTOS,
  PRIORITIES,
  validateWebReportForm,
  type ReportCategoryId,
  type ReportPriorityId,
} from '../lib/domain';
import { submitWebReport } from '../lib/reportsApi';
import { API_GATEWAY_URL } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { LocationPickerMap } from '../components/ReportMap';
import TurnstileWidget, { TURNSTILE_SITE_KEY } from '../components/TurnstileWidget';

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
  const [files, setFiles] = useState<File[]>([]);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const needsCaptcha = Boolean(TURNSTILE_SITE_KEY && !user);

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
    <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold">Nova građanska prijava</h1>
          <p className="text-sm opacity-75">
            Prijavite problem anonimno ili putem svog računa. Sistem automatski štiti od spama i
            curenja ličnih podataka.
          </p>
        </div>
        <div className="badge badge-outline badge-primary gap-1.5 py-3">
          <Shield className="w-3.5 h-3.5" />
          {API_GATEWAY_URL ? 'Rust Security Gateway aktivan' : 'Supabase RLS zaštita aktivna'}
        </div>
      </div>

      {/* DaisyUI Progress Steps */}
      <ul className="steps steps-horizontal w-full text-xs">
        <li className={`step ${currentStep >= 1 ? 'step-primary' : ''}`}>Kategorija</li>
        <li className={`step ${currentStep >= 2 ? 'step-primary' : ''}`}>Lokacija u BiH</li>
        <li className={`step ${currentStep >= 3 ? 'step-primary' : ''}`}>Opis &amp; Prioritet</li>
        <li className={`step ${currentStep >= 4 ? 'step-primary' : ''}`}>Slanje</li>
      </ul>

      {error && (
        <div role="alert" className="alert alert-error">
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div role="alert" className="alert alert-success">
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          <span>{successMsg}</span>
          <button type="button" className="btn btn-sm" onClick={() => navigate('/')}>
            Pogledaj mapu
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="card bg-base-100 border border-base-300 shadow-sm">
        <div className="card-body space-y-6">
          {/* Category Picker */}
          <fieldset className="fieldset">
            <legend className="fieldset-legend text-base font-bold">1. Kategorija problema</legend>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-1">
              {CATEGORIES.map((c) => {
                const active = category === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCategory(c.id)}
                    className={`btn h-auto py-3 justify-start gap-2.5 text-left ${
                      active ? 'btn-primary' : 'btn-outline border-base-300'
                    }`}
                  >
                    <span className="text-xl">{c.icon}</span>
                    <span className="text-sm leading-tight">{c.name}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Location Picker */}
          <fieldset className="fieldset space-y-2">
            <div className="flex items-center justify-between">
              <legend className="fieldset-legend text-base font-bold">
                2. Lokacija (kliknite na mapu)
              </legend>
              <button
                type="button"
                className="btn btn-xs btn-outline btn-primary gap-1"
                onClick={handleUseGps}
                disabled={locating}
              >
                <LocateFixed className="w-3.5 h-3.5" />
                {locating ? 'Lociranje...' : 'Moja GPS lokacija'}
              </button>
            </div>
            <LocationPickerMap value={location} onChange={setLocation} />
            {location && (
              <p className="text-xs opacity-70">
                Odabrano: {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}
              </p>
            )}
          </fieldset>

          {/* Description & Priority */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <fieldset className="fieldset md:col-span-2">
              <legend className="fieldset-legend text-base font-bold">3. Opis problema</legend>
              <textarea
                className="textarea textarea-bordered w-full h-32"
                placeholder="Ukratko opišite problem i tačnu ulicu/orijentir. Nemojte unositi lične podatke (JMBG, broj telefona)..."
                maxLength={2000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
              />
              <p className="label text-xs opacity-60">{description.trim().length} / 2000 znakova</p>
            </fieldset>

            <fieldset className="fieldset">
              <legend className="fieldset-legend text-base font-bold">Prioritet</legend>
              <div className="flex flex-col gap-2">
                {PRIORITIES.map((p) => (
                  <label
                    key={p.id}
                    className={`flex items-center gap-3 p-2.5 rounded-box border cursor-pointer ${
                      priority === p.id
                        ? 'border-primary bg-primary/10'
                        : 'border-base-300 bg-base-200/40'
                    }`}
                  >
                    <input
                      type="radio"
                      name="priority"
                      className="radio radio-primary radio-sm"
                      checked={priority === p.id}
                      onChange={() => setPriority(p.id)}
                    />
                    <span className="text-sm font-medium">{p.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </div>

          {/* Photo Evidence */}
          <fieldset className="fieldset">
            <legend className="fieldset-legend text-base font-bold flex items-center gap-2">
              <Upload className="w-4 h-4" />
              4. Fotografije (opcionalno, max {MAX_PHOTOS}, JPG/PNG/WebP do 5 MB)
            </legend>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={handleFilesChange}
              className="file-input file-input-bordered file-input-primary w-full"
            />
            {files.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-2">
                {files.map((f, i) => (
                  <span key={`${f.name}-${i}`} className="badge badge-neutral gap-2 py-3">
                    {f.name} ({(f.size / (1024 * 1024)).toFixed(2)} MB)
                  </span>
                ))}
              </div>
            )}
          </fieldset>

          {needsCaptcha && <TurnstileWidget onToken={setCaptchaToken} />}

          <div className="card-actions justify-end pt-2">
            <button type="submit" className="btn btn-primary btn-wide" disabled={submitting}>
              {submitting ? (
                <>
                  <span className="loading loading-spinner loading-sm" />
                  Slanje...
                </>
              ) : (
                'Pošalji prijavu'
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
