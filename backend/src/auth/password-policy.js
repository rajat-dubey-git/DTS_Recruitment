function passwordError(message) {
  return Object.assign(new Error(message), { statusCode: 400 })
}

export function validateFirstLoginPassword(password, confirmation, mobile) {
  if (typeof password !== 'string' || typeof confirmation !== 'string') {
    throw passwordError('New password and confirmation are required.')
  }
  if (password !== confirmation) throw passwordError('The password and confirmation do not match.')
  if (Buffer.byteLength(password, 'utf8') > 72) {
    throw passwordError('Password cannot exceed 72 UTF-8 bytes.')
  }
  if (password.length < 8
    || !/[A-Z]/.test(password)
    || !/[a-z]/.test(password)
    || !/[0-9]/.test(password)
    || !/[^A-Za-z0-9]/.test(password)) {
    throw passwordError('Password must be at least 8 characters and include uppercase, lowercase, number, and symbol characters.')
  }
  if (password === String(mobile || '')) {
    throw passwordError('The new password cannot be your mobile number.')
  }
}
