/** Line icons on a grid of 24 x 24. They are decoration, the text next to them carries the meaning. */
const PATHS = {
  project: 'M4 7.5A1.5 1.5 0 0 1 5.5 6h4l2 2.5h7A1.5 1.5 0 0 1 20 10v7.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z',
  zones: 'M5 4h5v6H5zM14 4h5v6h-5zM5 14h5v6H5zM14 14h5v6h-5z',
  internet: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M3 12h18M12 3c5 5.5 5 12.5 0 18M12 3c-5 5.5-5 12.5 0 18',
  devices: 'M4 5h16v6H4zM4 13h16v6H4zM7.5 8h.01M7.5 16h.01M11 8h5M11 16h5',
  access: 'M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6zM9 12l2 2 4-4',
  ports: 'M5 5h14v11h-3v3H8v-3H5zM9 5v4M12 5v4M15 5v4',
  extras: 'M6 11V8a6 6 0 0 1 12 0v3M5 11h14v9H5zM12 14.5v2',
  sites: 'M4 20V8l6-3v15M10 20V10h10v10M3 20h18M7 10.5v.01M7 14v.01M13.5 13.5h3M13.5 16.5h3',
  diagram: 'M9.5 3h5v5h-5zM3.5 16h5v5h-5zM15.5 16h5v5h-5zM12 8v4M6 16v-4h12v4',
  configs: 'm5 8 4 4-4 4M12 17h7',
  check: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M8.5 12l2.5 2.5 4.5-5',
  test: 'M9 5H6.5A1.5 1.5 0 0 0 5 6.5v13A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-13A1.5 1.5 0 0 0 17.5 5H15M9 3h6v4H9zM8.5 14l2.5 2.5 4.5-5',
  failed: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 8v5M12 16h.01',
  blocked: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M5.6 5.6l12.8 12.8',
  router: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v3.5M12 17v-3.5M7 12h3.5M17 12h-3.5M10.5 8.5 12 7l1.5 1.5M10.5 15.5 12 17l1.5-1.5',
  switch: 'M3 7h18v10H3zM7 11h8l-2-2M17 13H9l2 2',
};

export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
