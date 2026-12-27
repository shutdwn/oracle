import {DatabaseSync} from 'node:sqlite';
import {blank} from '../rewards/core.mjs';

const seed=()=>({...blank(),sessions:{},wallets:{}});
const schema='CREATE TABLE IF NOT EXISTS oracle_league (id INTEGER PRIMARY KEY, body TEXT NOT NULL)';

// Keep the entire pilot round book under one write lock. No network I/O in a callback.
export async function store(url, file='oracle.sqlite') {
  if(url) {
    const {Pool}=await import('pg');
    const pool=new Pool({connectionString:url});
    await pool.query(schema);
    await pool.query('INSERT INTO oracle_league VALUES (1,$1) ON CONFLICT DO NOTHING',[JSON.stringify(seed())]);
    return {
      close:()=>pool.end(),
      async tx(fn) {
        const c=await pool.connect();
        try {
          await c.query('BEGIN');
          const {rows}=await c.query('SELECT body FROM oracle_league WHERE id=1 FOR UPDATE');
          const s=JSON.parse(rows[0].body),result=fn(s);
          const body=JSON.stringify(s);
          if(body!==rows[0].body)await c.query('UPDATE oracle_league SET body=$1 WHERE id=1',[body]);
          await c.query('COMMIT');
          return result;
        } catch(e){await c.query('ROLLBACK');throw e}
        finally {c.release()}
      }
    };
  }
  const db=new DatabaseSync(file);
  db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; '+schema);
  db.prepare('INSERT OR IGNORE INTO oracle_league VALUES (1,?)').run(JSON.stringify(seed()));
  return {
    close:()=>db.close(),
    async tx(fn) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const row=db.prepare('SELECT body FROM oracle_league WHERE id=1').get();
        const s=JSON.parse(row.body),result=fn(s);
        const body=JSON.stringify(s);
        if(body!==row.body)db.prepare('UPDATE oracle_league SET body=? WHERE id=1').run(body);
        db.exec('COMMIT');
        return result;
      } catch(e){db.exec('ROLLBACK');throw e}
    }
  };
}
