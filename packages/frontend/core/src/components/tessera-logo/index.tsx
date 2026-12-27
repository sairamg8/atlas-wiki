import { useId } from 'react';

/**
 * Atlas: the Atlas Wiki mark (blue disc, orbit ring with a moon, core),
 * the same artwork as the app icon and favicons. Use it wherever upstream
 * showed the AFFiNE logo.
 */
export const TesseraLogo = ({
  size = 24,
  className,
}: {
  size?: number;
  className?: string;
}) => {
  const id = useId();
  const bg = `${id}-bg`;
  const mask = `${id}-mask`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="Atlas Wiki"
    >
      <defs>
        <radialGradient id={bg} cx="38%" cy="32%" r="72%">
          <stop offset="0%" stopColor="#3B90EB" />
          <stop offset="58%" stopColor="#2674D0" />
          <stop offset="100%" stopColor="#1B5AB4" />
        </radialGradient>
        <mask id={mask}>
          <rect width="128" height="128" fill="#fff" />
          <circle cx="76.65" cy="29.23" r="6.45" fill="#000" />
        </mask>
      </defs>
      <circle cx="64" cy="64" r="59" fill={`url(#${bg})`} />
      <circle
        cx="64"
        cy="64"
        r="37"
        stroke="#fff"
        strokeWidth="3.6"
        mask={`url(#${mask})`}
      />
      <circle cx="76.65" cy="29.23" r="5.2" fill="#fff" />
      <circle cx="64" cy="64" r="15.5" fill="#fff" />
    </svg>
  );
};
