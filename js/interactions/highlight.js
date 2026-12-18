import Feature from 'ol/Feature';
import Stroke from 'ol/style/Stroke';
import Style from 'ol/style/Style';
import VectorLayer from 'ol/layer/Vector';
import VectorSource from 'ol/source/Vector';
import { createEmpty, extend, isEmpty } from 'ol/extent';
import { SHOW_GRENZNAH } from '../layer/grenznah.js';

/**
 * Highlight a protected area via URL parameter, e.g. ?highlight=Schatthalde_Wannenkopf
 * Spaces in the name are written as underscores, case does not matter.
 * Without lon/lat in the URL the map zooms to the highlighted area.
 */
export const HIGHLIGHT_PARAM = 'highlight';

// "Schatthalde Wannenkopf", "schatthalde_wannenkopf", "SCHATTHALDE__Wannenkopf " -> "schatthalde_wannenkopf"
const normalize = (name) =>
    String(name).normalize('NFC').trim().toLowerCase().replace(/[\s_]+/g, '_');

const highlightStyle = [
    // white halo so the outline stays visible on every fill colour and basemap
    new Style({ stroke: new Stroke({ color: 'white', width: 7 }) }),
    new Style({ stroke: new Stroke({ color: '#0057b8', width: 3.5 }) }),
];

const highlight = (map, overlayGroup) => {
    const params = new URLSearchParams(window.location.search);
    const wanted = params.get(HIGHLIGHT_PARAM);
    if (!wanted) return;
    const target = normalize(wanted);
    const zoomToMatch = !(params.has('lon') && params.has('lat'));

    const highlightSource = new VectorSource();
    map.addLayer(new VectorLayer({
        source: highlightSource,
        style: highlightStyle,
        zIndex: 10,
    }));

    const vectorLayers = overlayGroup.getLayers().getArray()
        .filter(layer => layer.getSource() instanceof VectorSource && layer.get('title') !== 'Oberallgäu');

    let pending = vectorLayers.length;
    const extent = createEmpty();

    const search = (layer) => {
        layer.getSource().getFeatures().forEach(feature => {
            const name = feature.get('Name') || feature.get('name');
            if (!name || normalize(name) !== target) return;
            if (!SHOW_GRENZNAH && feature.get('grenznah')) return;
            // copy only the geometry: the popup keeps using the original feature underneath
            const copy = new Feature(feature.getGeometry().clone());
            highlightSource.addFeature(copy);
            extend(extent, copy.getGeometry().getExtent());
            // hide the highlight together with its layer in the layer switcher
            layer.on('change:visible', () => copy.setStyle(layer.getVisible() ? undefined : new Style()));
        });
        pending -= 1;
        if (pending > 0) return;
        if (isEmpty(extent)) {
            console.warn(`highlight: kein Schutzgebiet mit dem Namen "${wanted}" gefunden`);
        } else if (zoomToMatch) {
            map.getView().fit(extent, { padding: [60, 60, 60, 60], maxZoom: 15, duration: 500 });
        }
    };

    vectorLayers.forEach(layer => {
        const source = layer.getSource();
        if (source.getState() === 'ready' && source.getFeatures().length) {
            search(layer);
        } else {
            source.once(['featuresloadend', 'featuresloaderror'], () => search(layer));
        }
    });
};

export default highlight;
