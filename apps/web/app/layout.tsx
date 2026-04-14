import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Видео CDN Платформа',
  description: 'Платформа хостинга, обработки и встраивания видео',
  icons: {
    icon: '/favicon.svg',
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ru" suppressHydrationWarning>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
