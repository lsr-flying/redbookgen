import crypto from 'node:crypto'
import { KEY_BYTES, SALT_BYTES, SCRYPT_OPTIONS } from '../src/auth/password.js'

export function makeAuthEntry(username, password, saltHex = crypto.randomBytes(SALT_BYTES).toString('hex')) {
  const hash = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), KEY_BYTES, SCRYPT_OPTIONS)
  return `${username}:scrypt:${saltHex}:${hash.toString('hex')}`
}

export function randomSecret() {
  return crypto.randomBytes(48).toString('base64')
}

// A format-valid entry for tests that only need getAuthConfig/parse validation.
export const VALID_FORMAT_ENTRY = `alice:scrypt:${'11'.repeat(16)}:${'22'.repeat(64)}`
