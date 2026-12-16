import { MapContainer, TileLayer, CircleMarker, Popup, useMapEvents } from 'react-leaflet';
import {
  BIH_CENTER,
  getCategoryMeta,
  STATUS_LABELS,
  type Report,
} from '../lib/domain';
import CategoryIcon from './CategoryIcon';

interface ReportMapProps {
  reports: Report[];
  onSelectReport: (report: Report) => void;
  heightClass?: string;
}

export function ReportMap({
  reports,
  onSelectReport,
  heightClass = 'h-[480px]',
}: ReportMapProps) {
  return (
    <div className={`w-full ${heightClass} rounded-3xl overflow-hidden border border-base-300 shadow-sm bg-base-100`}>
      <MapContainer center={BIH_CENTER} zoom={8} className="w-full h-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />
        {reports.map((report) => {
          const cat = getCategoryMeta(report.kategorija);
          const st = STATUS_LABELS[report.status];
          return (
            <CircleMarker
              key={report.id}
              center={[report.latitude, report.longitude]}
              radius={9}
              pathOptions={{
                color: '#ffffff',
                weight: 2.5,
                fillColor: cat.color,
                fillOpacity: 0.92,
              }}
            >
              <Popup>
                <div className="min-w-56 space-y-2.5 text-slate-900">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <CategoryIcon categoryId={report.kategorija} size="xs" />
                      <span className="font-bold text-sm truncate">{cat.name}</span>
                    </div>
                    <span className={`badge badge-xs shrink-0 ${st.badgeClass}`}>{st.label}</span>
                  </div>
                  <p className="text-xs text-slate-600 line-clamp-3 m-0 leading-relaxed">
                    {report.opis}
                  </p>
                  <button
                    type="button"
                    className="btn btn-primary btn-xs rounded-full w-full"
                    onClick={() => onSelectReport(report)}
                  >
                    Otvori detalje
                  </button>
                </div>
              </Popup>
            </CircleMarker>
          );
        })}
      </MapContainer>
    </div>
  );
}

interface LocationPickerMapProps {
  value: { latitude: number; longitude: number } | null;
  onChange: (loc: { latitude: number; longitude: number }) => void;
}

function ClickHandler({
  onPick,
}: {
  onPick: (loc: { latitude: number; longitude: number }) => void;
}) {
  useMapEvents({
    click(e) {
      onPick({ latitude: e.latlng.lat, longitude: e.latlng.lng });
    },
  });
  return null;
}

export function LocationPickerMap({ value, onChange }: LocationPickerMapProps) {
  const center: [number, number] = value ? [value.latitude, value.longitude] : BIH_CENTER;

  return (
    <div className="w-full h-72 rounded-3xl overflow-hidden border border-base-300 shadow-xs bg-base-100">
      <MapContainer center={center} zoom={value ? 13 : 7} className="w-full h-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />
        <ClickHandler onPick={onChange} />
        {value && (
          <CircleMarker
            center={[value.latitude, value.longitude]}
            radius={11}
            pathOptions={{
              color: '#ffffff',
              weight: 3,
              fillColor: '#0D9488',
              fillOpacity: 1,
            }}
          />
        )}
      </MapContainer>
    </div>
  );
}
