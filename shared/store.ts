/** Small key-value store of JSON documents. SQLite on your computer, Firestore online. */
export interface Store { get<T>(key: string): Promise<T | null>; put(key: string, value: unknown): Promise<void>; list(prefix: string): Promise<string[]> }

export class StoreError extends Error { constructor(message: string, public status: number) { super(message) } }
/** Firestore over its web address, for the page (as you, so its rules decide) and for the GitHub job (as the service account). */
export function firestoreStore(project: string, token: () => Promise<string | null>, fetcher: typeof fetch = (...a) => fetch(...a)): Store {
  const docs = `projects/${project}/databases/(default)/documents`, root = `https://firestore.googleapis.com/v1/${docs}`
  const ask = async (path: string, init: RequestInit = {}) => {
    const r = await fetcher(root + path, { ...init, headers: { Authorization: `Bearer ${await token()}`, ...(init.body ? { 'Content-Type': 'application/json' } : {}) } })
    if (!r.ok && !(r.status === 404 && !init.method)) throw new StoreError(r.status === 403 ? 'This Google account is not allowed here.' : r.status === 429 ? 'The free daily limit of the online storage is used up. It starts again tomorrow.' : `The online storage answered ${r.status}. Try again later.`, r.status)
    return r
  }
  return {
    async get(k) {
      const r = await ask(`/maf/${k}`)
      if (r.status === 404) return null
      const d = await r.json() as { fields?: { json?: { stringValue?: string } } }
      return JSON.parse(d.fields?.json?.stringValue ?? 'null')
    },
    async put(k, v) { await ask(`/maf/${k}`, { method: 'PATCH', body: JSON.stringify({ fields: { json: { stringValue: JSON.stringify(v) } } }) }) },
    // Asks only for names that start with the prefix. Listing everything would count hundreds of run files as reads each time.
    async list(prefix) {
      const at = (op: string, name: string) => ({ fieldFilter: { field: { fieldPath: '__name__' }, op, value: { referenceValue: `${docs}/maf/${name}` } } })
      const r = await ask(':runQuery', { method: 'POST', body: JSON.stringify({ structuredQuery: { select: { fields: [{ fieldPath: '__name__' }] }, from: [{ collectionId: 'maf' }], where: { compositeFilter: { op: 'AND', filters: [at('GREATER_THAN_OR_EQUAL', prefix), at('LESS_THAN', prefix + '~')] } } } }) })
      return (await r.json() as { document?: { name: string } }[]).flatMap(x => x.document ? [x.document.name.split('/').at(-1)!] : []).sort()
    },
  }
}
/** Keeps what one job reads. Leaves out what the page may change meanwhile. */
export function remember(s: Store): Store {
  const had = new Map<string, unknown>(), names = new Map<string, string[]>(), mine = (k: string) => /^(acts|days)_|^meta$/.test(k)
  return {
    async get<T>(k: string) { if (!mine(k)) return s.get<T>(k); if (!had.has(k)) had.set(k, await s.get<T>(k)); return structuredClone(had.get(k)) as T | null },
    async put(k, v) { if (mine(k)) { if (had.has(k) && JSON.stringify(had.get(k)) === JSON.stringify(v)) return; had.delete(k); names.clear() } await s.put(k, v); if (mine(k)) had.set(k, structuredClone(v)) },
    async list(p) { if (!names.has(p)) names.set(p, await s.list(p)); return [...names.get(p)!] },
  }
}
