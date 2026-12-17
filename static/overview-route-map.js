(() => {
    const palette = ['#235abc', '#bd4520', '#157a55', '#8e3aa4', '#956700', '#007d87', '#c32f72', '#516d24', '#6048ce', '#a04717'];
    const legend = document.getElementById('legend');
    const subtitle = document.getElementById('subtitle');
    const mapContainer = document.getElementById('map');

    function element(tag, text, className = '') {
        const node = document.createElement(tag);
        node.className = className;
        node.textContent = text;
        return node;
    }

    async function readMapData(url) {
        const response = await fetch(url, { cache: 'no-store' });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || response.redirected) {
            throw new Error(data.error || 'Kartendaten konnten nicht geladen werden.');
        }
        return data;
    }

    function addRoute(route, group, color, layers) {
        const label = () => element('span', [group.name, route.street, route.section].filter(Boolean).join(' · '));
        const hasSection = route.sectionLine?.length >= 2;
        const lines = hasSection ? [route.sectionLine] : route.lines || [];
        for (const line of lines) {
            if (line.length < 2) continue;
            L.polyline(line, {
                color,
                weight: 7,
                opacity: .94,
                dashArray: route.section && !hasSection ? '9 7' : null,
                lineCap: 'butt',
            }).bindTooltip(label()).addTo(layers);
        }
        if (!lines.length && route.center) {
            L.circleMarker([route.center.lat, route.center.lon], {
                color, radius: 6, fillOpacity: .8,
            }).bindTooltip(label()).addTo(layers);
        }

        const text = route.section ? `${route.street} · ${route.section}` : route.street;
        const lineStatus = hasSection ? '' :
            !lines.length ? (route.center ? ' · Kartenpunkt' : ' · keine Kartenposition') :
            route.section ? ' · Teilstück nicht genau verortet' : '';
        return element('li', text + lineStatus);
    }

    async function init() {
        const data = await readMapData('/api/overview-route-map');
        if (!window.L) throw new Error('Die Kartenbibliothek konnte nicht geladen werden.');
        const groups = data.groups.sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true }));
        const place = [data.postcode, data.city].filter(Boolean).join(' ');
        mapContainer.replaceChildren();
        const map = L.map(mapContainer).setView([48.34, 7.87], 13);
        L.tileLayer('/api/map/tiles/{z}/{x}/{y}.png', {
            maxZoom: 19, attribution: '© OpenStreetMap-Mitwirkende',
        }).addTo(map);
        legend.replaceChildren();
        if (!groups.length) {
            subtitle.textContent = place || 'Straßenkarte';
            legend.append(element('p', 'Es sind noch keine Straßen zugeordnet.', 'loading'));
            return;
        }

        const groupLayers = groups.map((group, index) => {
            const color = palette[index] ?? `hsl(${(index * 137.508) % 360} 70% 38%)`;
            const layers = L.featureGroup().addTo(map);
            const card = element('div', '', 'route-item');
            const heading = element('label', '', 'overview-group-name');
            const toggle = document.createElement('input');
            toggle.type = 'checkbox';
            toggle.checked = true;
            toggle.addEventListener('change', () => {
                if (toggle.checked) layers.addTo(map);
                else layers.remove();
            });
            const swatch = element('span', '', 'swatch');
            swatch.style.backgroundColor = color;
            heading.append(toggle, swatch, document.createTextNode(group.name));
            const list = element('ul', '', 'overview-route-list');
            const status = element('p', 'Straßen werden geladen …', 'route-status');
            card.append(heading, list, status);
            legend.append(card);
            return { group, color, layers, list, status };
        });

        function fitRoutes() {
            const bounds = L.latLngBounds([]);
            for (const { layers } of groupLayers) {
                if (map.hasLayer(layers)) bounds.extend(layers.getBounds());
            }
            if (bounds.isValid()) map.fitBounds(bounds, { padding: [20, 20], maxZoom: 17 });
        }

        let failedGroups = 0;
        for (const [index, { group, color, layers, list, status }] of groupLayers.entries()) {
            subtitle.textContent = `Lade Gruppe ${index + 1} von ${groups.length} …`;
            let offset = 0;
            try {
                do {
                    const result = await readMapData(`/api/group-route-map/${encodeURIComponent(group.id)}?offset=${offset}`);
                    for (const route of result.routes) list.append(addRoute(route, group, color, layers));
                    fitRoutes();
                    offset = result.nextOffset;
                } while (offset !== null);
                if (list.childElementCount) status.remove();
                else status.textContent = 'Keine gültigen Straßenzuordnungen gefunden.';
            } catch (error) {
                failedGroups += 1;
                status.textContent = error.message;
            }
        }
        subtitle.textContent = [
            place,
            `${groups.length} ${groups.length === 1 ? 'Gruppe' : 'Gruppen'}`,
            failedGroups ? `${failedGroups} mit Ladefehler` : '',
        ].filter(Boolean).join(' · ');
    }

    init().catch(error => {
        subtitle.textContent = 'Karte konnte nicht geladen werden.';
        legend.replaceChildren(element('p', error.message, 'loading'));
        mapContainer.replaceChildren();
    });
})();
