import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  MapContainer,
  TileLayer,
  CircleMarker,
  Marker,
  Popup,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import {
  BIH_CENTER,
  getCategoryMeta,
  STATUS_LABELS,
  type Report,
} from '../lib/domain';
import { clusterMapReports } from '../lib/geo';
import CategoryIcon from './CategoryIcon';

interface ReportMapProps {
  reports: Report[];
  onSelectReport: (report: Report) => void;
  heightClass?: string;
}

function makeClusterIcon(count: number): L.DivIcon {
  const label = count > 99 ? '99+' : String(count);
  return L.divIcon({
    html: `<div class="BihClusterBubble">${label}</div>`,
    className: 'BihClusterIcon',
    iconSize: [40, 40],
    iconAnchor: [20, 20],
  });
}

function ClusteredMarkers({
  reports,
  onSelectReport,
}: {
  reports: Report[];
  onSelectReport: (report: Report) => void;
}) {
  const map = useMap();
  const [zoom, setZoom] = useState<number>(() => map.getZoom());

  useMapEvents({
    zoomend() {
      setZoom(map.getZoom());
    },
  });

  const clustered = useMemo(() => clusterMapReports(reports, zoom), [reports, zoom]);

  return (
    <>
      {clustered.map((item) => {
        if (item.kind === 'cluster') {
          return (
            <Marker
              key={item.id}
              position={[item.latitude, item.longitude]}
              icon={makeClusterIcon(item.count)}
              eventHandlers={{
                click: () => {
                  map.flyTo([item.latitude, item.longitude], Math.min(16, zoom + 2), {
                    duration: 0.45,
                  });
                },
              }}
            />
          );
        }

        const report = item.report;
        const cat = getCategoryMeta(report.kategorija);
        const st = STATUS_LABELS[report.status];
        const confirmations = report.confirmations_count ?? 0;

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
                {report.adresa && (
                  <p className="text-[11px] font-semibold text-teal-700 m-0 truncate">
                    {report.adresa}
                  </p>
                )}
                <p className="text-xs text-slate-600 line-clamp-3 m-0 leading-relaxed">
                  {report.opis}
                </p>
                {confirmations > 0 && (
                  <p className="text-[11px] font-bold text-slate-700 m-0">
                    Potvrđeno od građana: {confirmations}
                  </p>
                )}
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
    </>
  );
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
        <ClusteredMarkers reports={reports} onSelectReport={onSelectReport} />
      </MapContainer>
    </div>
  );
}

interface LocationPickerMapProps {
  value: { latitude: number; longitude: number } | null;
  onChange: (loc: { latitude: number; longitude: number }) => void;
  recenterSignal?: number;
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

function RecenterOnSignal({
  value,
  signal,
}: {
  value: { latitude: number; longitude: number } | null;
  signal?: number;
}) {
  const map = useMap();
  const prevSignal = useRef(signal ?? 0);

  useEffect(() => {
    if (!signal || signal === prevSignal.current || !value) return;
    prevSignal.current = signal;
    map.flyTo([value.latitude, value.longitude], Math.max(map.getZoom(), 15), { duration: 0.5 });
  }, [map, signal, value]);

  return null;
}

export function LocationPickerMap({ value, onChange, recenterSignal }: LocationPickerMapProps) {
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
        <RecenterOnSignal value={value} signal={recenterSignal} />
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
