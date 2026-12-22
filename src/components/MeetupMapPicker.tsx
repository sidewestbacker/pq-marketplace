"use client";

import { useState, type MouseEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { t, type Lang } from "@/lib/i18n";

export type MeetupPoint = {
  lat: number | null;
  lng: number | null;
  label: string;
};

function latLngToTile(lat: number, lng: number, zoom: number) {
  const n = 2 ** zoom;
  const x = ((lng + 180) / 360) * n;
  const latRad = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { x, y };
}

function tileToLatLng(x: number, y: number, zoom: number) {
  const n = 2 ** zoom;
  const lng = (x / n) * 360 - 180;
  const latRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n)));
  const lat = (latRad * 180) / Math.PI;
  return { lat, lng };
}

export function MeetupMapPicker({
  lang,
  value,
  onChange,
}: {
  lang: Lang;
  value: MeetupPoint;
  onChange: (next: MeetupPoint) => void;
}) {
  const [center, setCenter] = useState<{ lat: number; lng: number }>({
    lat: value.lat ?? 52.52,
    lng: value.lng ?? 13.405,
  });
  const [zoom, setZoom] = useState(value.lat !== null ? 14 : 12);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);

  const activeLat = value.lat ?? center.lat;
  const activeLng = value.lng ?? center.lng;
  const tileCenter = latLngToTile(activeLat, activeLng, zoom);
  const baseTileX = Math.floor(tileCenter.x);
  const baseTileY = Math.floor(tileCenter.y);
  const maxTile = 2 ** zoom;

  const offsets = [-1, 0, 1];
  const pinLeftPct = ((tileCenter.x - (baseTileX - 1)) / 3) * 100;
  const pinTopPct = ((tileCenter.y - (baseTileY - 1)) / 3) * 100;

  async function searchPlace() {
    const q = query.trim();
    if (!q) return;
    setSearching(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`,
        { headers: { accept: "application/json" } },
      );
      const data = (await res.json()) as Array<{ lat?: string; lon?: string; display_name?: string }>;
      const first = data[0];
      if (first?.lat && first?.lon) {
        const lat = Number(first.lat);
        const lng = Number(first.lon);
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          setCenter({ lat, lng });
          setZoom(14);
          onChange({
            lat: Math.round(lat * 1e6) / 1e6,
            lng: Math.round(lng * 1e6) / 1e6,
            label: (first.display_name || q).slice(0, 140),
          });
        }
      }
    } catch {
      // ignore network error
    } finally {
      setSearching(false);
    }
  }

  function useMyLocation() {
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Math.round(pos.coords.latitude * 1e6) / 1e6;
        const lng = Math.round(pos.coords.longitude * 1e6) / 1e6;
        setCenter({ lat, lng });
        setZoom(15);
        onChange({
          lat,
          lng,
          label: value.label || `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
        });
      },
      () => {},
      { enableHighAccuracy: false, timeout: 6000 },
    );
  }

  function handleMapClick(event: MouseEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const relX = (event.clientX - rect.left) / rect.width;
    const relY = (event.clientY - rect.top) / rect.height;
    const clickedTileX = baseTileX - 1 + relX * 3;
    const clickedTileY = baseTileY - 1 + relY * 3;
    const pt = tileToLatLng(clickedTileX, clickedTileY, zoom);
    const lat = Math.round(pt.lat * 1e6) / 1e6;
    const lng = Math.round(pt.lng * 1e6) / 1e6;
    setCenter({ lat, lng });
    onChange({
      lat,
      lng,
      label: value.label || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
    });
  }

  return (
    <div className="card pad stack">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="text-sm">{t(lang, "meetupLocation")}</strong>
        <div className="flex items-center gap-1.5">
          <Button type="button" variant="outline" size="sm" onClick={() => setZoom((z) => Math.max(4, z - 1))}>−</Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setZoom((z) => Math.min(18, z + 1))}>+</Button>
          <Button type="button" variant="outline" size="sm" onClick={useMyLocation}>{t(lang, "meetupMyLocation")}</Button>
          {value.lat !== null && (
            <Button type="button" variant="outline" size="sm" onClick={() => onChange({ lat: null, lng: null, label: "" })}>{t(lang, "meetupClear")}</Button>
          )}
        </div>
      </div>

      <div className="row">
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); searchPlace(); } }}
          placeholder={t(lang, "meetupSearchPlaceholder")}
        />
        <Button type="button" variant="outline" onClick={searchPlace} disabled={searching}>
          {t(lang, "meetupSearch")}
        </Button>
      </div>

      <p className="small muted">{t(lang, "meetupTapHint")}</p>

      <div
        onClick={handleMapClick}
        role="button"
        tabIndex={0}
        aria-label={t(lang, "meetupLocation")}
        className="relative w-full overflow-hidden rounded-lg border border-white/10 bg-[#18181b] cursor-crosshair select-none"
        style={{ height: "210px" }}
      >
        <div className="grid grid-cols-3 grid-rows-3 w-full h-full pointer-events-none">
          {offsets.map((dy) =>
            offsets.map((dx) => {
              const tx = ((baseTileX + dx) % maxTile + maxTile) % maxTile;
              const ty = Math.max(0, Math.min(maxTile - 1, baseTileY + dy));
              return (
                <img
                  key={`${tx}-${ty}-${zoom}`}
                  src={`https://tile.openstreetmap.org/${zoom}/${tx}/${ty}.png`}
                  alt=""
                  className="w-full h-full object-cover"
                  loading="lazy"
                />
              );
            }),
          )}
        </div>
        {value.lat !== null && value.lng !== null && (
          <div
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-full"
            style={{ left: `${Math.max(4, Math.min(96, pinLeftPct))}%`, top: `${Math.max(8, Math.min(96, pinTopPct))}%` }}
          >
            <div className="w-4 h-4 rounded-full bg-rose-500 border-2 border-white shadow-md" />
          </div>
        )}
      </div>

      {value.lat !== null && value.lng !== null && (
        <div className="stack">
          <span className="small mono muted">
            {value.lat.toFixed(5)}, {value.lng.toFixed(5)}
          </span>
          <Input
            value={value.label}
            onChange={(e) => onChange({ ...value, label: e.target.value })}
            placeholder={t(lang, "meetupLabelPlaceholder")}
          />
        </div>
      )}
    </div>
  );
}

export function MeetupMapPreview({
  lang,
  lat,
  lng,
  label,
}: {
  lang: Lang;
  lat: number;
  lng: number;
  label?: string | null;
}) {
  const delta = 0.008;
  const bbox = `${(lng - delta).toFixed(5)},${(lat - delta).toFixed(5)},${(lng + delta).toFixed(5)},${(lat + delta).toFixed(5)}`;
  const osmEmbed = `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}&layer=mapnik&marker=${lat.toFixed(6)},${lng.toFixed(6)}`;
  const osmLink = `https://www.openstreetmap.org/?mlat=${lat.toFixed(6)}&mlon=${lng.toFixed(6)}#map=15/${lat.toFixed(6)}/${lng.toFixed(6)}`;
  const gmapsLink = `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`;

  return (
    <div className="card pad stack">
      <strong className="text-sm">{t(lang, "meetupLocation")}</strong>
      {label ? <p className="small muted">{label}</p> : null}
      <iframe
        title={t(lang, "meetupLocation")}
        src={osmEmbed}
        className="w-full rounded-lg border border-white/10"
        style={{ height: "180px" }}
        loading="lazy"
      />
      <div className="flex flex-wrap gap-2">
        <a className="group-badge" href={osmLink} target="_blank" rel="noreferrer">{t(lang, "openOsm")}</a>
        <a className="group-badge" href={gmapsLink} target="_blank" rel="noreferrer">{t(lang, "openGoogleMaps")}</a>
      </div>
    </div>
  );
}
