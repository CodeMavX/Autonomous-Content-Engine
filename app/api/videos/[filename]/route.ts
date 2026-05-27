import { NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'

export async function GET(
  req: Request,
  { params }: { params: Promise<{ filename: string }> }
) {
  const { filename } = await params
  const safe = path.basename(filename)                // prevent path traversal
  const filePath = path.join(process.cwd(), 'output', safe)

  if (!fs.existsSync(filePath) || !safe.endsWith('.mp4')) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  const stat = fs.statSync(filePath)
  const total = stat.size
  const range = req.headers.get('range')

  if (range) {
    const [startStr, endStr] = range.replace(/bytes=/, '').split('-')
    const start = parseInt(startStr, 10)
    const end   = endStr ? parseInt(endStr, 10) : total - 1
    const chunk = end - start + 1

    const stream = fs.createReadStream(filePath, { start, end })
    return new NextResponse(stream as unknown as ReadableStream, {
      status: 206,
      headers: {
        'Content-Range':  `bytes ${start}-${end}/${total}`,
        'Accept-Ranges':  'bytes',
        'Content-Length': chunk.toString(),
        'Content-Type':   'video/mp4',
      },
    })
  }

  const stream = fs.createReadStream(filePath)
  return new NextResponse(stream as unknown as ReadableStream, {
    headers: {
      'Content-Type':   'video/mp4',
      'Content-Length': total.toString(),
      'Accept-Ranges':  'bytes',
    },
  })
}
