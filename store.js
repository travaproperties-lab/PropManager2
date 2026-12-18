import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { fields, checkLease } from './schema.js';

export function requireValue(ok, message, status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status });
}

function validate(group, input, data) {
  const clean = {};
  for (const [key, [label, type, optional]] of Object.entries(fields[group])) {
    const value = String(input[key] ?? '').trim();
    clean[key] = value;
    if (!value && optional) continue;
    const error = 'Check ' + label.toLowerCase() + '.';
    requireValue(value && value.length <= (key === 'notes' ? 4000 : 180), error);
    if (Array.isArray(type)) requireValue(type.includes(value), error);
    if (type === 'month') requireValue(/^\d{4}-(0[1-9]|1[012])$/.test(value), error);
    if (type === 'date') requireValue(/^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString().startsWith(value), error);
    if (type === 'email') requireValue(/^[^@\s]+@[^@\s]+$/.test(value), error);
    if (type === 'count') {
      requireValue(/^[1-9]\d{0,4}$/.test(value), error);
      clean[key] = Number(value);
    }
    if (type === 'money') {
      requireValue(/^\d{1,9}(\.\d{1,2})?$/.test(value), error);
      clean[key] = Number(value).toFixed(2);
      if (key === 'amount') requireValue(Number(value) > 0, error);
    }
    if (Object.hasOwn(fields, type)) requireValue(data[type].some(row => row.id === value), error);
  }
  return clean;
}

export function openStore(path) {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY, category TEXT NOT NULL,
      version INTEGER NOT NULL, body TEXT NOT NULL) STRICT;`);
  function read() {
    const data = Object.fromEntries(Object.keys(fields).map(group => [group, []]));
    for (const row of db.prepare('SELECT * FROM records ORDER BY rowid DESC').all())
      data[row.category].push({ ...JSON.parse(row.body), id: row.id, version: row.version });
    return data;
  }

  function change(group, input, remove = false) {
    requireValue(Object.hasOwn(fields, group) && input && typeof input === 'object', 'Invalid request.');
    db.exec('BEGIN IMMEDIATE');
    try {
      const data = read();
      const previous = data[group].find(row => row.id === input.id);
      if (remove || input.id != null)
        requireValue(previous && previous.version === input.version, 'Record changed. Close and refresh before editing.', 409);
      const id = previous?.id ?? randomUUID();
      if (remove) {
        requireValue(!Object.values(data).flat().some(row => row.property === id || row.supplier === id || row.lease === id),
          'Remove or reassign linked records first.', 409);
        db.prepare('DELETE FROM records WHERE id=?').run(id);
      } else {
        const body = validate(group, input, data);
        db.prepare('INSERT INTO records VALUES(?,?,1,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body, version=version+1')
          .run(id, group, JSON.stringify(body));
      }
      const next = read();
      for (const payment of next.payments) {
        const lease = next.leases.find(l => l.id === payment.lease);
        requireValue(payment.month >= lease.start.slice(0,7) && payment.month <= lease.end.slice(0,7),
          'Rent month must be inside the lease period.');
      }
      for (const property of next.properties) {
        const problem = checkLease(next.leases.filter(row => row.property === property.id), property.units);
        requireValue(!problem, problem);
      }
      db.exec('COMMIT');
      return id;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  return { db, read, change };
}
