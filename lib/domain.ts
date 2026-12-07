import {AppError} from './errors';
export type EventGeofence={lat:number;lng:number;radius:number};
export type HoursRecord={status?:string;approved_hours?:unknown;effective_in?:string|null;effective_out?:string|null;event_hours?:unknown};
const object=(v:unknown):Record<string,unknown>|null=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:null;
const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v);
export function distance(lat:number,lng:number,toLat:number,toLng:number){const r=Math.PI/180;const a=Math.sin((toLat-lat)*r/2)**2+Math.cos(lat*r)*Math.cos(toLat*r)*Math.sin((toLng-lng)*r/2)**2;return Math.round(6371000*2*Math.atan2(Math.sqrt(a),Math.sqrt(Math.max(0,1-a))));}
export function geo(value:unknown,event:EventGeofence){const raw=object(value);if(!raw||raw.denied)return {status:'Faculty review required',denied:true,reason:typeof raw?.reason==='string'?raw.reason.slice(0,100):'Location unavailable',serverTime:new Date().toISOString()};const {lat,lng,accuracy}=raw;if(!finite(lat)||Math.abs(lat)>90||!finite(lng)||Math.abs(lng)>180||!finite(accuracy)||accuracy<0)throw new AppError('Invalid GPS coordinates');const d=distance(lat,lng,event.lat,event.lng);return {lat,lng,accuracy,distance:d,inside:d<=event.radius,status:accuracy>Math.max(50,event.radius/2)?'Poor GPS accuracy':d>event.radius?'Location outside event area':'Location verified',clientTime:raw.clientTime||null,serverTime:new Date().toISOString()};}
export function progress(y1:number,y2:number,r1:number,r2:number){const round=(v:number)=>Math.round(v*100)/100;return {y1,y2,total:round(y1+y2),remaining:round(Math.max(0,r1-y1)+Math.max(0,r2-y2)),extra:round(Math.max(0,y1-r1)+Math.max(0,y2-r2)),complete:y1>=r1&&y2>=r2};}
// A suggestion for admin review, never a credit until approval is saved.
export function suggestedNSSHours(record:HoursRecord):number|null{
 if(['APPROVED','PARTIAL'].includes(record.status||'')&&record.approved_hours!==null&&record.approved_hours!==undefined&&Number.isFinite(Number(record.approved_hours)))return Number(record.approved_hours);
 const start=Date.parse(record.effective_in||''),end=Date.parse(record.effective_out||'');
 if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start||end-start>24*3600000)return null;
 const duration=(end-start)/3600000,expected=Number(record.event_hours);
 return Math.round(Math.min(duration,Number.isFinite(expected)&&expected>0?expected:24)*100)/100;
}
export function validTimes(i:string|null,o:string|null){if(o&&!i)throw new AppError('A check-in is required before check-out');if(i&&!Number.isFinite(Date.parse(i)))throw new AppError('Invalid check-in time');if(o&&!Number.isFinite(Date.parse(o)))throw new AppError('Invalid check-out time');if(i&&o&&Date.parse(o)<Date.parse(i))throw new AppError('Check-out must be after check-in');}
export function csv(rows:unknown[][]){return rows.map(r=>r.map(v=>'"'+String(v??'').replace(/^[\s\t\r]*[=+@\-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n');}

// Only this gate authorizes attendance. Photo metadata still uses geo() separately.
export function attendanceGPS(value:unknown,event:EventGeofence,clock=Date.now()){
 const raw=object(value);
 if(!raw||raw.denied)throw new AppError('Location access is required. Enable GPS and location permission, then retry at the event.');
 const t=typeof raw.clientTime==='string'?Date.parse(raw.clientTime):NaN;
 if(!Number.isFinite(t)||clock-t>120000||t-clock>30000)throw new AppError('Your GPS reading is out of date. Capture your location again.');
 const loc=geo(raw,event);
 // V2: accept a bounded accuracy circle fully contained in the event area.
 const limit=Math.min(200,event.radius);
 if(!finite(loc.accuracy)||loc.accuracy<=0||loc.accuracy>limit)throw new AppError(`GPS accuracy is too low. Move to an open area and retry (required accuracy: ±${limit} m or better).`);
 if(!loc.inside)throw new AppError('You are outside the event area. Go to the event location and retry.');
 if(loc.distance+loc.accuracy>event.radius)throw new AppError('GPS cannot confirm you are fully inside the event area. Move farther inside and retry.');
 return {...loc,status:'Location verified',verified:true,verification:'EVENT_GEOFENCE_V2',eventLat:event.lat,eventLng:event.lng,radius:event.radius};
}
export function verifiedAttendanceGPS(value:unknown,event:EventGeofence){
 try{const loc=object(typeof value==='string'?JSON.parse(value):value);if(!loc)return false;
 const lat=loc?.eventLat??event.lat,lng=loc?.eventLng??event.lng,radius=loc?.radius??event.radius;
 if(!finite(lat)||Math.abs(lat)>90||!finite(lng)||Math.abs(lng)>180||!finite(radius)||radius<10||radius>10000)return false;
 // Old records retain their original verification policy.
 const limit=loc?.verification==='EVENT_GEOFENCE_V2'?Math.min(200,radius):Math.min(50,radius/2);
 return loc?.status==='Location verified'&&loc.inside===true&&finite(loc.lat)&&Math.abs(loc.lat)<=90&&finite(loc.lng)&&Math.abs(loc.lng)<=180&&finite(loc.accuracy)&&loc.accuracy>0&&loc.accuracy<=limit&&distance(loc.lat,loc.lng,lat,lng)+loc.accuracy<=radius;
 }catch{return false}
}
