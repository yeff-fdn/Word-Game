const PATHS = {
  check: 'M5 12.5l4.5 4.5L19 7',
  flag: 'M6 21V4h12l-3 4 3 4H6',
  skip: 'M5 6l6 6-6 6M13 6l6 6-6 6',
  pause: 'M8 5v14M16 5v14',
  play: 'M8 5l11 7-11 7z',
  star: 'M12 3l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1-5.4-3-5.4 3 1.1-6.1L3.2 9.4l6.1-.8z',
  bolt: 'M13 3L5 14h6l-1 7 8-11h-6z',
};

export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
