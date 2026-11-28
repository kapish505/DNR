import { Candle } from "@/components/svg/Candle";

export const metadata = { title: "Offline · Do Not Resurrect" };

/** Spec 16: shown by the service worker when there is no connection */
export default function Offline() {
  return (
    <main className="container flex min-h-[100svh] flex-col items-center justify-center text-center">
      <Candle lit={false} className="h-28 w-14" />
      <h1 className="mt-8 text-display-md text-bone">The line to the other side is down</h1>
      <p className="mt-5 max-w-md text-lg text-ash-200">
        You are offline. Nothing can be checked on the chain right now, so no pass can be granted or revoked until the
        connection returns.
      </p>
    </main>
  );
}
