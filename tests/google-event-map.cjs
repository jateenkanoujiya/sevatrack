const fs = require('node:fs'), vm = require('node:vm'), ts = require('typescript'), assert = require('node:assert/strict');
const compile = path => ts.transpileModule(fs.readFileSync(path, 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText;
const out = {};
vm.runInNewContext(compile('app/google-event-map.ts'), {exports: out, require: () => ({googleMapsMapId: 'test-map'}), Number, Math});
const instances = {};
class Events {
  constructor() {this.events = new Map();}
  addListener(name, callback) {this.events.set(name, callback); return {remove: () => this.events.delete(name)};}
  addEventListener(name, callback) {this.events.set(name, callback);}
  removeEventListener(name) {this.events.delete(name);}
  emit(name, value) {return this.events.get(name)?.(value);}
}
class FakeMap extends Events {
  constructor(container, options) {super(); Object.assign(instances, {map:this}); this.options = options; this.centre = options.center;}
  getCenter() {return {toJSON: () => this.centre};}
  fitBounds(bounds, padding) {this.fitted = {bounds, padding};}
  getBounds() {return {north: 21, south: 19, east: 75, west: 73};}
}
class FakeMarker extends Events {constructor(options) {super(); Object.assign(this, options); Object.assign(instances, {marker:this});}}
class FakeCircle {
  constructor(options) {Object.assign(this, options); Object.assign(instances, {circle:this});}
  setCenter(p) {this.center = p;}
  setRadius(r) {this.radius = r;}
  setVisible(v) {this.visible = v;}
  getBounds() {return this.center ? {center: this.center, radius: this.radius} : null;}
  setMap(m) {this.map = m;}
}
class FakeSearch extends Events {constructor() {super(); Object.assign(instances, {search:this}); this.attrs = {};}
  setAttribute(k,v) {this.attrs[k]=v;}
  remove() {this.removed=true;}
}
const maps = {importLibrary: async name => ({maps:{Map:FakeMap,Circle:FakeCircle},marker:{AdvancedMarkerElement:FakeMarker},places:{PlaceAutocompleteElement:FakeSearch}}[name]),event:{clearInstanceListeners: x => x.events.clear()}};
(async () => {
 const points = [], messages = [], container = {replaceChildren(){this.cleared=true;}}, searchRoot = {append(){}};
 const api = await out.createGoogleEventMap({maps, container, search:searchRoot, initial:{lat:0,lng:0}, radius:250, onChoose:p=>points.push(p), onSearchState:m=>messages.push(m)});
 const {map, marker, circle, search} = instances;
 assert.equal(marker.position.lat,0); assert.equal(circle.visible,true); assert.equal(map.options.keyboardShortcuts,true); assert.equal(marker.gmpDraggable,true);
 map.emit('click',{latLng:{toJSON:()=>({lat:19,lng:73})}}); assert.equal(points.at(-1).lat,19); assert.equal(circle.center.lng,73);
 marker.position={lat:20,lng:74}; marker.emit('gmp-dragend'); assert.equal(points.at(-1).lat,20);
 api.setRadius(500); assert.equal(circle.radius,500); api.fit(); assert.equal(map.fitted.bounds.radius,500);
 map.centre={lat:21,lng:75}; api.selectCentre(); assert.equal(points.at(-1).lat,21);
 let finish;
 const stale = search.emit('gmp-select',{placePrediction:{toPlace:()=>({fetchFields:()=>new Promise(r=>finish=r),location:{toJSON:()=>({lat:1,lng:2})}})}});
 api.locate({lat:22,lng:76}); finish(); await stale; assert.equal(points.at(-1).lat,22, 'stale search must not move a newer selection');
 await search.emit('gmp-select',{placePrediction:{toPlace:()=>({fetchFields:async()=>{},location:{toJSON:()=>({lat:23,lng:77})}})}});
 assert.equal(points.at(-1).lat,23); assert.equal(map.fitted.bounds.center.lat,23);
 await search.emit('gmp-select',{placePrediction:{toPlace:()=>({fetchFields:async()=>{throw Error('denied');}})}});
 assert.match(messages.at(-1),/Could not find/); assert.equal(points.at(-1).lat,23);
 search.emit('gmp-error'); assert.match(messages.at(-1),/search is unavailable/);
 map.emit('idle'); assert.equal(search.locationBias.north,21);
 const before = points.length;
 const afterUnmount = search.emit('gmp-select',{placePrediction:{toPlace:()=>({fetchFields:()=>new Promise(r=>finish=r),location:{toJSON:()=>({lat:2,lng:3})}})}});
 api.dispose(); finish(); await afterUnmount;
 assert.equal(points.length,before); assert.equal(map.events.size,0); assert.equal(marker.events.size,0); assert.equal(search.events.size,0); assert.equal(marker.map,null); assert.equal(circle.map,null); assert.equal(container.cleared,true);
 assert.equal(out.validVenuePoint({lat:NaN,lng:0}),false); assert.equal(out.validVenuePoint({lat:0,lng:181}),false); assert.equal(out.venueRadius(Infinity),250);
 console.log('Google venue picker: saved coordinates, click, drag, keyboard centre, radius, search, stale response, errors and disposal passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
