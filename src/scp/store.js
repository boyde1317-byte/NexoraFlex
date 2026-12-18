import fs from 'fs';
import path from 'path';
import Database from 'better-sqlite3';

const DEFAULT_PATH = process.env.SCP_DB_PATH || path.resolve(process.cwd(), 'data/scp.sqlite');

export function openScpStore(dbPath = DEFAULT_PATH) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(`
    CREATE TABLE IF NOT EXISTS pages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      url TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'scp',
      title TEXT NOT NULL,
      number TEXT,
      author TEXT,
      rating INTEGER,
      image_url TEXT,
      image_caption TEXT,
      content TEXT NOT NULL,
      excerpt TEXT NOT NULL DEFAULT '',
      content_hash TEXT NOT NULL,
      source_updated_at TEXT,
      fetched_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS pages_type_idx ON pages(type);
    CREATE INDEX IF NOT EXISTS pages_updated_idx ON pages(updated_at);
    CREATE TABLE IF NOT EXISTS page_tags (
      page_id INTEGER NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
      tag TEXT NOT NULL,
      PRIMARY KEY(page_id, tag)
    );
    CREATE INDEX IF NOT EXISTS page_tags_tag_idx ON page_tags(tag);
    CREATE VIRTUAL TABLE IF NOT EXISTS pages_fts USING fts5(title, number, author, tags, content);
    CREATE TABLE IF NOT EXISTS favorites (
      user_id TEXT NOT NULL,
      page_id INTEGER NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      PRIMARY KEY(user_id, page_id)
    );
    CREATE TABLE IF NOT EXISTS sync_state (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  const pageColumns = new Set(db.pragma('table_info(pages)').map((column) => column.name));
  if (!pageColumns.has('image_url')) db.exec('ALTER TABLE pages ADD COLUMN image_url TEXT');
  if (!pageColumns.has('image_caption')) db.exec('ALTER TABLE pages ADD COLUMN image_caption TEXT');

  const upsert = db.prepare(`
    INSERT INTO pages(url, slug, type, title, number, author, rating, image_url, image_caption, content, excerpt, content_hash, source_updated_at, fetched_at, created_at, updated_at)
    VALUES(@url, @slug, @type, @title, @number, @author, @rating, @imageUrl, @imageCaption, @content, @excerpt, @contentHash, @sourceUpdatedAt, @fetchedAt, @createdAt, @updatedAt)
    ON CONFLICT(url) DO UPDATE SET
      slug=excluded.slug, type=excluded.type, title=excluded.title, number=excluded.number,
      author=excluded.author, rating=excluded.rating, image_url=excluded.image_url,
      image_caption=excluded.image_caption, content=excluded.content, excerpt=excluded.excerpt,
      content_hash=excluded.content_hash, source_updated_at=excluded.source_updated_at,
      fetched_at=excluded.fetched_at, updated_at=excluded.updated_at
  `);
  const pageByUrl = db.prepare('SELECT * FROM pages WHERE url = ?');
  const replaceTags = db.prepare('DELETE FROM page_tags WHERE page_id = ?');
  const addTag = db.prepare('INSERT OR IGNORE INTO page_tags(page_id, tag) VALUES(?, ?)');
  const pageTags = db.prepare('SELECT tag FROM page_tags WHERE page_id = ? ORDER BY tag');

  function withTags(page) {
    if (!page) return null;
    return { ...page, tags: pageTags.all(page.id).map(t => t.tag) };
  }

  return {
    db,
    upsertPage(page) {
      const now = new Date().toISOString();
      const result = db.transaction(() => {
        upsert.run({ ...page, imageUrl: page.imageUrl || page.image_url || null, imageCaption: page.imageCaption || page.image_caption || null, sourceUpdatedAt: page.sourceUpdatedAt || null, fetchedAt: page.fetchedAt || now, createdAt: page.createdAt || now, updatedAt: now });
        const saved = pageByUrl.get(page.url);
        replaceTags.run(saved.id);
        for (const tag of new Set((page.tags || []).map(t => String(t).trim().toLowerCase()).filter(Boolean))) addTag.run(saved.id, tag);
        db.prepare('DELETE FROM pages_fts WHERE rowid = ?').run(saved.id);
        db.prepare('INSERT INTO pages_fts(rowid, title, number, author, tags, content) VALUES(?, ?, ?, ?, ?, ?)')
          .run(saved.id, saved.title, saved.number || '', saved.author || '', (page.tags || []).join(' '), saved.content);
        return withTags(saved);
      })();
      return result;
    },
    getByUrl(url) { return withTags(pageByUrl.get(url)); },
    getById(id) { return withTags(db.prepare('SELECT * FROM pages WHERE id = ?').get(id)); },
    search(query, limit = 10) {
      const clean = String(query || '').trim().replace(/["*:^()-]/g, ' ').replace(/\s+/g, ' ');
      if (!clean) return [];
      return db.prepare(`SELECT p.*, snippet(pages_fts, 4, '[', ']', '…', 24) AS match_excerpt
        FROM pages_fts JOIN pages p ON p.id = pages_fts.rowid WHERE pages_fts MATCH ?
        ORDER BY bm25(pages_fts) LIMIT ?`).all(clean + '*', limit).map(withTags);
    },
    random(type = null) {
      const row = type ? db.prepare('SELECT * FROM pages WHERE type = ? ORDER BY RANDOM() LIMIT 1').get(type) : db.prepare('SELECT * FROM pages ORDER BY RANDOM() LIMIT 1').get();
      return withTags(row);
    },
    tags(limit = 50) { return db.prepare('SELECT tag, COUNT(*) AS count FROM page_tags GROUP BY tag ORDER BY count DESC, tag LIMIT ?').all(limit); },
    pagesByTag(tag, limit = 10) { return db.prepare(`SELECT p.* FROM pages p JOIN page_tags t ON t.page_id=p.id WHERE t.tag=? ORDER BY p.updated_at DESC LIMIT ?`).all(String(tag).toLowerCase(), limit).map(withTags); },
    favorite(userId, pageId) { db.prepare('INSERT OR IGNORE INTO favorites(user_id, page_id, created_at) VALUES(?, ?, ?)').run(userId, pageId, new Date().toISOString()); },
    unfavorite(userId, pageId) { db.prepare('DELETE FROM favorites WHERE user_id=? AND page_id=?').run(userId, pageId); },
    favorites(userId, limit = 30) { return db.prepare(`SELECT p.* FROM favorites f JOIN pages p ON p.id=f.page_id WHERE f.user_id=? ORDER BY f.created_at DESC LIMIT ?`).all(userId, limit).map(withTags); },
    getState(key, fallback = null) { const row = db.prepare('SELECT value FROM sync_state WHERE key=?').get(key); return row ? row.value : fallback; },
    setState(key, value) { db.prepare('INSERT INTO sync_state(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(key, String(value)); },
    count() { return db.prepare('SELECT COUNT(*) AS n FROM pages').get().n; },
    exportJson(filePath, pages = db.prepare('SELECT * FROM pages ORDER BY id').all().map(withTags)) { fs.mkdirSync(path.dirname(filePath), { recursive: true }); fs.writeFileSync(filePath, JSON.stringify(pages, null, 2)); return filePath; },
    exportMarkdown(filePath, pages = db.prepare('SELECT * FROM pages ORDER BY id').all().map(withTags)) { fs.mkdirSync(path.dirname(filePath), { recursive: true }); fs.writeFileSync(filePath, pages.map(p => `# ${p.title}\n\n- URL: ${p.url}\n- Type: ${p.type}\n- Tags: ${(p.tags || []).join(', ') || 'none'}\n- Rating: ${p.rating ?? 'unknown'}\n\n${p.content}\n`).join('\n---\n\n')); return filePath; },
    close() { db.close(); },
  };
}

export const scpStore = openScpStore();
