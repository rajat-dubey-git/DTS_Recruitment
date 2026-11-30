import multer from 'multer'

export const recruiterCandidateResumes = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 10, fields: 1, fieldSize: 1024 * 1024 },
  fileFilter(_req, file, callback) {
    if (file.mimetype !== 'application/pdf' || !/\.pdf$/i.test(file.originalname)) {
      return callback(Object.assign(new Error('Upload a PDF resume for each candidate.'), { statusCode: 400 }))
    }
    return callback(null, true)
  },
}).array('resumes', 10)
