import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'OMH — Content Engine',
  description: 'Autonomous Instagram Content Engine for Online Marketing Heroes',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body>{children}</body>
    </html>
  )
}
