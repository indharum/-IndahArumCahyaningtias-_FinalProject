// ── PANEL LOGIC ──
function updateLegendVisibility() {
    if (window.innerWidth <= 768) {
        const anyOpen = document.querySelector('.slide-panel.open');
        const legend = document.getElementById('legend');
        const tooltip = document.getElementById('tips');
        if (legend) legend.style.display = anyOpen ? 'none' : 'block';
        if (tooltip) tooltip.style.display = anyOpen ? 'none' : 'block';
    }
}

function openPanel(panelId, btnId) {
    document.querySelectorAll('.slide-panel').forEach(p => p.classList.remove('open'));
    document.querySelectorAll('.icon-btn').forEach(b => b.classList.remove('active'));
    document.getElementById(panelId).classList.add('open');
    document.getElementById(btnId).classList.add('active');
    if (window.innerWidth > 768) {
        document.getElementById('btn-group').style.display = 'none';
    }
    document.body.classList.add('panel-open');
    updateLegendVisibility();
    setTimeout(() => map.resize(), 350);
}

function closePanel(panelId, btnId) {
    document.getElementById(panelId).classList.remove('open');
    document.getElementById(btnId).classList.remove('active');
    document.getElementById('btn-group').style.display = 'flex';
    document.body.classList.remove('panel-open');
    updateLegendVisibility();
    setTimeout(() => map.resize(), 350);
}

document.getElementById('btn-open-isochrone').addEventListener('click', () => {
    const isOpen = document.getElementById('panel-isochrone').classList.contains('open');
    if (isOpen) closePanel('panel-isochrone', 'btn-open-isochrone');
    else openPanel('panel-isochrone', 'btn-open-isochrone');
});
document.getElementById('btn-open-skoring').addEventListener('click', () => {
    const isOpen = document.getElementById('panel-skoring').classList.contains('open');
    if (isOpen) closePanel('panel-skoring', 'btn-open-skoring');
    else openPanel('panel-skoring', 'btn-open-skoring');
});
document.getElementById('btn-open-layer').addEventListener('click', () => {
    const isOpen = document.getElementById('panel-layer').classList.contains('open');
    if (isOpen) closePanel('panel-layer', 'btn-open-layer');
    else openPanel('panel-layer', 'btn-open-layer');
});

// ── MAP ──
const orsKey = 'eyJvcmciOiI1YjNjZTM1OTc4NTExMTAwMDFjZjYyNDgiLCJpZCI6IjcxODQwM2QxZjM1MDQyNzFiNTY4MDgwNjIzY2ExN2ZiIiwiaCI6Im11cm11cjY0In0=';

let lastClickedCoords = null;
let currentMarker = null;
const popup = new maplibregl.Popup({
    closeButton: false,
    closeOnClick: false
});

const map = new maplibregl.Map({
    container: 'map',
    style: 'https://basemap.mapid.io/styles/street-2d-building/style.json?key=69fc7a41cc09c2a78b942a7e',
    center: [106.711, -6.300],
    zoom: 12
});

// Sesuaikan zoom untuk mobile
if (window.innerWidth <= 768) {
    map.setBearing(0);
    map.setPitch(0);
    map.setZoom(11);
    map.setCenter([106.7100, -6.3200]);
}

map.on('load', () => {

    // 1. DATA SOURCES
    map.addSource('transportasi-titik', { type: 'geojson', data: 'transportasi_tangsel.geojson' });
    map.addSource('kelurahan', { type: 'geojson', data: 'kelurahan_scored.geojson' });
    map.addSource('jalur-transportasi', { type: 'geojson', data: 'jalur_transportasi.geojson' });
    
    // 2. LAYERS

    // Kelurahan
    map.addLayer({
        'id': 'kelurahan-layer',
        'type': 'fill',
        'source': 'kelurahan',
        'paint': {
            'fill-color': [
                'match', ['get', 'KECAMATAN'],
                'PAMULANG',      '#e05c5c',
                'SERPONG UTARA', '#db7093',
                'SERPONG',       '#7c3aed',
                'SETU',          '#0891b2',
                'PONDOK AREN',   '#f59e0b',
                'CIPUTAT TIMUR', '#2E80D8',
                'CIPUTAT',       '#059669',
                '#888888'
            ],
            'fill-opacity': activeBasemap === 'satellite' ? 0.45 : 0.25,
            'fill-outline-color': '#ffffff'
        }
    });

    // Outline kelurahan
    map.addLayer({
        'id': 'kelurahan-outline',
        'type': 'line',
        'source': 'kelurahan',
        'paint': {
            'line-color': '#ffffff',
            'line-width': ['interpolate', ['linear'], ['zoom'],
                10, 0.5,
                13, 1.5,
                15, 3
            ],
            'line-opacity': 0.6
        }
    });

    // Jalur KRL
    map.addLayer({
        'id': 'jalur-train-layer',
        'type': 'line',
        'source': 'jalur-transportasi',
        'filter': ['==', ['get', 'route'], 'train'],
        'layout': { 'line-join': 'round', 'line-cap': 'round' },
        'paint': {
            'line-color': '#e74c3c',
            'line-width': 3,
            'line-opacity': 0.9
        }
    });

    // Jalur Bus
    map.addLayer({
        'id': 'jalur-bus-layer',
        'type': 'line',
        'source': 'jalur-transportasi',
        'filter': ['==', ['get', 'route'], 'bus'],
        'layout': { 'line-join': 'round', 'line-cap': 'round' },
        'paint': {
            'line-color': '#3498db',
            'line-width': 2,
            'line-opacity': 0.8
        }
    });

    // Layer highlight
    map.addLayer({
        'id': 'jalur-highlight-layer',
        'type': 'line',
        'source': 'jalur-transportasi',
        'layout': { 'line-join': 'round', 'line-cap': 'round' },
        'paint': {
            'line-color': '#f39c12',
            'line-width': 16,    
            'line-opacity': 0,
            'line-blur': 6
        },
        'filter': ['==', ['get', 'route'], '']
    });

    // Hover & klik jalur transportasi
    ['jalur-train-layer', 'jalur-bus-layer'].forEach(layerId => {
        map.on('mouseenter', layerId, (e) => {
            map.getCanvas().style.cursor = 'pointer';
            const feature = e.features[0];
            const route = feature.properties.route;
            map.setFilter('jalur-highlight-layer', ['==', ['get', 'name'], feature.properties.name]);
            map.setPaintProperty('jalur-highlight-layer', 'line-opacity', 0.7);
            map.setPaintProperty('jalur-highlight-layer', 'line-color', 
                route === 'train' ? '#ff6b6b' : '#74b9ff'
            );
        });

        map.on('mouseleave', layerId, () => {
            map.getCanvas().style.cursor = '';
            map.setPaintProperty('jalur-highlight-layer', 'line-opacity', 0);
        });

        map.on('click', layerId, (e) => {
            const features = map.queryRenderedFeatures(e.point, {
                layers: ['jalur-train-layer', 'jalur-bus-layer']
            });
            if (!features.length) return;
            const namaJalur = [...new Set(features.map(f => f.properties.name).filter(Boolean))];
            const tipeRoute = features[0].properties.route === 'train' ? '🚆 KRL' : '🚌 Bus';
            const content = `
                <div style="padding:8px; max-width:220px;">
                    <strong style="color:#185FA5;">${tipeRoute} — Jalur Transportasi</strong>
                    <hr style="margin:6px 0; border-color:#eee;">
                    <div style="font-size:12px; color:#444; line-height:1.8;">
                        ${namaJalur.map(n => `• ${n}`).join('<br>')}
                    </div>
                </div>`;
            new maplibregl.Popup({ closeButton: true, closeOnClick: true })
                .setLngLat(e.lngLat)
                .setHTML(content)
                .addTo(map);
        });
    });

    // 3. FUNGSI TAMBAH LAYER SIMBOL
    function tambahLayerSimbol() {
        map.addLayer({
            'id': 'halte-layer',
            'type': 'symbol',
            'source': 'transportasi-titik',
            'filter': ['==', ['get', 'TIPE_2'], 'HALTE'],
            'layout': {
                'icon-image': 'icon-halte',
                'icon-size': 0.05,
                'icon-allow-overlap': true
            }
        });

        map.addLayer({
            'id': 'stasiun-layer',
            'type': 'symbol',
            'source': 'transportasi-titik',
            'filter': ['==', ['get', 'TIPE_2'], 'STASIUN'],
            'layout': {
                'icon-image': 'icon-stasiun',
                'icon-size': 0.05,
                'icon-allow-overlap': true
            }
        });

        // Hover & klik titik transportasi
        ['halte-layer', 'stasiun-layer'].forEach(layerId => {
            map.on('mouseenter', layerId, (e) => {
                map.getCanvas().style.cursor = 'pointer';
                const props = e.features[0].properties;
                const coords = e.features[0].geometry.coordinates.slice();
                const content = `
                    <div style="padding:5px;">
                        <strong style="color:#e67e22;">${props.NAMA || 'Titik Transportasi'}</strong><br>
                        <small>Kelurahan: ${props.DESA || '-'}</small><br>
                        <small>Kecamatan: ${props.KECAMATAN || '-'}</small>
                    </div>`;
                popup.setLngLat(coords).setHTML(content).addTo(map);
            });

            map.on('mouseleave', layerId, () => {
                map.getCanvas().style.cursor = '';
                popup.remove();
            });

            map.on('click', layerId, (e) => {
                lastClickedCoords = e.features[0].geometry.coordinates;
                if (!currentMarker) {
                    currentMarker = new maplibregl.Marker({ color: "#32aedfff" })
                        .setLngLat(lastClickedCoords).addTo(map);
                } else {
                    currentMarker.setLngLat(lastClickedCoords);
                }
                document.getElementById('btn-isochrone').disabled = false;
            });
        });
    }


    // 4. TOMBOL ISOCHRONE
    const btnIsochrone = document.getElementById('btn-isochrone');
    if (btnIsochrone) {
        btnIsochrone.addEventListener('click', () => {
            if (!lastClickedCoords) {
                alert("Klik pada salah satu titik transportasi terlebih dahulu!");
                return;
            }
            const mode = document.getElementById('isochrone-mode').value;
            const minutes = parseInt(document.getElementById('isochrone-time').value) || 15;
            const profile = mode === 'walk' ? 'foot-walking' : 
                            mode === 'cycle' ? 'cycling-regular' : 
                            'driving-car';
            const url = `https://api.openrouteservice.org/v2/isochrones/${profile}`;
            const bodyData = { locations: [lastClickedCoords], range: [minutes * 60], range_type: "time" };

            fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': orsKey },
                body: JSON.stringify(bodyData)
            })
            .then(res => res.json())
            .then(data => {
                if (map.getSource('isochrone-src')) {
                    map.getSource('isochrone-src').setData(data);
                } else {
                    map.addSource('isochrone-src', { type: 'geojson', data: data });
                    map.addLayer({
                        'id': 'isochrone-layer',
                        'type': 'fill',
                        'source': 'isochrone-src',
                        'paint': {
                            'fill-color':   mode === 'walk' ? '#3498db' : 
                                            mode === 'cycle' ? '#27ae60' : 
                                            '#e74c3c',
                            'fill-opacity': 0.5
                        }
                    });
                }
                const isochronePoly = data.features[0];
                fetch('kelurahan_tangsel.geojson')
                    .then(r => r.json())
                    .then(kelData => {
                        let wilayahTerjangkau = [];
                        kelData.features.forEach(f => {
                            if (turf.booleanIntersects(isochronePoly, f)) {
                                wilayahTerjangkau.push(f.properties.NAMOBJ || f.properties.DESA || "Wilayah Tak Bernama");
                            }
                        });
                        const unik = [...new Set(wilayahTerjangkau)];
                        const resultDiv = document.getElementById('isochrone-result');
                        const listUl = document.getElementById('list-wilayah');
                        if (resultDiv && listUl) {
                            resultDiv.style.display = 'block';
                            listUl.innerHTML = '';
                            if (unik.length > 0) {
                                unik.sort().forEach(wilayah => {
                                    const li = document.createElement('li');
                                    li.textContent = wilayah;
                                    listUl.appendChild(li);
                                });
                            } else {
                                listUl.innerHTML = '<li>Tidak ada wilayah terdeteksi</li>';
                            }
                        }
                    });
            })
            .catch(err => console.error("Error ORS:", err));
        });
    }

    // 5. TOGGLE LAYER
    const toggleHalte = document.getElementById('toggle-halte');
    if (toggleHalte) {
        toggleHalte.addEventListener('change', (e) => {
            if (map.getLayer('halte-layer'))
                map.setLayoutProperty('halte-layer', 'visibility', e.target.checked ? 'visible' : 'none');
        });
    }
    const toggleStasiun = document.getElementById('toggle-stasiun');
    if (toggleStasiun) {
        toggleStasiun.addEventListener('change', (e) => {
            if (map.getLayer('stasiun-layer'))
                map.setLayoutProperty('stasiun-layer', 'visibility', e.target.checked ? 'visible' : 'none');
        });
    }
    const toggleKelurahan = document.getElementById('toggle-kelurahan');
    if (toggleKelurahan) {
        toggleKelurahan.addEventListener('change', (e) => {
            if (map.getLayer('kelurahan-layer'))
                map.setLayoutProperty('kelurahan-layer', 'visibility', e.target.checked ? 'visible' : 'none');
        });
    }
    const toggleTrain = document.getElementById('toggle-train');
    if (toggleTrain) {
        toggleTrain.addEventListener('change', (e) => {
            if (map.getLayer('jalur-train-layer'))
                map.setLayoutProperty('jalur-train-layer', 'visibility', e.target.checked ? 'visible' : 'none');
        });
    }
    const toggleBus = document.getElementById('toggle-bus');
    if (toggleBus) {
        toggleBus.addEventListener('change', (e) => {
            if (map.getLayer('jalur-bus-layer'))
                map.setLayoutProperty('jalur-bus-layer', 'visibility', e.target.checked ? 'visible' : 'none');
        });
}

    // 6. TOMBOL SKORING
    const btnSkoring = document.getElementById('btn-skoring');
    if (btnSkoring) {
        btnSkoring.addEventListener('click', () => hitungSkoringWilayah());
    }

    const btnResetSkoring = document.getElementById('btn-reset-skoring');
    if (btnResetSkoring) {
        btnResetSkoring.addEventListener('click', () => {
            map.setPaintProperty('kelurahan-layer', 'fill-color', [
                'match', ['get', 'KECAMATAN'],
                'PAMULANG',      '#e05c5c',
                'SERPONG UTARA', '#db7093',
                'SERPONG',       '#7c3aed',
                'SETU',          '#0891b2',
                'PONDOK AREN',   '#f59e0b',
                'CIPUTAT TIMUR', '#2E80D8',
                'CIPUTAT',       '#059669',
                '#888888'
            ]);
            map.setPaintProperty('kelurahan-layer', 'fill-opacity', activeBasemap === 'satellite' ? 0.45 : 0.25);
            document.getElementById('skoring-result').style.display = 'none';
            document.getElementById('skoring-result').innerHTML = '';
            document.getElementById('btn-reset-skoring').style.display = 'none';
            isSkoringActive = false;

            if (map.getLayer('kelurahan-outline')) {
                map.setPaintProperty('kelurahan-outline', 'line-color', '#ffffff');
                map.setPaintProperty('kelurahan-outline', 'line-width', [
                    'interpolate', ['linear'], ['zoom'], 10, 0.5, 13, 1.5, 15, 3
                ]);
            }

            if (map.getLayer('kelurahan-glow')) {
                map.removeLayer('kelurahan-glow');
            }

            map.flyTo({
                center: [106.7100, -6.3200],
                zoom: window.innerWidth <= 768 ? 11 : 12,
                duration: 1000
            });
        });
    }

    // 7. RESET ISOCHRONE
    const btnReset = document.getElementById('btn-reset-isochrone');
    if (btnReset) {
        btnReset.addEventListener('click', () => {
            if (map.getSource('isochrone-src')) {
                map.getSource('isochrone-src').setData({ "type": "FeatureCollection", "features": [] });
            }
            map.setPaintProperty('kelurahan-layer', 'fill-color', [
                'match', ['get', 'KECAMATAN'],
                'PAMULANG',      '#e05c5c',
                'SERPONG UTARA', '#db7093',
                'SERPONG',       '#7c3aed',
                'SETU',          '#0891b2',
                'PONDOK AREN',   '#f59e0b',
                'CIPUTAT TIMUR', '#2E80D8',
                'CIPUTAT',       '#059669',
                '#888888'
            ]);
            map.setPaintProperty('kelurahan-layer', 'fill-opacity', activeBasemap === 'satellite' ? 0.45 : 0.25);
            if (currentMarker) { currentMarker.remove(); currentMarker = null; }
            lastClickedCoords = null;
            document.getElementById('btn-isochrone').disabled = true;
            const resultDiv = document.getElementById('isochrone-result');
            const listUl = document.getElementById('list-wilayah');
            if (resultDiv) resultDiv.style.display = 'none';
            if (listUl) listUl.innerHTML = '';
        });
    }

    // 8. LOAD ICON & TAMBAH LAYER SIMBOL
    Promise.all([
        fetch('halte.png').then(r => r.blob()).then(blob => new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => { map.addImage('icon-halte', img); resolve(); };
            img.onerror = reject;
            img.src = URL.createObjectURL(blob);
        })),
        fetch('stasiun.png').then(r => r.blob()).then(blob => new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => { map.addImage('icon-stasiun', img); resolve(); };
            img.onerror = reject;
            img.src = URL.createObjectURL(blob);
        }))
    ]).then(() => {
        tambahLayerSimbol();
        hitungStatistik();
    }).catch(err => {
        console.error('Error load icon:', err);
    });

});

// ── STATISTIK ──
function hitungStatistik() {
    fetch('transportasi_tangsel.geojson').then(r => r.json()).then(data => {
        const halte = data.features.filter(f => f.properties.TIPE_2 === 'HALTE').length;
        
        // Filter duplikat stasiun berdasarkan koordinat
        const stasiunUnik = new Set(
            data.features
                .filter(f => f.properties.TIPE_2 === 'STASIUN')
                .map(f => f.geometry.coordinates.toString())
        ).size;

        fetch('kelurahan_scored.geojson')
            .then(r => r.json())
            .then(scored => {
                const terlayani = scored.features.filter(
                    f => f.properties.SKOR_AKHIR === 'Tinggi' || f.properties.SKOR_AKHIR === 'Sedang'
                ).length;
                document.getElementById('stat-halte').textContent = halte;
                document.getElementById('stat-stasiun').textContent = stasiunUnik;
                document.getElementById('stat-kecamatan').textContent = terlayani;
            });
    });
}

// ── FUNGSI SKORING ──
function hitungSkoringWilayah() {
    fetch('kelurahan_scored.geojson')
        .then(r => r.json())
        .then(data => {
            // Update warna peta
            map.setPaintProperty('kelurahan-layer', 'fill-color', [
                'match', ['get', 'SKOR_AKHIR'],
                'Tinggi', '#27ae60',
                'Sedang', '#f39c12',
                'Rendah', '#e74c3c',
                '#888888'
            ]);
            map.setPaintProperty('kelurahan-layer', 'fill-opacity', 0.7);

            // Tampilkan tabel
            tampilkanTabelSkoring(data);
            document.getElementById('btn-reset-skoring').style.display = 'block';
            isSkoringActive = true;
        });
}

// ── TABEL SKORING ──
function tampilkanTabelSkoring(data) {
    skoringData = data;
    const rows = data.features
        .map(f => ({
            nama: f.properties.DESA,
            kecamatan: f.properties.KECAMATAN || '-',
            jumlahHalte: f.properties.JUMLAH_HALTE,
            jumlahStasiun: f.properties.JUMLAH_STASIUN,
            namaJalur: f.properties.NAMA_JALUR || '-',
            skorJalur: f.properties.SKOR_JALUR,
            skorStasiun: f.properties.SKOR_STASIUN,
            skorTotal: f.properties.SKOR_TOTAL,
            skorAkhir: f.properties.SKOR_AKHIR
        }))
        .sort((a, b) => b.skorTotal - a.skorTotal);

    const tinggi = rows.filter(r => r.skorAkhir === 'Tinggi').length;
    const sedang = rows.filter(r => r.skorAkhir === 'Sedang').length;
    const rendah = rows.filter(r => r.skorAkhir === 'Rendah').length;
    const warna = { 'Tinggi': '#27ae60', 'Sedang': '#f39c12', 'Rendah': '#e74c3c' };

    const resultDiv = document.getElementById('skoring-result');
    if (resultDiv) {
        resultDiv.innerHTML = `
            <h4>Hasil Skoring Aksesibilitas</h4>
            <div style="display:flex; gap:8px; margin-bottom:12px;">
                <div style="flex:1; background:#eafaf1; border:1px solid #a9dfbf; border-radius:8px; padding:8px; text-align:center;">
                    <div style="font-size:20px; font-weight:700; color:#27ae60;">${tinggi}</div>
                    <div style="font-size:10px; color:#666;">Tinggi</div>
                </div>
                <div style="flex:1; background:#fef9e7; border:1px solid #f9e79f; border-radius:8px; padding:8px; text-align:center;">
                    <div style="font-size:20px; font-weight:700; color:#f39c12;">${sedang}</div>
                    <div style="font-size:10px; color:#666;">Sedang</div>
                </div>
                <div style="flex:1; background:#fdf2f2; border:1px solid #f5c6c6; border-radius:8px; padding:8px; text-align:center;">
                    <div style="font-size:20px; font-weight:700; color:#e74c3c;">${rendah}</div>
                    <div style="font-size:10px; color:#666;">Rendah</div>
                </div>
            </div>

            <!-- Tabel utama: Kelurahan, Kecamatan, Kategori -->
            <div style="max-height:400px; overflow-y:auto; border-radius:8px; border:1px solid #eee;">
                <table style="width:100%; font-size:10px; border-collapse:collapse; table-layout:fixed;">
                    <thead>
                        <tr style="background:#f5f5f5; position:sticky; top:0;">
                            <th style="padding:6px 8px; text-align:left;">Kelurahan</th>
                            <th style="padding:6px 8px; text-align:left;">Kecamatan</th>
                            <th style="padding:6px 8px; text-align:center;">Kategori</th>
                            <th style="padding:6px 8px; text-align:center;">Detail</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rows.map((r, i) => `
                            <tr style="border-bottom:1px solid #f0f0f0;" id="row-${i}">
                                <td style="padding:5px 8px;">${r.nama}</td>
                                <td style="padding:5px 8px; color:#666;">${r.kecamatan}</td>
                                <td style="padding:5px 8px; text-align:center;">
                                    <span style="background:${warna[r.skorAkhir]}; color:white; padding:2px 10px; border-radius:10px; font-size:10px;">
                                        ${r.skorAkhir}
                                    </span>
                                </td>
                                <td style="padding:5px 8px; text-align:center;">
                                    <button onclick="toggleDetail(${i})" 
                                        style="background:#185FA5; color:white; border:none; border-radius:6px; padding:3px 8px; font-size:10px; cursor:pointer;">
                                        Detail
                                    </button>
                                </td>
                            </tr>
                            <!-- Baris detail (tersembunyi) -->
                            <tr id="detail-${i}" style="display:none; background:#f8faff;">
                                <td colspan="4" style="padding:10px 16px;">
                                    <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; font-size:11px;">
                                        <div>Halte: <strong>${r.jumlahHalte} halte</strong></div>
                                        <div>Stasiun: <strong>${r.jumlahStasiun} stasiun</strong></div>
                                        <div style="grid-column: span 2;">
                                            Jalur Transportasi Publik:
                                            <ul style="margin-top:4px; padding-left:16px; font-size:11px; color:#444; line-height:1.8;">
                                                ${r.namaJalur === '-' ? '<li>-</li>' : r.namaJalur.split(', ').map(j => `<li>${j}</li>`).join('')}
                                            </ul>
                                        </div>                                
                                    </div>
                                    <div style="margin-top:6px; font-size:11px; color:#555;">
                                    </div>
                                </td>
                            </tr>`).join('')}
                    </tbody>
                </table>
            </div>`;
        resultDiv.style.display = 'block';
    }
}

// Toggle tampilan detail
function toggleDetail(i) {
    const detail = document.getElementById(`detail-${i}`);
    const btn = document.querySelector(`#row-${i} button`);
    if (detail.style.display === 'none') {
        detail.style.display = 'table-row';
        btn.textContent = 'Tutup';
        btn.style.background = '#888';

        // Zoom ke kelurahan
        if (skoringData) {
            const rows = skoringData.features
                .map(f => f.properties.DESA)
                .sort((a, b) => skoringData.features.find(f => f.properties.DESA === b).properties.SKOR_TOTAL 
                              - skoringData.features.find(f => f.properties.DESA === a).properties.SKOR_TOTAL);
            const nama = rows[i];
            const feature = skoringData.features.find(f => f.properties.DESA === nama);
            if (feature) {
                const bounds = new maplibregl.LngLatBounds();
                const coords = feature.geometry.type === 'Polygon'
                    ? feature.geometry.coordinates[0]
                    : feature.geometry.coordinates.flat(2);
                coords.forEach(c => bounds.extend(c));
                map.fitBounds(bounds, { padding: 120, duration: 800 });

                // Ubah warna (Highlight)
                map.setPaintProperty('kelurahan-layer', 'fill-color', [
                    'match', ['get', 'DESA'],
                    nama, '#FFD700',
                    '#aaaaaa'
                ]);
                map.setPaintProperty('kelurahan-layer', 'fill-opacity', [
                    'match', ['get', 'DESA'],
                    nama, 0.85,
                    0.3
                ]);

                if (map.getLayer('kelurahan-glow')) map.removeLayer('kelurahan-glow');
                map.addLayer({
                    'id': 'kelurahan-glow',
                    'type': 'line',
                    'source': 'kelurahan',
                    'filter': ['==', ['get', 'DESA'], nama],
                    'paint': {
                        'line-color': '#FFD700',
                        'line-width': 12,
                        'line-opacity': 0.4,
                        'line-blur': 6
                    }
                });
            }
        }
    } else {
        if (map.getLayer('kelurahan-glow')) map.removeLayer('kelurahan-glow');

        detail.style.display = 'none';
        btn.textContent = 'Detail';
        btn.style.background = '#185FA5';

        if (isSkoringActive) {
            map.setPaintProperty('kelurahan-layer', 'fill-color', [
                'match', ['get', 'SKOR_AKHIR'],
                'Tinggi', '#27ae60',
                'Sedang', '#f39c12',
                'Rendah', '#e74c3c',
                '#888888'
            ]);
            map.setPaintProperty('kelurahan-layer', 'fill-opacity', 0.7);
        } else {
            map.setPaintProperty('kelurahan-layer', 'fill-color', ['match', ['get', 'KECAMATAN'],
                'PAMULANG',      '#e05c5c',
                'SERPONG UTARA', '#185FA5',
                'SERPONG',       '#2E80D8',
                'SETU',          '#0891b2',
                'PONDOK AREN',   '#f59e0b',
                'CIPUTAT TIMUR', '#7c3aed',
                'CIPUTAT',       '#059669',
                '#888888'
            ]);
            map.setPaintProperty('kelurahan-layer', 'fill-opacity', activeBasemap === 'satellite' ? 0.45 : 0.25);
        }
    }
}

// ── BASEMAP ──
const basemaps = {
    street:  'https://basemap.mapid.io/styles/street-2d-building/style.json?key=69fc7a41cc09c2a78b942a7e',
    dark:    'https://basemap.mapid.io/styles/dark/style.json?key=69fc7a41cc09c2a78b942a7e',
    satellite: 'https://basemap.mapid.io/styles/satellite/style.json?key=69fc7a41cc09c2a78b942a7e'
};

let isRebuilding = false;
let activeBasemap = 'street';
let isSkoringActive = false;
let skoringData = null;

function gantiBasemap(type, el) {
    document.querySelectorAll('.basemap-btn').forEach(b => b.classList.remove('active'));
    el.classList.add('active');
    activeBasemap = type;
    
    isRebuilding = false;

    map.setStyle(basemaps[type]);
    
    // Tunggu peta selesai dibuat
    map.once('styledata', () => {
        setTimeout(() => {
            if (isRebuilding) return;
            isRebuilding = true;
            
            if (map.getLayer('isochrone-layer')) map.removeLayer('isochrone-layer');
            if (map.getSource('isochrone-src')) map.removeSource('isochrone-src');

            map.addSource('transportasi-titik', { type: 'geojson', data: 'transportasi_tangsel.geojson' });
            map.addSource('kelurahan', { type: 'geojson', data: 'kelurahan_scored.geojson' });
            map.addSource('jalur-transportasi', { type: 'geojson', data: 'jalur_transportasi.geojson' });

            map.addLayer({
                'id': 'kelurahan-layer', 'type': 'fill', 'source': 'kelurahan',
                'paint': {
                    'fill-color': [
                        'match', ['get', 'KECAMATAN'],
                        'PAMULANG',      '#e05c5c',
                        'SERPONG UTARA', '#db7093',
                        'SERPONG',       '#7c3aed',
                        'SETU',          '#0891b2',
                        'PONDOK AREN',   '#f59e0b',
                        'CIPUTAT TIMUR', '#2E80D8',
                        'CIPUTAT',       '#059669',
                        '#888888'
                    ],
                    'fill-opacity': activeBasemap === 'satellite' ? 0.45 : 0.25,
                    'fill-outline-color': '#ffffff'
                }
            });

            map.addLayer({
                'id': 'kelurahan-outline',
                'type': 'line',
                'source': 'kelurahan',
                'paint': {
                    'line-color': '#ffffff',
                    'line-width': ['interpolate', ['linear'], ['zoom'],
                        10, 0.5,
                        13, 1.5,
                        15, 3
                    ],
                    'line-opacity': 0.6
                }
            });

            if (type === 'satellite') {
                map.setPaintProperty('kelurahan-layer', 'fill-opacity', 0.45);
            }

            // Terapkan ulang warna skoring jika sedang aktif
            if (isSkoringActive) {
                map.setPaintProperty('kelurahan-layer', 'fill-color', [
                    'match', ['get', 'SKOR_AKHIR'],
                    'Tinggi', '#27ae60',
                    'Sedang', '#f39c12',
                    'Rendah', '#e74c3c',
                    '#888888'
                ]);
                map.setPaintProperty('kelurahan-layer', 'fill-opacity', 0.7);
                if (!map.getLayer('kelurahan-label')) {
                    map.addLayer({
                        'id': 'kelurahan-label',
                        'type': 'symbol',
                        'source': 'kelurahan',
                        'layout': {
                            'text-field': ['get', 'DESA'],
                            'text-size': 10,
                            'text-font': ['Noto Sans Regular', 'Arial Unicode MS Regular'],
                            'text-anchor': 'center',
                            'text-max-width': 8
                        },
                        'paint': {
                            'text-color': '#1a2744',
                            'text-halo-color': 'rgba(255,255,255,0.8)',
                            'text-halo-width': 1.5
                        }
                    });
                }
            }

           map.addLayer({
                'id': 'jalur-train-layer', 'type': 'line', 'source': 'jalur-transportasi',
                'filter': ['==', ['get', 'route'], 'train'],
                'layout': { 'line-join': 'round', 'line-cap': 'round' },
                'paint': { 'line-color': '#e74c3c', 'line-width': 3, 'line-opacity': 0.9 }
            });
            map.addLayer({
                'id': 'jalur-bus-layer', 'type': 'line', 'source': 'jalur-transportasi',
                'filter': ['==', ['get', 'route'], 'bus'],
                'layout': { 'line-join': 'round', 'line-cap': 'round' },
                'paint': { 'line-color': '#3498db', 'line-width': 2, 'line-opacity': 0.8 }
            });
            
            map.addLayer({
                'id': 'jalur-highlight-layer',
                'type': 'line',
                'source': 'jalur-transportasi',
                'layout': { 'line-join': 'round', 'line-cap': 'round' },
                'paint': {
                    'line-color': '#f39c12',
                    'line-width': 8,
                    'line-opacity': 0,
                    'line-blur': 3
                },
                'filter': ['==', ['get', 'route'], '']
            });

            ['jalur-train-layer', 'jalur-bus-layer'].forEach(layerId => {
                map.on('mouseenter', layerId, () => {
                    map.getCanvas().style.cursor = 'pointer';
                });
                map.on('mouseleave', layerId, () => {
                    map.getCanvas().style.cursor = '';
                });
                map.on('click', layerId, (e) => {
                    const features = map.queryRenderedFeatures(e.point, {
                        layers: ['jalur-train-layer', 'jalur-bus-layer']
                    });
                    if (!features.length) return;
                    const namaJalur = [...new Set(features.map(f => f.properties.name).filter(Boolean))];
                    const tipeRoute = features[0].properties.route === 'train' ? '🚆 KRL' : '🚌 Bus';
                    const warna = features[0].properties.route === 'train' ? '#e74c3c' : '#3498db';
                    const content = `
                        <div style="font-family:'Segoe UI',sans-serif; min-width:200px; max-width:260px; overflow:hidden; border-radius:10px;">
                            <div style="background:${warna}; padding:12px 16px; display:flex; align-items:center; gap:8px;">
                                <span style="font-size:20px;">${features[0].properties.route === 'train' ? '🚆' : '🚌'}</span>
                                <div>
                                    <div style="color:white; font-weight:700; font-size:13px;">Jalur Transportasi</div>
                                    <div style="color:rgba(255,255,255,0.8); font-size:11px;">${features[0].properties.route === 'train' ? 'KRL Commuter Line' : 'Layanan Bus'}</div>
                                </div>
                            </div>
                            <div style="padding:14px 16px; background:white;">
                                <div style="font-size:11px; font-weight:700; color:#999; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:8px;">Rute yang Melewati</div>
                                ${namaJalur.map(n => `
                                    <div style="display:flex; align-items:flex-start; gap:6px; margin-bottom:6px;">
                                        <div style="width:8px; height:8px; border-radius:50%; background:${warna}; margin-top:3px; flex-shrink:0;"></div>
                                        <span style="font-size:12px; color:#333; line-height:1.5;">${n}</span>
                                    </div>`).join('')}
                            </div>
                        </div>`;
                    new maplibregl.Popup({ closeButton: true, closeOnClick: true })
                        .setLngLat(e.lngLat)
                        .setHTML(content)
                        .addTo(map);
                });
            });


            Promise.all([
                fetch('halte.png').then(r=>r.blob()).then(blob=>new Promise((res,rej)=>{
                    const img=new Image();
                    img.onload = () => { 
                        if (!map.hasImage('icon-halte')) map.addImage('icon-halte', img); 
                        res(); 
                    };
                    img.onerror=rej;
                    img.src=URL.createObjectURL(blob);
                })),
                fetch('stasiun.png').then(r=>r.blob()).then(blob=>new Promise((res,rej)=>{
                    const img=new Image();
                    img.onload = () => { 
                        if (!map.hasImage('icon-stasiun')) map.addImage('icon-stasiun', img); 
                        res(); 
                    };
                    img.onerror=rej;
                    img.src=URL.createObjectURL(blob);
                }))
            ]).then(()=>{
                map.addLayer({
                    'id':'halte-layer','type':'symbol','source':'transportasi-titik',
                    'filter':['==',['get','TIPE_2'],'HALTE'],
                    'layout':{'icon-image':'icon-halte','icon-size':0.05,'icon-allow-overlap':true}
                });
                map.addLayer({
                    'id':'stasiun-layer','type':'symbol','source':'transportasi-titik',
                    'filter':['==',['get','TIPE_2'],'STASIUN'],
                    'layout':{'icon-image':'icon-stasiun','icon-size':0.05,'icon-allow-overlap':true}
                });

                // Terapkan status checkbox
                const checks = {
                    'halte-layer':       'toggle-halte',
                    'stasiun-layer':     'toggle-stasiun',
                    'kelurahan-layer':   'toggle-kelurahan',
                    'jalur-train-layer': 'toggle-train',
                    'jalur-bus-layer':   'toggle-bus'
                };
                Object.entries(checks).forEach(([layerId, checkId]) => {
                    const el = document.getElementById(checkId);
                    if (el && map.getLayer(layerId)) {
                        map.setLayoutProperty(layerId, 'visibility', el.checked ? 'visible' : 'none');
                    }
                });

                ['halte-layer','stasiun-layer'].forEach(layerId => {
                    map.on('mouseenter', layerId, (e) => {
                        map.getCanvas().style.cursor = 'pointer';
                        const props = e.features[0].properties;
                        const coords = e.features[0].geometry.coordinates.slice();
                        popup.setLngLat(coords).setHTML(`
                            <div style="padding:5px;">
                                <strong style="color:#e67e22;">${props.NAMA || 'Titik Transportasi'}</strong><br>
                                <small>Kelurahan: ${props.DESA || '-'}</small><br>
                                <small>Kecamatan: ${props.KECAMATAN || '-'}</small>
                            </div>`).addTo(map);
                    });
                    map.on('mouseleave', layerId, () => {
                        map.getCanvas().style.cursor = '';
                        popup.remove();
                    });
                    map.on('click', layerId, (e) => {
                        lastClickedCoords = e.features[0].geometry.coordinates;
                        if (!currentMarker) {
                            currentMarker = new maplibregl.Marker({color:"#32aedfff"})
                                .setLngLat(lastClickedCoords).addTo(map);
                        } else {
                            currentMarker.setLngLat(lastClickedCoords);
                        }
                    });
                });

                // Terapkan ulang warna skoring jika sedang aktif
                if (isSkoringActive) {
                    map.setPaintProperty('kelurahan-layer', 'fill-color', [
                        'match', ['get', 'SKOR_AKHIR'],
                        'Tinggi', '#27ae60',
                        'Sedang', '#f39c12',
                        'Rendah', '#e74c3c',
                        '#888888'
                    ]);
                    map.setPaintProperty('kelurahan-layer', 'fill-opacity', 0.7);
                }
            }).catch(err => {
                console.error('Error load icon:', err);
            });
        }, 100); 
    });
}
