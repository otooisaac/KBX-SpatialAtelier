
import './globals.css';
import type { Metadata } from 'next';
import { Inter } from 'next/font/google';

const inter = Inter({ subsets: ['latin'] });

const siteUrl = 'https://kbx-spatial-atelier.vercel.app';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),

  title: {
    default:
      'KBX Spatial Atelier | Interior Design in Accra, Ghana',
    template: '%s | KBX Spatial Atelier',
  },

  description:
    'KBX Spatial Atelier provides interior design, interior architecture, spatial planning, custom kitchen and wardrobe design, bespoke joinery, and 3D visualization in Accra, Ghana.',

  keywords: [
    'KBX Spatial Atelier',
    'interior design Accra',
    'interior designer Accra',
    'interior design Ghana',
    'interior architecture Accra',
    'spatial planning Accra',
    'kitchen design Accra',
    'wardrobe design Accra',
    'bespoke joinery Ghana',
    'custom furniture Ghana',
    '3D interior visualization Ghana',
  ],

  alternates: {
    canonical: '/',
  },

  verification: {
    google: 'WebjbNL29lWKlUx9KMcOYgiCoYLOrJnbir2z-LSzTCE',
  },

  openGraph: {
    type: 'website',
    locale: 'en_GH',
    url: '/',
    siteName: 'KBX Spatial Atelier',
    title:
      'KBX Spatial Atelier | Interior Design & Spatial Planning',
    description:
      'Interior design, spatial planning, custom kitchens, wardrobes, bespoke joinery, and interior transformations in Accra, Ghana.',
    images: [
      {
        url: '/og-image.jpg',
        width: 1200,
        height: 630,
        alt: 'KBX Spatial Atelier - Interior Design and Spatial Planning',
      },
    ],
  },

  twitter: {
    card: 'summary_large_image',
    title:
      'KBX Spatial Atelier | Interior Design & Spatial Planning',
    description:
      'Interior design, spatial planning, custom kitchens, wardrobes, and bespoke joinery in Accra, Ghana.',
    images: ['/og-image.jpg'],
  },
};

const structuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      '@id': `${siteUrl}/#website`,
      name: 'KBX Spatial Atelier',
      url: siteUrl,
      publisher: {
        '@id': `${siteUrl}/#organization`,
      },
    },
    {
      '@type': 'Organization',
      '@id': `${siteUrl}/#organization`,
      name: 'KBX Spatial Atelier',
      url: siteUrl,
      logo: `${siteUrl}/icon.svg`,
      description:
        'Interior design, interior architecture, spatial planning, bespoke joinery, kitchen and wardrobe design, and 3D visualization in Accra, Ghana.',
      areaServed: {
        '@type': 'City',
        name: 'Accra',
      },
      sameAs: [
        'https://www.instagram.com/kbx_spatial_atelier/',
        'https://www.facebook.com/share/1cKce7UyzT/',
        'https://www.tiktok.com/@kbx_spatial_atelier',
      ],
    },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(structuredData).replace(/</g, '\\u003c'),
          }}
        />
        {children}
      </body>
    </html>
  );
}
