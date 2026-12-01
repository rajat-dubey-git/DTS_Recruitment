import assert from 'node:assert/strict'
import test from 'node:test'
import { nextReferenceCode } from '../src/admin/reference-code.service.js'

function fakeDatabase(existingCodes = []) {
  const existing = new Set(existingCodes)
  let sequence = 0
  let releases = 0

  return {
    database: {
      async getConnection() {
        let lastInsertId = 0
        return {
          async execute(sql, params = []) {
            if (sql.includes('INSERT INTO business_code_sequences')) {
              sequence += 1
              lastInsertId = sequence
              return [{ affectedRows: 1 }, []]
            }
            if (sql === 'SELECT LAST_INSERT_ID() AS value') {
              return [[{ value: lastInsertId }], []]
            }
            if (sql.startsWith('SELECT 1 FROM')) {
              return [existing.has(params[0]) ? [{ present: 1 }] : [], []]
            }
            throw new Error(`Unexpected SQL: ${sql}`)
          },
          release() {
            releases += 1
          },
        }
      },
    },
    releaseCount: () => releases,
  }
}

test('skips existing codes and advances the shared sequence', async () => {
  const fake = fakeDatabase(['CUS-000001'])

  assert.equal(await nextReferenceCode('customers', fake.database), 'CUS-000002')
  assert.equal(await nextReferenceCode('customers', fake.database), 'CUS-000003')
  assert.equal(fake.releaseCount(), 2)
})

test('uses the invoice year in the suggested code', async () => {
  const fake = fakeDatabase()

  assert.equal(
    await nextReferenceCode('invoices', fake.database, new Date('2025-02-01T00:00:00Z')),
    'INV-2025-000001',
  )
})

test('rejects unsupported reference-code entities', async () => {
  await assert.rejects(nextReferenceCode('unknown', {
    async getConnection() {
      throw new Error('A database connection should not be opened.')
    },
  }), {
    statusCode: 404,
    message: 'Reference code type is not supported.',
  })
})
