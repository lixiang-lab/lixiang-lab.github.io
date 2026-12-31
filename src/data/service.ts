import type { ComponentProps } from 'astro/types';
import type InlineIcon from '../components/InlineIcon.astro';

export interface ServiceRecord {
  venue: string;
  year?: number;
  short?: string;
  href?: string;
  role?: string; // Specific assignment within a role, e.g. Program Chair
  term?: string;
}

interface ServiceGroup {
  id: string;
  title: string;
  icon: ComponentProps<typeof InlineIcon>['name'];
  entries: ServiceRecord[];
}

type ServiceRole = { id: string; title: string } & (
  | { groups: ServiceGroup[] }
  | { entries: ServiceRecord[] }
);

// Within a group, put current appointments and recent records first.
const reviewing: ServiceGroup[] = [
  {
    id: 'conferences', title: 'Conference', icon: 'people',
    entries: [
      { venue: 'IEEE International Conference on Robotics and Automation', year: 2026, short: 'ICRA', href: 'https://2026.ieee-icra.org/' },
    ],
  },
  {
    id: 'journals', title: 'Journal', icon: 'book',
    entries: [
      { venue: 'ACM Transactions on Architecture and Code Optimization', short: 'TACO', href: 'https://dl.acm.org/journal/taco' },
      { venue: 'ACM Transactions on Embedded Computing Systems', short: 'TECS', href: 'https://dl.acm.org/journal/tecs' },
      { venue: 'ACM Transactions on Parallel Computing', short: 'TOPC', href: 'https://dl.acm.org/journal/topc' },
      { venue: 'The Journal of Supercomputing', short: 'TJSC', href: 'https://link.springer.com/journal/11227' },
      { venue: 'Multimedia Systems', href: 'https://link.springer.com/journal/530' },
    ],
  },
];

export const serviceRoles: ServiceRole[] = [
  { id: 'reviewer', title: 'Reviewer', groups: reviewing },
  { id: 'chair', title: 'Chair', entries: [] },
  { id: 'associate-editor', title: 'Associate Editor', entries: [] },
];
