'use client';
import {googleMapsMapId} from './google-maps-loader';
export type VenuePoint = {lat: number; lng: number};
export function validVenuePoint(point: Partial<VenuePoint>): point is VenuePoint {
  return Number.isFinite(point.lat) && Number.isFinite(point.lng) && Math.abs(point.lat!) <= 90 && Math.abs(point.lng!) <= 180;
}
export function venueRadius(value: number) {return Math.max(10, Math.min(10000, Number.isFinite(value) ? value : 250));}
type Options = {
  maps: typeof google.maps; container: HTMLDivElement; search: HTMLDivElement;
  initial: VenuePoint | null; radius: number;
  onChoose: (point: VenuePoint) => void; onSearchState: (message: string) => void;
};
export async function createGoogleEventMap(options: Options) {
  const {maps} = options;
  const [mapLibrary, markerLibrary, placesLibrary] = await Promise.all([
    maps.importLibrary('maps') as Promise<google.maps.MapsLibrary>,
    maps.importLibrary('marker') as Promise<google.maps.MarkerLibrary>,
    maps.importLibrary('places') as Promise<google.maps.PlacesLibrary>,
  ]);
  const map = new mapLibrary.Map(options.container, {
    mapId: googleMapsMapId, center: options.initial || {lat: 22.5, lng: 79}, zoom: options.initial ? 16 : 4,
    gestureHandling: 'cooperative', keyboardShortcuts: true, scrollwheel: false,
    mapTypeControl: true, streetViewControl: false, fullscreenControl: true, zoomControl: true,
    clickableIcons: false,
  });
  const marker = new markerLibrary.AdvancedMarkerElement({map, position: options.initial || undefined, gmpDraggable: true, title: 'Event venue. Drag to adjust, or press Alt + Enter then use arrow keys.'});
  const circle = new mapLibrary.Circle({map, center: options.initial || undefined, radius: venueRadius(options.radius), visible: !!options.initial, clickable: false, strokeColor: '#16835e', strokeWeight: 2, fillColor: '#16835e', fillOpacity: .12});
  const search = new placesLibrary.PlaceAutocompleteElement({requestedRegion: 'in'});
  search.setAttribute('placeholder', 'Search a venue, college or address');
  search.setAttribute('aria-label', 'Search event venue with Google Maps');
  options.search.append(search);
  let disposed = false, version = 0;
  const listeners: google.maps.MapsEventListener[] = [];
  const fit = () => {const bounds = circle.getBounds(); if (bounds) map.fitBounds(bounds, 40);};
  const update = (point: VenuePoint, radius?: number) => {
    if (disposed || !validVenuePoint(point)) return;
    marker.position = point; circle.setCenter(point); circle.setVisible(true);
    if (radius !== undefined) circle.setRadius(venueRadius(radius));
  };
  const choose = (point: VenuePoint, recenter = false) => {
    if (disposed || !validVenuePoint(point)) return;
    version++; options.onSearchState(''); update(point); options.onChoose(point);
    if (recenter) fit();
  };
  listeners.push(map.addListener('click', (event: google.maps.MapMouseEvent) => {if (event.latLng) choose(event.latLng.toJSON());}));
  const onDrag = () => {
    const position = marker.position;
    if (position) choose({lat: position.lat, lng: position.lng});
  };
  marker.addEventListener('gmp-dragend', onDrag);
  listeners.push(map.addListener('idle', () => {const bounds = map.getBounds(); if (bounds) search.locationBias = bounds;}));
  const onSelect = async (event: Event) => {
    const selected = event as google.maps.places.PlacePredictionSelectEvent;
    const request = ++version;
    options.onSearchState('Finding selected venue…');
    try {
      const place = selected.placePrediction.toPlace();
      await place.fetchFields({fields: ['location']});
      if (disposed || request !== version) return;
      if (!place.location) throw new Error('Missing location');
      choose(place.location.toJSON(), true);
    } catch {
      if (!disposed && request === version) options.onSearchState('Could not find that venue. Try another result or select a point on the map.');
    }
  };
  const onSearchError = () => {version++; options.onSearchState('Venue search is unavailable. You can still select a point on the map.');};
  search.addEventListener('gmp-select', onSelect);
  search.addEventListener('gmp-error', onSearchError);
  if (options.initial) fit();
  return {
    update,
    setRadius(radius: number) {circle.setRadius(venueRadius(radius));},
    fit,
    selectCentre() {const point = map.getCenter(); if (point) choose(point.toJSON());},
    locate(point: VenuePoint) {choose(point, true);},
    dispose() {
      disposed = true; version++;
      listeners.forEach(listener => listener.remove());
      search.removeEventListener('gmp-select', onSelect); search.removeEventListener('gmp-error', onSearchError); search.remove();
      marker.removeEventListener('gmp-dragend', onDrag); marker.map = null; circle.setMap(null); maps.event.clearInstanceListeners(map);
      options.container.replaceChildren();
    },
  };
}
export type GoogleEventMap = Awaited<ReturnType<typeof createGoogleEventMap>>;
