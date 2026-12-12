import React, { useEffect, useState } from 'react'
import { MapContainer, TileLayer, ScaleControl, useMap } from 'react-leaflet'
import L from 'leaflet'
import clsx from 'clsx'

const BASEMAPS = {
  street: {
    label: 'Map',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
  },
  terrain: {
    label: 'Terrain',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
  },
  satellite: {
    label: 'Satellite',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
  },
}

function MapLifecycleController({ fitCoords }) {
  const map = useMap()

  useEffect(() => {
    const timer = setTimeout(() => {
      map.invalidateSize()
    }, 150)
    const onResize = () => map.invalidateSize()
    window.addEventListener('resize', onResize)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('resize', onResize)
    }
  }, [map])

  useEffect(() => {
    if (fitCoords && fitCoords.length >= 2) {
      const bounds = L.latLngBounds(fitCoords)
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [36, 36], maxZoom: 10 })
      }
    }
  }, [map, fitCoords])

  return null
}

export default function SmartLeafletMap({
  center = [25.95, 92.85],
  zoom = 7,
  height = '580px',
  fitCoords = null,
  defaultBasemap = 'street',
  children,
}) {
  const [basemap, setBasemap] = useState(defaultBasemap)
  const active = BASEMAPS[basemap] || BASEMAPS.street

  return (
    <div className="relative rounded-xl overflow-hidden border border-slate-200" style={{ height }}>
      {/* Google-Maps-style floating Map / Terrain / Satellite switcher */}
      <div className="absolute top-3 right-3 z-[400] flex items-center bg-white rounded-lg shadow-md border border-slate-200 p-0.5">
        {Object.entries(BASEMAPS).map(([key, cfg]) => (
          <button
            key={key}
            type="button"
            onClick={() => setBasemap(key)}
            className={clsx(
              'px-2.5 py-1 text-xs font-semibold rounded-md transition-colors',
              basemap === key
                ? 'bg-[#155EEF] text-white'
                : 'text-slate-700 hover:bg-slate-100'
            )}
          >
            {cfg.label}
          </button>
        ))}
      </div>

      <MapContainer
        center={center}
        zoom={zoom}
        style={{ height: '100%', width: '100%' }}
        scrollWheelZoom
      >
        <TileLayer key={basemap} attribution={active.attribution} url={active.url} />
        <ScaleControl position="bottomleft" metric imperial={false} />
        <MapLifecycleController fitCoords={fitCoords} />
        {children}
      </MapContainer>
    </div>
  )
}
