import type { TranscriptMessage } from '../../ai-vault/transcripts/session-transcript-consumers'
import type SyncDatabase from '../../sqlite/sync-database'
import { BOT_TITLE_PREDICATE } from './session-search-schema'

// Compare as rows arrive so an unchanged title repair never retires searchable messages mid-read.
export function compareTitleRepairRows(db: SyncDatabase, session: number) {
  if (!db.prepare(`SELECT 1 FROM sessions WHERE id = ? AND ${BOT_TITLE_PREDICATE}`).get(session)) {
    return null
  }
  const next = db.prepare(`
    SELECT m.id, m.role, m.ts, m.text_truncated,
      CASE m.role WHEN 'user' THEN f.user_text ELSE f.assistant_text END AS text
    FROM messages m CROSS JOIN messages_fts f ON f.rowid = m.id
    WHERE m.session_row_id = ? AND m.id > ? ORDER BY m.id LIMIT 1`)
  let after = 0
  return (message?: TranscriptMessage): boolean => {
    const row = next.get(session, after)
    if (!message) {
      return !row
    }
    if (!row || typeof row.id !== 'number') {
      return false
    }
    after = row.id
    return (
      row.role === message.role &&
      row.ts === message.timestamp &&
      row.text_truncated === (message.textTruncated ? 1 : 0) &&
      row.text === message.text
    )
  }
}
