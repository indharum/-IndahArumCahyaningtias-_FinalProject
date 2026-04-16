const orsKey = 'eyJvcmciOiI1YjNjZTM1OTc4NTExMTAwMDFjZjYyNDgiLCJpZCI6IjcxODQwM2QxZjM1MDQyNzFiNTY4MDgwNjIzY2ExN2ZiIiwiaCI6Im11cm11cjY0In0='; 

let lastClickedCoords = null;
let currentMarker = null;
const popup = new maplibregl.Popup({
    closeButton: false,
    closeOnClick: false
});

const map = new maplibregl.Map({
    container: 'map',
    style: 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json',
    center: [106.711, -6.300],
    zoom: 11
});

map.on('load', () => {
    // 1. DATA SOURCES
    map.addSource('transportasi-titik', { type: 'geojson', data: 'transportasi_tangsel.geojson' });
    map.addSource('kelurahan', { type: 'geojson', data: 'kelurahan_tangsel.geojson' });
    map.addSource('buffer-source', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });

    // 2. LAYERS
    map.addLayer({
        'id': 'kelurahan-layer',
        'type': 'fill',
        'source': 'kelurahan',
        'paint': { 
            'fill-color': [
                'match',
                ['get', 'KECAMATAN'],
                'PAMULANG', '#e6194b',
                'SERPONG UTARA', '#3cb44b',
                'SERPONG', '#ffe119',
                'SETU', '#4363d8',
                'PONDOK AREN', '#f58231',
                'CIPUTAT TIMUR', '#911eb4',
                'CIPUTAT', '#f032e6',
                'JOMBANG', '#fabebe',
                '#888888' 
            ],
            'fill-opacity': 0.2,
            'fill-outline-color': '#ffffff'
        }
    });

    map.addLayer({
        'id': 'transportasi-heatmap',
        'type': 'heatmap',
        'source': 'transportasi-titik',
        'maxzoom': 22,
        'paint': {
            // Intensitas heatmap
            'heatmap-weight': 1,
            // Intensitas heatmap meningkat seiring bertambahnya zoom
            'heatmap-intensity': [
                'interpolate',
                ['linear'],
                ['zoom'],
                0, 1,
                15, 3
            ],
            // Warna Heatmap (Biru -> Hijau -> Kuning -> Merah)
            'heatmap-color': [
                'interpolate',
                ['linear'],
                ['heatmap-density'],
                0, 'rgba(0, 0, 255, 0)',
                0.2, 'rgb(0, 255, 255)',
                0.4, 'rgb(0, 255, 0)',
                0.6, 'rgb(255, 255, 0)',
                1, 'rgb(255, 0, 0)'
            ],
            // Radius heatmap menyesuaikan zoom
            'heatmap-radius': [
                'interpolate',
                ['linear'],
                ['zoom'],
                0, 2,
                10, 25,
                18, 50
            ],
            // Transparansi heatmap
            'heatmap-opacity': [
                'interpolate',
                ['linear'],
                ['zoom'],
                13, 1,
                15, 0.5
            ], 
        }
    });

    map.addLayer({
        'id': 'buffer-layer',
        'type': 'fill',
        'source': 'buffer-source',
        'paint': { 'fill-color': '#2ecc71', 'fill-opacity': 0.3 }
    });

    map.addLayer({
        'id': 'transportasi-layer',
        'type': 'circle',
        'source': 'transportasi-titik',
        'paint': {
            'circle-radius': 5,
            'circle-color': '#e67e22',
            'circle-stroke-width': 2,
            'circle-stroke-color': '#ffffffff'
        }
    });

    // 3. INTERAKSI MOUSE (Kursor & Popup)
    map.on('mouseenter', 'transportasi-layer', (e) => {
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

    map.on('mouseleave', 'transportasi-layer', () => {
        map.getCanvas().style.cursor = '';
        popup.remove();
    });

    // 4. KLIK TITIK UNTUK ANALISIS
    map.on('click', 'transportasi-layer', (e) => {
        lastClickedCoords = e.features[0].geometry.coordinates;
        if (!currentMarker) {
            currentMarker = new maplibregl.Marker({color: "#32aedfff"}).setLngLat(lastClickedCoords).addTo(map);
        } else {
            currentMarker.setLngLat(lastClickedCoords);
        }
    });

    // 5. TOMBOL UPDATE ISOCHRONE & ANALISIS WILAYAH
    const btnIsochrone = document.getElementById('btn-isochrone');
    if (btnIsochrone) {
        btnIsochrone.addEventListener('click', () => {
            if (!lastClickedCoords) {
                alert("Klik pada salah satu titik transportasi terlebih dahulu!");
                return;
            }

            const mode = document.getElementById('isochrone-mode').value;
            const minutes = parseInt(document.getElementById('isochrone-time').value) || 15;
            const profile = (mode === 'walk') ? 'foot-walking' : 'driving-car';
            const url = `https://api.openrouteservice.org/v2/isochrones/${profile}`;

            const bodyData = { locations: [lastClickedCoords], range: [minutes * 60], range_type: "time" };

            fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': orsKey },
                body: JSON.stringify(bodyData)
            })
            .then(res => res.json())
            .then(data => {
                // Tampilkan Isochrone di Peta
                if (map.getSource('isochrone-src')) {
                    map.getSource('isochrone-src').setData(data);
                } else {
                    map.addSource('isochrone-src', { type: 'geojson', data: data });
                    map.addLayer({
                        'id': 'isochrone-layer',
                        'type': 'fill',
                        'source': 'isochrone-src',
                        'paint': { 
                            'fill-color': (mode === 'walk') ? '#3498db' : '#e74c3c', 
                            'fill-opacity': 0.5 
                        }
                    }, 'transportasi-layer');
                }

                // ANALISIS SPASIAL: MENENTUKAN WILAYAH TERJANGKAU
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
                        
                        // Tampilkan Wilayah Terjangkau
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

    // 6. SLIDER RADIUS (BUFFER)
    const slider = document.getElementById('radius-slider');
    if (slider) {
        slider.addEventListener('input', (e) => {
            const rad = e.target.value;
            document.getElementById('radius-val').innerText = rad;
            fetch('transportasi_tangsel.geojson').then(r => r.json()).then(data => {
                const buff = turf.buffer(data, rad/1000, {units: 'kilometers'});
                map.getSource('buffer-source').setData(buff);
            });
        });
    }

    // 7. TOGGLE LAYERS
    document.getElementById('toggle-transport').addEventListener('change', (e) => {
        map.setLayoutProperty('transportasi-layer', 'visibility', e.target.checked ? 'visible' : 'none');
    });
    document.getElementById('toggle-buffer').addEventListener('change', (e) => {
        map.setLayoutProperty('buffer-layer', 'visibility', e.target.checked ? 'visible' : 'none');
    });
    document.getElementById('toggle-heatmap').addEventListener('change', (e) => {
    map.setLayoutProperty('transportasi-heatmap', 'visibility', e.target.checked ? 'visible' : 'none');
    });

    // 8. LOGIKA RESET ISOCHRONE
    const btnReset = document.getElementById('btn-reset-isochrone');
    if (btnReset) {
        btnReset.addEventListener('click', () => {
            // 1. Hapus Isochrone
            if (map.getSource('isochrone-src')) {
                map.getSource('isochrone-src').setData({
                    "type": "FeatureCollection",
                    "features": []
                });
            }

            // 2. Hapus highlight kelurahan
            if (map.getLayer('kelurahan-highlight')) {
                map.setFilter('kelurahan-highlight', ['in', ['get', 'NAMOBJ'], '']);
            }
        
            // Kembalikan warna kelurahan
            map.setPaintProperty('kelurahan-layer', 'fill-color', '#888888');
            map.setPaintProperty('kelurahan-layer', 'fill-opacity', 0.1);

            // 3. Hapus marker posisi klik terakhir
            if (currentMarker) {
                currentMarker.remove();
                currentMarker = null;
            }
            lastClickedCoords = null;

            // 4. Sembunyikan dan bersihkan panel daftar wilayah
            const resultDiv = document.getElementById('isochrone-result');
            const listUl = document.getElementById('list-wilayah');
            if (resultDiv) resultDiv.style.display = 'none';
            if (listUl) listUl.innerHTML = '';

            console.log("Analisis Isochrone telah direset.");
        });
    }
});