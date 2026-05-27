import fs from 'fs'
import path from 'path'

const LOG_DIR = path.join(process.cwd(), 'logs')
if (!fs.existsSync(LOG_DIR)) fs.mkdirSync(LOG_DIR, { recursive: true })
const logStream = fs.createWriteStream(path.join(LOG_DIR, 'engine.log'), { flags: 'a' })

function fmt(level: string, msg: string) {
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19)
  return `${ts}  ${level.padEnd(8)}  ${msg}`
}

export const logger = {
  info:  (msg: string) => { const l = fmt('INFO',  msg); console.log(l);   logStream.write(l + '\n') },
  warn:  (msg: string) => { const l = fmt('WARN',  msg); console.warn(l);  logStream.write(l + '\n') },
  error: (msg: string) => { const l = fmt('ERROR', msg); console.error(l); logStream.write(l + '\n') },
  debug: (msg: string) => { const l = fmt('DEBUG', msg); logStream.write(l + '\n') },
}
