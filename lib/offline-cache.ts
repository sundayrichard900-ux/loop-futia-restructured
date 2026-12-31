import * as SQLite from 'expo-sqlite';
const databasePromise = SQLite.openDatabaseAsync('loop-cache.db');
async function initialize() {
  const db = await databasePromise;
  await db.execAsync(
    'PRAGMA journal_mode = WAL;' +
    'CREATE TABLE IF NOT EXISTS cache_entries (cache_key TEXT PRIMARY KEY NOT NULL, payload TEXT NOT NULL, saved_at INTEGER NOT NULL);' +
    'CREATE INDEX IF NOT EXISTS cache_entries_saved_at_idx ON cache_entries(saved_at);' +
    'CREATE TABLE IF NOT EXISTS pending_messages (client_message_id TEXT PRIMARY KEY NOT NULL, user_id TEXT, conversation_id TEXT NOT NULL, payload TEXT NOT NULL, created_at INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, last_error TEXT);'
  );
  const columns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(pending_messages)');
  if (!columns.some(column => column.name === 'user_id')) await db.execAsync('ALTER TABLE pending_messages ADD COLUMN user_id TEXT');
  await db.runAsync('DELETE FROM pending_messages WHERE user_id IS NULL');
  return db;
}
export async function cacheValue<T>(key: string, value: T) {
  const db = await initialize();
  await db.runAsync('INSERT INTO cache_entries(cache_key,payload,saved_at) VALUES(?,?,?) ON CONFLICT(cache_key) DO UPDATE SET payload=excluded.payload,saved_at=excluded.saved_at', key, JSON.stringify(value), Date.now());
}
export async function readCachedValue<T>(key: string): Promise<T | null> {
  const db = await initialize();
  const row = await db.getFirstAsync<{ payload: string }>('SELECT payload FROM cache_entries WHERE cache_key=?', key);
  if (!row) return null;
  try { return JSON.parse(row.payload) as T; } catch { return null; }
}
export async function queueMessage(input: { clientMessageId: string; userId: string; conversationId: string; payload: unknown }) {
  const db = await initialize();
  await db.runAsync('INSERT OR IGNORE INTO pending_messages(client_message_id,user_id,conversation_id,payload,created_at) VALUES(?,?,?,?,?)', input.clientMessageId, input.userId, input.conversationId, JSON.stringify(input.payload), Date.now());
}
export async function listQueuedMessages(userId: string, conversationId?: string) {
  const db = await initialize();
  if (conversationId) return db.getAllAsync<{ client_message_id: string; conversation_id: string; payload: string; attempts: number }>('SELECT client_message_id,conversation_id,payload,attempts FROM pending_messages WHERE user_id=? AND conversation_id=? ORDER BY created_at ASC', userId, conversationId);
  return db.getAllAsync<{ client_message_id: string; conversation_id: string; payload: string; attempts: number }>('SELECT client_message_id,conversation_id,payload,attempts FROM pending_messages WHERE user_id=? ORDER BY created_at ASC', userId);
}
export async function updateQueuedMessageFailure(clientMessageId: string, error: string) {
  const db = await initialize();
  await db.runAsync('UPDATE pending_messages SET attempts=attempts+1,last_error=? WHERE client_message_id=?', error.slice(0, 500), clientMessageId);
}
export async function removeQueuedMessage(clientMessageId: string) {
  const db = await initialize();
  await db.runAsync('DELETE FROM pending_messages WHERE client_message_id=?', clientMessageId);
}
export async function clearExpiredCache(maxAgeMs = 30 * 24 * 60 * 60 * 1000) {
  const db = await initialize();
  await db.runAsync('DELETE FROM cache_entries WHERE saved_at < ?', Date.now() - maxAgeMs);
}
