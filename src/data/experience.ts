import type { ComponentProps } from 'astro/types';
import type InlineIcon from '../components/InlineIcon.astro';

interface ExperienceRecord {
  role: string;
  periods: [string, ...string[]];
  department: string;
  institution: string;
  country: string;
  href: string;
  logo: { src: string; width: number; height: number };
}

interface ExperienceGroup {
  id: string;
  title: string;
  icon: ComponentProps<typeof InlineIcon>['name'];
  entries: ExperienceRecord[];
}

// Keep repeat visits in one entry, with the most recent period first.
export const experienceGroups: ExperienceGroup[] = [
  {
    id: 'education',
    title: 'Education',
    icon: 'school',
    entries: [
      {
        role: 'Ph.D. Student',
        periods: ['2022.09–Present'],
        department: 'School of Electronic Science and Engineering',
        institution: 'Nanjing University',
        country: 'China',
        href: 'https://www.nju.edu.cn/',
        logo: { src: '/images/institutions/nanjing-university.svg', width: 823, height: 243 },
      },
      {
        role: 'B.Eng.',
        periods: ['2018.09–2022.06'],
        department: 'Institute for Advanced\u00a0Study',
        institution: 'Nanchang University',
        country: 'China',
        href: 'https://www.ncu.edu.cn/',
        logo: { src: '/images/institutions/nanchang-university.png', width: 640, height: 180 },
      },
    ],
  },
  {
    id: 'visiting-experience',
    title: 'Visiting Experience',
    icon: 'briefcase',
    entries: [
      {
        role: 'Visiting Junior Fellow',
        periods: ['2025.10–Present', '2025.02–2025.04'],
        department: 'School of Computing',
        institution: 'Institute of Science Tokyo',
        country: 'Japan',
        href: 'https://www.isct.ac.jp/en',
        logo: { src: '/images/institutions/science-tokyo.svg', width: 720, height: 148 },
      },
    ],
  },
];
