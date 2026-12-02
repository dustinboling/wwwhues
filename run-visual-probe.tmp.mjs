// Temp visual runner (deleted after use): boots serve-dist on 4199 in this
// launch, then runs Playwright with the probe config (no webServer key).
import { spawn } from 'node:child_process'

const server = spawn('node', ['scripts/serve-dist.mjs', '--port', '4199'], { stdio: ['ignore', 'pipe', 'inherit'] })
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('server never came up')), 15000)
  server.stdout.on('data', (chunk) => {
    if (String(chunk).includes('4199')) {
      clearTimeout(timer)
      resolve(undefined)
    }
  })
})
const args = ['playwright', 'test', '-c', 'playwright.probe.tmp.ts', ...process.argv.slice(2)]
const code = await new Promise((resolve) => {
  const child = spawn('npx', args, {
    stdio: 'inherit',
    env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: '0' },
  })
  child.on('exit', (c) => resolve(c ?? 1))
})
server.kill()
process.exit(code)
