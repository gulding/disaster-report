import { MapContainer, TileLayer, CircleMarker, Popup, useMapEvents } from 'react-leaflet';
import {
  BIH_CENTER,
  getCategoryMeta,
  STATUS_LABELS,
  type Report,
} from '../lib/domain';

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
    <div className={`w-full ${heightClass} rounded-box overflow-hidden border border-base-300 shadow-sm`}>
      <MapContainer center={BIH_CENTER} zoom={8} className="w-full h-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; CARTO'
          url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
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
                weight: 2,
                fillColor: cat.color,
                fillOpacity: 0.9,
              }}
            >
              <Popup>
                <div className="min-w-52 space-y-2 text-slate-900">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm">
                      {cat.icon} {cat.name}
                    </span>
                    <span className={`badge badge-xs ${st.badgeClass}`}>{st.label}</span>
                  </div>
                  <p className="text-xs text-slate-600 line-clamp-3 m-0">{report.opis}</p>
                  <button
                    type="button"
                    className="btn btn-primary btn-xs w-full"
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
    <div className="w-full h-72 rounded-box overflow-hidden border border-base-300">
      <MapContainer center={center} zoom={value ? 13 : 7} className="w-full h-full">
        <TileLayer
          attribution='&copy; OSM &copy; CARTO'
          url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
          maxZoom={19}
        />
        <ClickHandler onPick={onChange} />
        {value && (
          <CircleMarker
            center={[value.latitude, value.longitude]}
            radius={10}
            pathOptions={{
              color: '#ffffff',
              weight: 3,
              fillColor: '#047857',
              fillOpacity: 1,
            }}
          />
        )}
      </MapContainer>
    </div>
  );
}
