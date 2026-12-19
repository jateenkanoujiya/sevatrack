'use client';
import {useEffect, useRef, useState} from 'react';
import {MapPin, LocateFixed, RefreshCw} from 'lucide-react';
import {authError, GOOGLE_MAPS_AUTH_ERROR, loadGoogleMaps} from './google-maps-loader';
import {createGoogleEventMap, validVenuePoint, type GoogleEventMap, type VenuePoint} from './google-event-map';

export function EventLocationPicker({initial}: {initial: Partial<VenuePoint> & {radius?: number}}) {
  return <VenuePicker key={`${initial.lat ?? ''}:${initial.lng ?? ''}:${initial.radius ?? ''}`} initial={initial}/>;
}
function VenuePicker({initial}: {initial: Partial<VenuePoint> & {radius?: number}}) {
  const [point, setPoint] = useState<VenuePoint | null>(() => validVenuePoint(initial) ? {lat: initial.lat, lng: initial.lng} : null);
  const [radius, setRadius] = useState(String(initial.radius ?? 250));
  const [ready, setReady] = useState(false), [error, setError] = useState(''), [searchState, setSearchState] = useState('');
  const [attempt, setAttempt] = useState(0), [locating, setLocating] = useState(false);
  const container = useRef<HTMLDivElement>(null), search = useRef<HTMLDivElement>(null), map = useRef<GoogleEventMap | null>(null);
  const current = useRef({point, radius});
  useEffect(() => {current.current = {point, radius}; map.current?.setRadius(Number(radius));}, [point, radius]);
  useEffect(() => {
    let active = true, blocked = false;
    const mapContainer = container.current!, searchContainer = search.current!;
    const onAuthError = () => {if (active) {blocked = true; setError(authError); setReady(false); map.current?.dispose(); map.current = null;}};
    window.addEventListener(GOOGLE_MAPS_AUTH_ERROR, onAuthError);
    loadGoogleMaps().then(async maps => {
      if (!active) return;
      // Build into detached containers so an obsolete async load cannot overwrite a retry.
      const canvas = document.createElement('div'), input = document.createElement('div');
      canvas.style.height = '100%';
      const instance = await createGoogleEventMap({maps, container: canvas, search: input, initial: current.current.point, radius: Number(current.current.radius),
        onChoose: p => {if (active) setPoint({lat: Number(p.lat.toFixed(7)), lng: Number(p.lng.toFixed(7))});},
        onSearchState: message => {if (active) setSearchState(message);},
      });
      if (!active || blocked) {instance.dispose(); return;}
      mapContainer.replaceChildren(canvas); searchContainer.replaceChildren(input);
      map.current = instance; setReady(true);
      // fitBounds needs a visible container; initial data is retained when editing.
      instance.setRadius(Number(current.current.radius));
      if (current.current.point) {instance.update(current.current.point); instance.fit();}
    }).catch(() => {if (active) setError('Google Maps could not load. Check your connection, or ask the platform owner to check the map setup.');});
    return () => {active = false; window.removeEventListener(GOOGLE_MAPS_AUTH_ERROR, onAuthError); map.current?.dispose(); map.current = null; searchContainer.replaceChildren();};
  }, [attempt]);
  const locate = () => {
    if (!navigator.geolocation) {setError('Location is unavailable on this device. Search for a venue or select it on the map.'); return;}
    setLocating(true); setError('');
    const instance = map.current;
    navigator.geolocation.getCurrentPosition(position => {
      if (!instance || map.current !== instance) return;
      instance.locate({lat: position.coords.latitude, lng: position.coords.longitude}); setLocating(false);
    }, cause => {
      if (!instance || map.current !== instance) return;
      setLocating(false); setError(cause.code === 1 ? 'Location permission denied. Search for your venue or select it on the map.' : 'Could not find your location. Try again outdoors, or search for your venue.');
    }, {enableHighAccuracy: true, timeout: 15000, maximumAge: 0});
  };
  const retry = () => {setReady(false); setError(''); setSearchState(''); setLocating(false); setAttempt(n => n + 1);};
  return <fieldset className="event-location-picker">
    <legend><MapPin size={17}/>Event location on Google Maps <span aria-hidden="true">*</span></legend>
    <p className="help-note" id="event-map-help">Search for your venue, click the map or drag the pin. The green circle shows where students can verify attendance.</p>
    <div className="google-venue-search" ref={search} aria-label="Venue search" onKeyDown={event => {if (event.key === 'Enter') event.preventDefault();}}/>
    {searchState && <p role="status" className="help-note">{searchState}</p>}
    <div className="event-map-tools">
      <button type="button" className="btn small" disabled={!ready || locating} onClick={locate}><LocateFixed size={16}/>{locating ? 'Finding location…' : 'Use my current location'}</button>
      <button type="button" className="btn small" disabled={!ready} onClick={() => map.current?.selectCentre()}>Select map centre</button>
      <button type="button" className="btn small" disabled={!ready || !point} onClick={() => map.current?.fit()}>Show attendance area</button>
    </div>
    <div className="gps-map-shell"><div ref={container} className="attendance-map event-picker-map google-event-map" role="region" aria-label="Google Maps event venue picker" aria-describedby="event-map-help"/>
      {!ready && <div className="gps-map-loading" role="status">{error ? 'Event map unavailable' : 'Loading Google Maps…'}</div>}
    </div>
    {error && <div role="alert" className="info-strip">{error}{!ready && <button type="button" className="btn small" onClick={retry}><RefreshCw size={14}/>Retry map</button>}</div>}
    <p className={'event-pin-status ' + (point ? 'selected' : '')} role="status">{point ? `Location selected: ${point.lat.toFixed(6)}, ${point.lng.toFixed(6)}. You can adjust the pin.` : 'No location selected. Choose a venue before saving.'}</p>
    <input type="hidden" name="lat" value={point?.lat ?? ''}/><input type="hidden" name="lng" value={point?.lng ?? ''}/>
    <label className="field">Attendance radius (metres)<input name="radius" type="number" min={10} max={10000} step={1} required value={radius} onChange={event => setRadius(event.target.value)}/><small>Students must be inside this circle with sufficient GPS accuracy.</small></label>
    <details className="gps-details"><summary>Keyboard controls &amp; privacy</summary><p>Search with the keyboard and select a suggestion. On the map, use arrow keys to move and +/− to zoom, then choose “Select map centre”. To move a focused pin, press Alt + Enter (Option + Enter on Mac), use arrow keys, and press Enter to confirm or Escape to cancel.</p><p>Google receives your search terms, IP address and viewed map area. Your device location is requested only when you choose “Use my current location”.</p></details>
  </fieldset>;
}
