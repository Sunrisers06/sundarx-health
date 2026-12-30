/** Small key-value store of JSON documents: SQLite on your computer, files in the private data repository online. */
export interface Store { get<T>(key: string): Promise<T | null>; put(key: string, value: unknown): Promise<void>; list(prefix: string): Promise<string[]> }

/** Where a document lives in the data repository. The many run files get their own folder. */
export const fileOf = (key: string) => {
  if (!/^[\w-]+$/.test(key)) throw new Error('Unknown document.')
  return key.startsWith('stream_') ? `data/runs/${key.slice(7)}.json` : `data/${key}.json`
}
