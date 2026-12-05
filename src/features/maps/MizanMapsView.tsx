import React, { useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { Compass, ExternalLink, Loader2, MapPin, Navigation } from 'lucide-react';
import { hapticsService } from '../../services/hapticsService';
import type { PrayerLocation } from '../../types/mizan';

interface MizanMapsViewProps {
  location: PrayerLocation;
  onSelectLocation: (loc: PrayerLocation) => void;
}

type PlaceCategoryKey = 'mosque' | 'gym' | 'park' | 'cafe';

interface DiscoveredPlaceItem {
  id: string;
  displayName: string;
  formattedAddress: string;
  location: { lat: number; lng: number };
  rating?: number | null;
  googleMapsURI?: string | null;
}

const PLACE_CATEGORIES: Array<{
  id: PlaceCategoryKey;
  label: string;
  pinColor: string;
  glyph: string;
}> = [
  { id: 'mosque', label: 'المساجد', pinColor: '#2DD4BF', glyph: '🕌' },
  { id: 'gym', label: 'الأندية', pinColor: '#E5B869', glyph: '🏋️' },
  { id: 'park', label: 'الحدائق', pinColor: '#34D399', glyph: '🌿' },
  { id: 'cafe', label: 'أماكن تركيز', pinColor: '#38BDF8', glyph: '☕' },
];

const PlaceMarkerWithInfo: React.FC<{
  place: DiscoveredPlaceItem;
  pinColor: string;
  glyph: string;
  selected: boolean;
  onSelect: () => void;
  onClose: () => void;
}> = ({ place, pinColor, glyph, selected, onSelect, onClose }) => {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={place.location}
        title={place.displayName}
        onClick={onSelect}
      >
        <Pin
          background={pinColor}
          borderColor="#0B0F14"
          glyphColor="#0B0F14"
          glyphText={glyph}
        />
      </AdvancedMarker>

      {selected && marker && (
        <InfoWindow anchor={marker} maxWidth={240} onCloseClick={onClose}>
          <div dir="rtl" className="text-right space-y-1.5 text-[#0B0F14] p-1">
            <p className="text-xs font-bold">{place.displayName}</p>
            {place.formattedAddress && (
              <p className="text-[11px] text-slate-700 leading-snug">
                {place.formattedAddress}
              </p>
            )}
            {typeof place.rating === 'number' && (
              <p className="text-[11px] font-semibold text-amber-700">
                التقييم: {place.rating.toFixed(1)} ★
              </p>
            )}
            {place.googleMapsURI && (
              <a
                href={place.googleMapsURI}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-800 underline"
              >
                <span>فتح في خرائط Google</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        </InfoWindow>
      )}
    </>
  );
};

const NearbyRadarInner: React.FC<{
  center: { lat: number; lng: number };
  category: PlaceCategoryKey;
  searchNonce: number;
}> = ({ center, category, searchNonce }) => {
  const map = useMap();
  const placesLib = useMapsLibrary('places');

  const [places, setPlaces] = useState<DiscoveredPlaceItem[]>([]);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const lastFetchedKeyRef = useRef<string>('');
  const inFlightRef = useRef<{ key: string; promise: Promise<void> } | null>(null);

  const centerLat = Number(center.lat.toFixed(4));
  const centerLng = Number(center.lng.toFixed(4));
  const requestKey = `${category}:${centerLat}:${centerLng}:${searchNonce}`;

  useEffect(() => {
    if (!map) return;
    map.panTo({ lat: centerLat, lng: centerLng });
  }, [map, centerLat, centerLng]);

  useEffect(() => {
    if (!placesLib || !placesLib.Place) return;
    if (lastFetchedKeyRef.current === requestKey) return;
    if (inFlightRef.current?.key === requestKey) return;

    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);

    const run = async () => {
      try {
        const { Place, SearchNearbyRankPreference } = placesLib;
        const response = await Place.searchNearby({
          fields: ['id', 'displayName', 'location', 'formattedAddress', 'rating', 'googleMapsURI'],
          locationRestriction: {
            center: { lat: centerLat, lng: centerLng },
            radius: 4500,
          },
          includedPrimaryTypes: [category],
          maxResultCount: 8,
          rankPreference: SearchNearbyRankPreference.DISTANCE,
        });

        if (cancelled) return;
        lastFetchedKeyRef.current = requestKey;

        type NearbyPlaceRaw = {
          id?: string;
          displayName?: string | null;
          formattedAddress?: string | null;
          location?: { lat: () => number; lng: () => number } | null;
          rating?: number | null;
          googleMapsURI?: string | null;
        };

        const rawPlaces = (response.places ?? []) as NearbyPlaceRaw[];
        const mapped: DiscoveredPlaceItem[] = rawPlaces
          .filter((p) => Boolean(p.location))
          .map((p) => ({
            id: p.id || `${p.displayName}-${Math.random()}`,
            displayName: p.displayName || 'موقع',
            formattedAddress: p.formattedAddress || '',
            location: {
              lat: p.location!.lat(),
              lng: p.location!.lng(),
            },
            rating: p.rating ?? null,
            googleMapsURI: p.googleMapsURI ?? null,
          }));

        setPlaces(mapped);
        setSelectedPlaceId(mapped[0]?.id ?? null);
      } catch (err: unknown) {
        if (cancelled) return;
        lastFetchedKeyRef.current = requestKey;
        const msg = err instanceof Error ? err.message : String(err);
        if (
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('OVER_QUERY_LIMIT') ||
          msg.includes('429')
        ) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setErrorMsg('تعذر جلب الأماكن القريبة الآن. تحقق من الاتصال أو الحصة المتاحة.');
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
        inFlightRef.current = null;
      }
    };

    const promise = run();
    inFlightRef.current = { key: requestKey, promise };

    return () => {
      cancelled = true;
    };
  }, [placesLib, requestKey, category, centerLat, centerLng]);

  const catMeta = PLACE_CATEGORIES.find((c) => c.id === category) ?? PLACE_CATEGORIES[0];

  return (
    <div className="space-y-3">
      <div className="relative h-[320px] w-full rounded-2xl overflow-hidden border border-white/[0.08] bg-[#0B0F14]">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={{ lat: centerLat, lng: centerLng }}
          defaultZoom={14}
          gestureHandling="greedy"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        >
          {/* Current User Anchor */}
          <AdvancedMarker position={{ lat: centerLat, lng: centerLng }} title="موقعك الحالي">
            <Pin background="#F8FAFC" borderColor="#0B0F14" glyphColor="#0B0F14" glyphText="أنت" />
          </AdvancedMarker>

          {places.map((p) => (
            <PlaceMarkerWithInfo
              key={p.id}
              place={p}
              pinColor={catMeta.pinColor}
              glyph={catMeta.glyph}
              selected={selectedPlaceId === p.id}
              onSelect={() => setSelectedPlaceId(p.id)}
              onClose={() => setSelectedPlaceId(null)}
            />
          ))}
        </GoogleMap>

        {loading && (
          <div className="absolute top-3 left-3 flex items-center gap-1.5 rounded-xl bg-[#0B0F14]/85 border border-white/10 px-3 py-1.5 text-[11px] text-[#2DD4BF]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>يبحث في المحيط...</span>
          </div>
        )}
      </div>

      {errorMsg && (
        <p className="text-[11px] text-[#E5B869] bg-[#E5B869]/10 border border-[#E5B869]/25 rounded-xl px-3 py-2">
          {errorMsg}
        </p>
      )}

      {/* Results List */}
      <div className="space-y-2">
        {places.length === 0 && !loading && !errorMsg ? (
          <p className="text-xs text-[#94A3B8] text-center py-2">
            لا توجد نتائج مطابقة ضمن نطاق 4.5 كم لهذه الفئة.
          </p>
        ) : (
          places.map((place) => {
            const active = selectedPlaceId === place.id;
            return (
              <button
                key={place.id}
                type="button"
                onClick={() => {
                  hapticsService.selection();
                  setSelectedPlaceId(place.id);
                  map?.panTo(place.location);
                }}
                className={`w-full rounded-2xl p-3 text-right border transition-all flex items-start justify-between gap-3 ${
                  active
                    ? 'bg-[#2DD4BF]/10 border-[#2DD4BF]/40'
                    : 'bg-[#0B0F14]/75 border-white/[0.06] hover:border-white/15'
                }`}
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-semibold text-[#F8FAFC] truncate">
                    {place.displayName}
                  </p>
                  {place.formattedAddress && (
                    <p className="text-[11px] text-[#94A3B8] truncate">
                      {place.formattedAddress}
                    </p>
                  )}
                </div>
                <div className="shrink-0 flex flex-col items-end gap-1">
                  {typeof place.rating === 'number' && (
                    <span className="text-[11px] font-semibold text-[#E5B869] tabular-nums">
                      {place.rating.toFixed(1)} ★
                    </span>
                  )}
                  {place.googleMapsURI && (
                    <a
                      href={place.googleMapsURI}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="text-[10.5px] text-[#2DD4BF] inline-flex items-center gap-1 hover:underline"
                    >
                      <span>الاتجاهات</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};

export const MizanMapsView: React.FC<MizanMapsViewProps> = ({
  location,
  onSelectLocation,
}) => {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  const [category, setCategory] = useState<PlaceCategoryKey>('mosque');
  const [searchNonce, setSearchNonce] = useState(1);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsNote, setGpsNote] = useState<string | null>(null);

  const handleLocateMe = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsNote('الموقع الجغرافي غير متاح في هذا المتصفح.');
      return;
    }
    setGpsLoading(true);
    setGpsNote(null);
    hapticsService.selection();

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onSelectLocation({
          cityId: 'gps',
          label: 'موقعي الحالي (GPS)',
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          method: 'mwl',
        });
        setSearchNonce((n) => n + 1);
        setGpsLoading(false);
        setGpsNote('تم تحديث الخريطة ومواقيت الصلاة وفق موقعك الحالي.');
        hapticsService.success();
      },
      () => {
        setGpsLoading(false);
        setGpsNote('تعذر الحصول على إذن الموقع — يتم العرض حول المدينة المختارة.');
      },
      { timeout: 6000 }
    );
  };

  return (
    <div className="space-y-4 pb-4">
      <section className="mizan-card rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#2DD4BF]/12 border border-[#2DD4BF]/25 flex items-center justify-center text-[#2DD4BF]">
              <MapPin className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#F8FAFC]">رادار الأماكن القريبة</h2>
              <p className="text-[11px] text-[#94A3B8]">
                نطاق البحث: {location.label}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLocateMe}
            disabled={gpsLoading}
            className="h-9 px-3 rounded-xl bg-[#2DD4BF]/12 border border-[#2DD4BF]/35 text-[11px] font-semibold text-[#2DD4BF] flex items-center gap-1.5 active:scale-95 transition-all"
          >
            {gpsLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>موقعي</span>
          </button>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {PLACE_CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  hapticsService.selection();
                  setCategory(cat.id);
                }}
                className={`min-h-[42px] rounded-xl text-[11px] font-semibold border transition-all flex items-center justify-center gap-1 ${
                  active
                    ? 'bg-[#2DD4BF]/15 border-[#2DD4BF]/45 text-[#F8FAFC]'
                    : 'bg-white/[0.03] border-white/[0.06] text-[#94A3B8]'
                }`}
              >
                <span>{cat.glyph}</span>
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>

        {gpsNote && (
          <p className="text-[11px] text-[#2DD4BF] bg-[#2DD4BF]/10 border border-[#2DD4BF]/25 rounded-xl px-3 py-2">
            {gpsNote}
          </p>
        )}

        {!apiKey || apiKey === 'MY_GOOGLE_MAPS_API_KEY' ? (
          <div className="rounded-2xl bg-[#0B0F14]/80 border border-white/[0.08] p-4 text-xs text-[#94A3B8] space-y-2">
            <div className="flex items-center gap-2 text-[#E5B869] font-semibold">
              <Navigation className="h-4 w-4" aria-hidden="true" />
              <span>مفتاح Google Maps غير متاح في البيئة الحالية</span>
            </div>
            <p className="leading-relaxed">
              قم بإعداد مفتاح <code className="text-[#CBD5E1]">VITE_GOOGLE_MAPS_API_KEY</code> من لوحة الخرائط لتفعيل الخريطة التفاعلية والبحث عن المساجد والأندية القريبة.
            </p>
          </div>
        ) : (
          <APIProvider apiKey={apiKey} libraries={['places', 'marker', 'core']} language="ar">
            <NearbyRadarInner
              center={{ lat: location.latitude, lng: location.longitude }}
              category={category}
              searchNonce={searchNonce}
            />
          </APIProvider>
        )}
      </section>
    </div>
  );
};
