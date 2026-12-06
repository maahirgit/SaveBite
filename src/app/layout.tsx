import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Save Bite — Smart Surplus-Food Marketplace',
  description:
    'Reduce food waste and recover revenue with dynamic pricing, surplus forecasting, QR pickup, and sell-vs-donate guidance.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
