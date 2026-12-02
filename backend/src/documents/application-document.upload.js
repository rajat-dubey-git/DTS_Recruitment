import { randomUUID } from 'node:crypto'
import multer from 'multer'
import { ensurePrivateStorageDirectory } from '../agreements/document-storage.js'

const allowedTypes = new Map([
  ['application/pdf', /\.pdf$/i],
  ['image/jpeg', /\.(jpe?g)$/i],
  ['image/png', /\.png$/i],
])

export const uploadApplicationDocument = multer({
  storage: multer.diskStorage({
    destination(_req, _file, callback) {
      ensurePrivateStorageDirectory('tmp').then(
        (directory) => callback(null, directory),
        (error) => callback(error),
      )
    },
    filename(_req, _file, callback) {
      callback(null, `${randomUUID()}.upload`)
    },
  }),
  limits: { fileSize: 100 * 1024 * 1024, files: 1 },
  fileFilter(_req, file, callback) {
    const extension = allowedTypes.get(file.mimetype)
    if (!extension || !extension.test(file.originalname)) {
      return callback(Object.assign(new Error('Upload a PDF, JPG, or PNG document.'), { statusCode: 400 }))
    }
    return callback(null, true)
  },
}).single('file')
