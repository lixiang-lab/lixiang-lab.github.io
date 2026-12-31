import type { ComponentProps } from 'astro/types';
import type InlineIcon from '../components/InlineIcon.astro';

export interface NewsItem {
  date: string; // YYYY-MM
  icon?: ComponentProps<typeof InlineIcon>['name'];
  text: string;
  highlight?: string;
  link?: { label: string; href: string };
}

// New entries may use any of the small marks. Equal months keep their input order.
const entries: NewsItem[] = [
  { date: '2026-11', icon: 'document', text: 'One paper is accepted by TACO.', highlight: 'TACO' },
  { date: '2025-10', icon: 'briefcase', text: 'Returned to the Miyazaki Lab with CSC funding.' },
  { date: '2025-06', icon: 'document', text: 'One paper is accepted by TACO.', highlight: 'TACO' },
  { date: '2025-05', icon: 'trophy', text: 'I receive a CSC scholarship for joint Ph.D. training.',
    link: { label: 'CSC', href: 'https://www.csc.edu.cn/' } },
  { date: '2025-02', icon: 'briefcase', text: 'Joined the Miyazaki Lab.' },
  { date: '2025-01', icon: 'document', text: 'One paper is accepted by GPGPU ’25.', highlight: 'GPGPU ’25' },
  { date: '2024-08', icon: 'document', text: 'One paper is accepted by TACO.', highlight: 'TACO' },
  { date: '2023-03', icon: 'document', text: 'One paper is accepted by JPDC.', highlight: 'JPDC' },
];

export const recentCount = 7;
export function splitNews(items: readonly NewsItem[]) {
  const ordered = items.slice().sort((a, b) => b.date.localeCompare(a.date));
  const recentNews = ordered.slice(0, recentCount);
  const earlierNews = ordered.slice(recentCount);
  const newsByYear = new Map<string, NewsItem[]>();
  for (const item of earlierNews) {
    const year = item.date.slice(0, 4);
    const group = newsByYear.get(year);
    if (group) group.push(item);
    else newsByYear.set(year, [item]);
  }
  return { recentNews, earlierNews, newsByYear };
}

export const { recentNews, earlierNews, newsByYear } = splitNews(entries);
