import { pool } from '../config/db.js'

const CODE_CONFIG = {
  customers: {
    sequenceKey: 'customers',
    prefix: 'CUS-',
    width: 6,
    table: 'customers',
    column: 'customer_code',
  },
  'service-types': {
    sequenceKey: 'service-types',
    prefix: 'SVC-',
    width: 6,
    table: 'service_types',
    column: 'service_code',
  },
  'job-profiles': {
    sequenceKey: 'job-profiles',
    prefix: 'JP-',
    width: 6,
    table: 'job_profiles',
    column: 'profile_code',
  },
  agreements: {
    sequenceKey: 'agreements',
    prefix: 'AGR-',
    width: 6,
    table: 'agreements',
    column: 'agreement_number',
  },
  'service-orders': {
    sequenceKey: 'service-orders',
    prefix: 'SO-',
    width: 6,
    table: 'service_orders',
    column: 'order_number',
  },
  invoices: {
    sequenceKey: null,
    prefix: null,
    width: 6,
    table: 'invoices',
    column: 'invoice_number',
  },
}

export async function nextReferenceCode(entity, database = pool, now = new Date()) {
  const config = CODE_CONFIG[entity]
  if (!config) {
    throw Object.assign(new Error('Reference code type is not supported.'), { statusCode: 404 })
  }

  const year = now.getFullYear()
  const sequenceKey = config.sequenceKey ?? `invoices-${year}`
  const prefix = config.prefix ?? `INV-${year}-`
  const connection = await database.getConnection()

  try {
    for (let attempt = 0; attempt < 1000; attempt += 1) {
      await connection.execute(
        `INSERT INTO business_code_sequences (sequence_key, sequence_value)
         VALUES (?, LAST_INSERT_ID(1))
         ON DUPLICATE KEY UPDATE sequence_value = LAST_INSERT_ID(sequence_value + 1)`,
        [sequenceKey],
      )
      const [sequenceRows] = await connection.execute('SELECT LAST_INSERT_ID() AS value')
      const sequence = Number(sequenceRows[0]?.value)
      if (!Number.isSafeInteger(sequence) || sequence < 1) {
        throw new Error('Unable to allocate a valid reference code sequence.')
      }

      const code = `${prefix}${String(sequence).padStart(config.width, '0')}`
      const [existingRows] = await connection.execute(
        `SELECT 1 FROM ${config.table} WHERE ${config.column} = ? LIMIT 1`,
        [code],
      )
      if (existingRows.length === 0) return code
    }

    throw new Error('Unable to find an unused reference code. Please try again.')
  } finally {
    connection.release()
  }
}
