import fs from 'node:fs';
import path from 'node:path';

async function safeJson(url, opts) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(url, { ...opts, signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function main() {
  fs.mkdirSync('server/data', { recursive: true });

  const [eonet, usgs, hospitals, fireStations] = await Promise.all([
    safeJson('https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=50'),
    safeJson('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson'),
    safeJson('https://nominatim.openstreetmap.org/search?q=hospital+in+Vijayawada+Andhra+Pradesh&format=json&limit=20', {
      headers: { 'User-Agent': 'ResQSwarm-AI-Hackathon/1.0' },
    }),
    safeJson('https://nominatim.openstreetmap.org/search?q=police+or+fire+station+in+Vijayawada+Andhra+Pradesh&format=json&limit=10', {
      headers: { 'User-Agent': 'ResQSwarm-AI-Hackathon/1.0' },
    }),
  ]);

  const osmFacilities = [
    ...((Array.isArray(hospitals) ? hospitals : []).map((h) => ({
      osmId: h.osm_id,
      type: 'hospital',
      name: h.display_name.split(',')[0],
      fullAddress: h.display_name,
      lat: Number(h.lat),
      lng: Number(h.lon),
    }))),
    ...((Array.isArray(fireStations) ? fireStations : []).map((f) => ({
      osmId: f.osm_id,
      type: 'emergency_station',
      name: f.display_name.split(',')[0],
      fullAddress: f.display_name,
      lat: Number(f.lat),
      lng: Number(f.lon),
    }))),
  ].filter((x) => Number.isFinite(x.lat) && Number.isFinite(x.lng));

  const dataset = {
    metadata: {
      name: 'ResQSwarm Real Open Disaster & Emergency Infrastructure Dataset',
      sources: [
        'NASA EONET v3 Open Natural Events API',
        'USGS M4.5+ Weekly Earthquake GeoJSON Feed',
        'OpenStreetMap Nominatim (Real Vijayawada Hospitals & Emergency Stations)',
      ],
      fetchedAt: new Date().toISOString(),
      maxAllowedSizeMb: 10,
    },
    nasaEonetEvents: (eonet?.events || [])
      .map((ev) => ({
        id: ev.id,
        title: ev.title,
        category: ev.categories?.[0]?.title || 'Disaster',
        date: ev.geometry?.[0]?.date || null,
        coordinates: ev.geometry?.[0]?.coordinates || null,
        sourceUrl: ev.sources?.[0]?.url || ev.link || null,
      }))
      .filter((e) => Array.isArray(e.coordinates) && e.coordinates.length >= 2),
    usgsEarthquakes: (usgs?.features || []).slice(0, 60).map((f) => ({
      id: f.id,
      place: f.properties?.place,
      magnitude: f.properties?.mag,
      time: f.properties?.time ? new Date(f.properties.time).toISOString() : null,
      coordinates: f.geometry?.coordinates ? [f.geometry.coordinates[0], f.geometry.coordinates[1]] : null,
      url: f.properties?.url,
    })),
    vijayawadaFacilities: osmFacilities,
  };

  const outPath = path.join('server', 'data', 'real_disaster_dataset.json');
  fs.writeFileSync(outPath, JSON.stringify(dataset, null, 2));
  const stats = fs.statSync(outPath);
  console.log('Saved:', outPath, '| Size:', stats.size, 'bytes', `(${(stats.size / 1024).toFixed(2)} KB)`);
  console.log('Counts:', {
    nasaEonetEvents: dataset.nasaEonetEvents.length,
    usgsEarthquakes: dataset.usgsEarthquakes.length,
    vijayawadaFacilities: dataset.vijayawadaFacilities.length,
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
