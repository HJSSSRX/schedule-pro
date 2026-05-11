import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'SmartRoster - 智能排班协作平台',
  description: '零成本、零运维、高度定制化的新一代轻量排班系统',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  )
}
