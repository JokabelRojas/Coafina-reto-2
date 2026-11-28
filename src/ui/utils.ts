export const esc=(s:unknown):string=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export function download(name:string,content:string,mime='application/json'):void {const url=URL.createObjectURL(new Blob([content],{type:mime}));const link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),5000);}
export const pretty=(value:unknown):string=>typeof value==='string'?value:JSON.stringify(value,null,2)??'Sin dato';
export const date=(value:string|null):string=>value?new Date(value).toLocaleString('es-EC',{timeZone:'America/Guayaquil',dateStyle:'medium',timeStyle:'short'}):'Sin revisión';
