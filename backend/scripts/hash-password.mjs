#!/usr/bin/env node
// Generate an AUTH_USERS entry: <username>:scrypt:<saltHex>:<hashHex>
// Usage: node scripts/hash-password.mjs <username>
// The password is read from stdin without echo (TTY) or piped stdin, and is
// never stored or printed.
import crypto from 'node:crypto'
import { KEY_BYTES, SALT_BYTES, SCRYPT_OPTIONS, USERNAME_RE } from '../src/auth/password.js'

function fail(message) {
  process.stderr.write(`${message}\n`)
  process.exit(1)
}

function readHiddenLine(prompt) {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin
    const stderr = process.stderr
    const chars = []

    stdin.setRawMode(true)
    stdin.resume()
    stdin.setEncoding('utf8')
    stderr.write(prompt)

    const cleanup = () => {
      stdin.removeListener('data', onData)
      stdin.setRawMode(false)
      stdin.pause()
    }

    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') {
          cleanup()
          stderr.write('\n')
          resolve(chars.join(''))
          return
        }
        if (ch === '\u0003') {
          cleanup()
          stderr.write('\n')
          reject(new Error('已取消'))
          return
        }
        if (ch === '\u007f' || ch === '\b') {
          chars.pop()
          continue
        }
        if (ch < ' ' && ch !== '\t') continue
        chars.push(ch)
      }
    }

    stdin.on('data', onData)
  })
}

function readPipedStdin() {
  return new Promise((resolve, reject) => {
    let data = ''
    process.stdin.setEncoding('utf8')
    process.stdin.on('data', (chunk) => { data += chunk })
    process.stdin.on('end', () => {
      // Use the first line and strip only trailing CR/LF.
      const line = data.split(/\r?\n/)[0] || ''
      resolve(line)
    })
    process.stdin.on('error', reject)
  })
}

async function main() {
  const username = process.argv[2]
  if (!username) {
    fail('用法: node scripts/hash-password.mjs <username>（密码从标准输入读取，不回显）')
  }
  if (!USERNAME_RE.test(username)) {
    fail('用户名只能包含字母、数字、下划线、点和连字符，长度 1-64')
  }

  const password = process.stdin.isTTY
    ? await readHiddenLine('请输入密码: ')
    : await readPipedStdin()

  if (!password) fail('密码不能为空')
  if (password.length > 256) fail('密码长度不能超过 256 个字符')

  const salt = crypto.randomBytes(SALT_BYTES)
  const hash = crypto.scryptSync(password, salt, KEY_BYTES, SCRYPT_OPTIONS)
  process.stdout.write(`${username}:scrypt:${salt.toString('hex')}:${hash.toString('hex')}\n`)
}

main().catch((err) => fail(err?.message || '生成失败'))
