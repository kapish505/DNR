/**
 * Site-wide background: a quiet neutral vignette that darkens the page edges,
 * like the corners of a room lit by one candle. Fixed behind content, never intercepts input.
 */
export function Atmosphere() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgba(0,0,0,0.5)_100%)]" />
    </div>
  );
}
