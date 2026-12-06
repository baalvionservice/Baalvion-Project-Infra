import type { MetadataRoute } from 'next';
import { absolute } from '@/lib/site';

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: absolute('/'), changeFrequency: 'monthly', priority: 1 },
    { url: absolute('/contact'), changeFrequency: 'yearly', priority: 0.6 },
    { url: absolute('/privacy'), changeFrequency: 'yearly', priority: 0.3 },
  ];
}
