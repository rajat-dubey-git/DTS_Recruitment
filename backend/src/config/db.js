import mysql from 'mysql2/promise'

export const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  timezone: '+05:30',
  dateStrings: true,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
})

pool.on('connection', (connection) => {
  connection.query("SET time_zone = '+05:30'", (error) => {
    if (error) {
      console.error('Unable to set the database session timezone to Asia/Kolkata:', error)
      connection.destroy()
    }
  })
})