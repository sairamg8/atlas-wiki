import type { SVGProps } from 'react';

/** Two arrows in a loop: something that comes back every day. */
export const HabitIcon = (props: SVGProps<SVGSVGElement>) => (
  <svg
    aria-hidden="true"
    width="1em"
    height="1em"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    {...props}
  >
    <path d="m17 3 3.500 3.500L17 10" />
    <path d="M3.500 11.500v-1a4 4 0 0 1 4-4h13" />
    <path d="m7 21-3.500-3.500L7 14" />
    <path d="M20.500 12.500v1a4 4 0 0 1-4 4h-13" />
  </svg>
);

export const FlameIcon = () => (
  <svg
    aria-hidden="true"
    width="1em"
    height="1em"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M8.500 14.500A2.500 2.500 0 0 0 11 12c0-1.400-.5-2-1-3-1.100-2.100-.2-4 2-6 .5 2.500 2 4.900 4 6.500 2 1.600 3 3.500 3 5.500a7 7 0 1 1-14 0c0-1.200.4-2.300 1-3a2.500 2.500 0 0 0 2.500 2.500z" />
  </svg>
);
