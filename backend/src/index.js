import 'dotenv/config'
import net from 'node:net'
import { createApp } from './app.js'
import { getAuthConfig } from './auth/config.js'

// Node's global fetch (undici) in blog.js' Doubao image download does not use
// the custom https.Agent from services/deepseek/index.js and services/imageGen.js
// (which also only covers openai@4/node-fetch@2). Apply the same Happy Eyeballs
// per-attempt timeout process-wide so the image download also survives the
// unreachable IPv6 + slow IPv4 fallback on this server (ETIMEDOUT).
net.setDefaultAutoSelectFamilyAttemptTimeout(3000)

const app = createApp()
const PORT = process.env.PORT || 3001
const HOST = process.env.HOST

const onListening = () => {
  console.log(`后端服务运行在 http://${HOST || 'localhost'}:${PORT}`)
}

const authConfig = getAuthConfig()
if (authConfig.duplicateUserEntryCount > 0) {
  console.warn(`AUTH_USERS 存在 ${authConfig.duplicateUserEntryCount} 条重复用户名条目：登录已禁用（fail-closed），请为每个用户只保留一条条目（替换而不是追加）`)
} else if (authConfig.invalidUserEntryCount > 0) {
  console.warn(`AUTH_USERS 有 ${authConfig.invalidUserEntryCount} 条无效条目已被忽略（登录仍可用，请检查配置）`)
}
if (!authConfig.configured) {
  console.warn('登录认证未配置或配置无效（AUTH_USERS 缺失/无效，或 SESSION_SECRET 缺失/长度不足/为占位符）：/api/auth/login 将返回 503，受保护接口将返回 401')
}

if (HOST) {
  app.listen(PORT, HOST, onListening)
} else {
  app.listen(PORT, onListening)
}
