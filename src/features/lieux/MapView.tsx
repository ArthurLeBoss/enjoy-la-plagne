import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { useTranslation } from 'react-i18next';
import type { GeoJSONSource, Map as MlMap, Marker } from 'maplibre-gl';
import { ICON_PATHS } from '../../ui/icon-paths';
import type { LieuType } from '../../data/types';
import { BOUNDS, LOIN_KM, STATION, distanceKm, type Pos } from './geo';
import { LIEU_ICON } from './icons';

/** Fond OpenStreetMap servi par OpenFreeMap (gratuit, sans clé, usage en production autorisé). */
const DEFAULT_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const MAP_STYLE: string = (import.meta.env.VITE_MAP_STYLE as string | undefined) || DEFAULT_STYLE;

export type MapPoint = { id: string; lat: number; lng: number; type: LieuType; tarif: boolean; label: string };

type Props = {
  label: string;
  points?: MapPoint[];
  me?: Pos | null;
  selected?: string | null;
  onSelect?: (id: string) => void;
  /** Mode « placer un point » : un appui sur la carte place le point. */
  pick?: Pos | null;
  onPick?: (p: Pos) => void;
  /** Appui sur la carte hors d'un marqueur (sert à fermer la sélection). */
  onBackgroundClick?: () => void;
  /** Hauteur (px) cachée en bas par la carte du lieu choisi : on décale la carte pour garder le marqueur visible. */
  selectedOffset?: number;
  /** Donne accès au centre de la carte (bouton « Placer au centre », accessible au clavier). */
  centerRef?: MutableRefObject<(() => Pos) | null>;
  className?: string;
};

function svg(name: keyof typeof ICON_PATHS, size: number): SVGSVGElement {
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  el.setAttribute('viewBox', '0 0 24 24');
  el.setAttribute('fill', 'none');
  el.setAttribute('stroke', 'currentColor');
  el.setAttribute('aria-hidden', 'true');
  el.setAttribute('class', 'icon');
  el.style.width = `${size}px`;
  el.style.height = `${size}px`;
  el.style.strokeWidth = '2.2';
  el.innerHTML = ICON_PATHS[name];
  return el;
}

const toFc = (points: MapPoint[]) => ({
  type: 'FeatureCollection' as const,
  features: points.map((p) => ({
    type: 'Feature' as const,
    geometry: { type: 'Point' as const, coordinates: [p.lng, p.lat] },
    properties: { id: p.id, type: p.type, tarif: p.tarif, label: p.label }
  }))
});

/**
 * Carte MapLibre, chargée à la demande (la bibliothèque ne pèse que sur cet écran).
 * Marqueurs HTML (boutons accessibles) au-dessus d'une source GeoJSON regroupée :
 * pas besoin de polices ni d'images de style pour les marqueurs.
 */
export function MapView({ label, points = [], me, selected, onSelect, pick, onPick, onBackgroundClick, selectedOffset = 0, centerRef, className }: Props) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const lib = useRef<typeof import('maplibre-gl') | null>(null);
  const markers = useRef(new Map<string, Marker>());
  const meMarker = useRef<Marker | null>(null);
  const pickMarker = useRef<Marker | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const cb = useRef({ onSelect, onPick, onBackgroundClick, selectedOffset, selected, t });
  cb.current = { onSelect, onPick, onBackgroundClick, selectedOffset, selected, t };
  const data = useRef(points);
  data.current = points;

  // Création de la carte, une seule fois.
  useEffect(() => {
    let alive = true;
    const store = markers.current;
    void (async () => {
      try {
        const mod = await import('maplibre-gl');
        await import('maplibre-gl/dist/maplibre-gl.css');
        const ml = (mod as unknown as { default?: typeof mod }).default ?? mod;
        if (!alive || !box.current) return;
        lib.current = ml;
        const m = new ml.Map({
          container: box.current,
          style: MAP_STYLE,
          center: [STATION.lng, STATION.lat],
          zoom: 12.5,
          minZoom: 10,
          maxZoom: 18,
          maxBounds: [[BOUNDS.minLng - 0.05, BOUNDS.minLat - 0.03], [BOUNDS.maxLng + 0.05, BOUNDS.maxLat + 0.03]],
          dragRotate: false,
          pitchWithRotate: false,
          attributionControl: false
        });
        // Attribution OpenStreetMap obligatoire : en haut à gauche, le panneau de liste occupe le bas.
        m.addControl(new ml.AttributionControl({ compact: true }), 'top-left');
        m.touchZoomRotate.disableRotation();
        map.current = m;
        if (centerRef) centerRef.current = () => { const c = m.getCenter(); return { lat: c.lat, lng: c.lng }; };

        const sync = () => {
          if (!m.getSource('lieux')) return;
          const seen = new Set<string>();
          for (const f of m.querySourceFeatures('lieux')) {
            const p = f.properties as Record<string, unknown>;
            const coords = (f.geometry as unknown as { coordinates: [number, number] }).coordinates;
            const key = p.cluster ? `c:${String(p.cluster_id)}` : String(p.id);
            if (seen.has(key)) continue;
            seen.add(key);
            let mk = store.get(key);
            if (!mk) {
              const el = document.createElement('button');
              el.type = 'button';
              if (p.cluster) {
                const n = Number(p.point_count);
                el.className = 'map-cluster';
                el.textContent = String(n);
                el.setAttribute('aria-label', cb.current.t('lieux.map.cluster', { count: n }));
                el.addEventListener('click', (e) => {
                  e.stopPropagation();
                  void (m.getSource('lieux') as GeoJSONSource).getClusterExpansionZoom(Number(p.cluster_id))
                    .then((z) => m.easeTo({ center: coords, zoom: z + 0.5 }));
                });
              } else {
                const type = p.type as LieuType;
                el.className = `map-pin lieu-pin lieu-pin--${type}`;
                el.dataset.id = String(p.id);
                el.setAttribute('aria-label', String(p.label));
                el.title = String(p.label);
                el.appendChild(svg(LIEU_ICON[type], 20));
                if (p.tarif === true || p.tarif === 'true') {
                  const b = document.createElement('span');
                  b.className = 'map-pin__tarif';
                  b.appendChild(svg('percent', 14));
                  el.appendChild(b);
                }
                el.addEventListener('click', (e) => { e.stopPropagation(); cb.current.onSelect?.(String(p.id)); });
              }
              const label = el.getAttribute('aria-label') ?? '';
              mk = new ml.Marker({ element: el }).setLngLat(coords).addTo(m);
              // MapLibre pose son propre libellé (« Map marker ») : on remet celui du lieu.
              el.setAttribute('aria-label', label);
              store.set(key, mk);
            }
            const el = mk.getElement();
            if (!p.cluster) el.setAttribute('aria-pressed', String(cb.current.selected === p.id));
          }
          for (const [k, mk] of store) if (!seen.has(k)) { mk.remove(); store.delete(k); }
        };

        m.on('load', () => {
          if (!alive) return;
          m.addSource('lieux', { type: 'geojson', data: toFc(data.current), cluster: true, clusterRadius: 44, clusterMaxZoom: 15 });
          // Couche invisible : elle fait charger la source, les marqueurs visibles sont en HTML.
          m.addLayer({ id: 'lieux-hit', type: 'circle', source: 'lieux', paint: { 'circle-radius': 1, 'circle-opacity': 0 } });
          setState('ready');
        });
        m.on('sourcedata', (e) => { if (e.sourceId === 'lieux' && e.isSourceLoaded) sync(); });
        m.on('moveend', sync);
        m.on('idle', sync);
        m.on('click', (e) => {
          if (cb.current.onPick) cb.current.onPick({ lat: e.lngLat.lat, lng: e.lngLat.lng });
          else cb.current.onBackgroundClick?.();
        });
        m.on('error', () => { if (!m.isStyleLoaded()) setState((s) => (s === 'ready' ? s : 'failed')); });
      } catch {
        if (alive) setState('failed');
      }
    })();
    return () => {
      alive = false;
      store.clear();
      map.current?.remove();
      map.current = null;
      if (centerRef) centerRef.current = null;
    };
  }, [centerRef]);

  // Données filtrées.
  useEffect(() => {
    const src = map.current?.getSource('lieux') as GeoJSONSource | undefined;
    if (state === 'ready' && src) src.setData(toFc(points));
  }, [points, state]);

  // Lieu sélectionné : marqueur mis en avant.
  useEffect(() => {
    for (const mk of markers.current.values()) {
      const el = mk.getElement();
      if (el.dataset.id) el.setAttribute('aria-pressed', String(el.dataset.id === selected));
    }
    // Le marqueur choisi reste visible au-dessus de la carte du lieu (sinon on décale la carte).
    const m = map.current;
    const pt = selected ? data.current.find((p) => p.id === selected) : null;
    if (!m || !pt || state !== 'ready') return;
    const px = m.project([pt.lng, pt.lat]);
    const h = m.getContainer().clientHeight;
    const off = cb.current.selectedOffset;
    if (px.y > h - off - 40 || px.y < 60 || px.x < 30 || px.x > m.getContainer().clientWidth - 30) {
      m.easeTo({ center: [pt.lng, pt.lat], offset: [0, -off / 2], duration: 300 });
    }
  }, [selected, state]);

  // Point « Toi ». On ne recentre que si la personne est à la station.
  useEffect(() => {
    const m = map.current, ml = lib.current;
    if (!m || !ml || state !== 'ready') return;
    meMarker.current?.remove();
    meMarker.current = null;
    if (!me) return;
    const el = document.createElement('div');
    el.className = 'map-me';
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', t('lieux.map.me'));
    const dot = document.createElement('span');
    dot.className = 'map-me__dot';
    const txt = document.createElement('span');
    txt.className = 'map-me__label';
    txt.textContent = t('lieux.map.meShort');
    el.append(dot, txt);
    meMarker.current = new ml.Marker({ element: el, anchor: 'left', offset: [-8, 0] }).setLngLat([me.lng, me.lat]).addTo(m);
    el.setAttribute('aria-label', t('lieux.map.me'));
    if (distanceKm(me, STATION) <= LOIN_KM) m.easeTo({ center: [me.lng, me.lat], zoom: Math.max(m.getZoom(), 14) });
  }, [me, state, t]);

  // Point placé (proposer un lieu).
  useEffect(() => {
    const m = map.current, ml = lib.current;
    if (!m || !ml || state !== 'ready') return;
    if (!pick) { pickMarker.current?.remove(); pickMarker.current = null; return; }
    if (!pickMarker.current) {
      const el = document.createElement('div');
      el.className = 'map-pick';
      el.appendChild(svg('pin', 36));
      pickMarker.current = new ml.Marker({ element: el, anchor: 'bottom' }).setLngLat([pick.lng, pick.lat]).addTo(m);
      el.setAttribute('aria-label', t('lieux.form.posSet'));
    } else pickMarker.current.setLngLat([pick.lng, pick.lat]);
  }, [pick, state, t]);

  return (
    <div className={['map', className ?? ''].filter(Boolean).join(' ')}>
      <div ref={box} className="map__canvas" role="region" aria-label={label} />
      {state === 'loading' ? <p className="map__state" role="status">{t('lieux.map.loading')}</p> : null}
      {state === 'failed' ? <p className="map__state" role="status">{t('lieux.map.failed')}</p> : null}
    </div>
  );
}
