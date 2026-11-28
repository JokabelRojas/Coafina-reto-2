export interface CommonsPhoto {url:string;page:string;author:string;license:string;licenseUrl:string;retrievedAt:string}
const text=(s:string)=>new DOMParser().parseFromString(s,'text/html').body.textContent?.trim()||'';
export async function commonsPhoto(filename:string):Promise<CommonsPhoto|null> {
  try {
    const query=new URLSearchParams({action:'query',format:'json',origin:'*',prop:'imageinfo',iiprop:'url|extmetadata',iiurlwidth:'700',titles:`File:${filename}`});
    const response=await fetch(`https://commons.wikimedia.org/w/api.php?${query}`,{signal:AbortSignal.timeout(10000)});
    if(!response.ok)return null;
    const payload=await response.json();
    const page=Object.values(payload.query?.pages||{})[0] as {imageinfo?:{thumburl?:string;descriptionurl:string;extmetadata:Record<string,{value:string}>}[]};
    const info=page?.imageinfo?.[0];if(!info?.thumburl||!info.extmetadata)return null;
    const meta=info.extmetadata;
    const license=text(meta.LicenseShortName?.value||'');const author=text(meta.Artist?.value||'');const licenseUrl=meta.LicenseUrl?.value||'';
    if(!author||!license||!/^https?:\/\//.test(licenseUrl)||!/^https:\/\/upload\.wikimedia\.org\//.test(info.thumburl)||!/^https:\/\/commons\.wikimedia\.org\//.test(info.descriptionurl))return null;
    if(!/^(CC BY(?:-SA)? [1-4]\.0|CC0|Public domain)/i.test(license))return null;
    return {url:info.thumburl,page:info.descriptionurl,author,license,licenseUrl,retrievedAt:new Date().toISOString()};
  }catch{return null;}
}
