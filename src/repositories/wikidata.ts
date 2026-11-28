import { parseDataset } from '../domain/catalog';
import type { Country, LoadResult, SnapshotStatus } from '../domain/types';

const cache = new Map<string, LoadResult>();
export async function loadCountry(country: Country): Promise<LoadResult> {
  if (cache.has(country.code)) return cache.get(country.code)!;
  const base = import.meta.env.BASE_URL;
  const results = await Promise.allSettled([
    fetch(`${base}data/${country.code}.json`,{signal:AbortSignal.timeout(8000)}).then(async r => {
      if (!r.ok) throw Error(`Captura no disponible (HTTP ${r.status}).`);
      return parseDataset(await r.json(), country.qid);
    }),
    fetch(`${base}data/${country.code}.status.json`,{signal:AbortSignal.timeout(8000)}).then(async r => {
      if (!r.ok) return null;
      const status = await r.json();
      return status?.status === 'success' || status?.status === 'error' ? status as SnapshotStatus : null;
    }),
  ]);
  const [data, status] = results;
  const result: LoadResult = {
    dataset: data.status === 'fulfilled' ? data.value : null,
    status: status.status === 'fulfilled' ? status.value : null,
    error: data.status === 'rejected' ? String(data.reason?.message || data.reason) : null,
  };
  cache.set(country.code, result);
  return result;
}
