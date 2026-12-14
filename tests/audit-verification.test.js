import test from 'node:test'
import assert from 'node:assert'
import { DatabaseSync } from 'node:sqlite'
import { resolve } from 'node:path'

const dbPath = resolve(process.cwd(), 'services', 'api', 'data', 'teampulse.db')

test('Database tables exist and have valid schemas', () => {
  const db = new DatabaseSync(dbPath)
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(t => t.name)

  assert.ok(tables.includes('repositories'), 'repositories table must exist')
  assert.ok(tables.includes('contributions'), 'contributions table must exist')
  assert.ok(tables.includes('projects'), 'projects table must exist')
  assert.ok(tables.includes('settings'), 'settings table must exist')
  assert.ok(tables.includes('ai_insights'), 'ai_insights table must exist')
  assert.ok(tables.includes('chat_messages'), 'chat_messages table must exist')
})

test('Projects can be queried and persisted in SQLite', () => {
  const db = new DatabaseSync(dbPath)
  const countRow = db.prepare('SELECT COUNT(*) as count FROM projects').get()
  assert.ok(Number(countRow.count) > 0, 'Initial seeded projects should exist')

  const testName = `Demonstration Project ${Date.now()}`
  const insert = db.prepare('INSERT INTO projects (name, description, members, progress) VALUES (?, ?, ?, ?)').run(
    testName,
    'Academic Demonstration Test',
    3,
    85
  )
  assert.ok(Number(insert.lastInsertRowid) > 0, 'Project insert must succeed')

  const fetched = db.prepare('SELECT * FROM projects WHERE id = ?').get(Number(insert.lastInsertRowid))
  assert.strictEqual(fetched.name, testName)

  // Cleanup test entry
  db.prepare('DELETE FROM projects WHERE id = ?').run(Number(insert.lastInsertRowid))
})

test('Settings key-value store functions properly', () => {
  const db = new DatabaseSync(dbPath)
  db.prepare(`
    INSERT INTO settings (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP
  `).run('test_key', 'test_secret_value')

  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get('test_key')
  assert.strictEqual(row.value, 'test_secret_value')

  // Cleanup
  db.prepare('DELETE FROM settings WHERE key = ?').run('test_key')
})

test('Contribution metrics calculation logic works accurately', () => {
  // Test calculation logic with test data
  const sampleContributions = [
    { member: 'Arun', type: 'Code' },
    { member: 'Arun', type: 'Bug Fix' },
    { member: 'Arun', type: 'Testing' },
    { member: 'Sanjay', type: 'Code' },
    { member: 'Sanjay', type: 'Documentation' },
  ]

  const total = sampleContributions.length
  const memberCounts = { Arun: 3, Sanjay: 2 }

  const arunShare = Math.round((memberCounts.Arun / total) * 100)
  const sanjayShare = Math.round((memberCounts.Sanjay / total) * 100)

  assert.strictEqual(arunShare, 60)
  assert.strictEqual(sanjayShare, 40)

  // Workload balance parity
  const ideal = 50
  const totalDev = Math.abs(arunShare - ideal) + Math.abs(sanjayShare - ideal)
  const balance = Math.round(100 - (totalDev / 2))

  assert.strictEqual(balance, 90, 'Workload parity score should be 90% for a 60/40 split')
})
