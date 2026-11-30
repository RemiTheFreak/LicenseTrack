"use client";

import { useSyncExternalStore } from "react";
import { LAGOS_TZ } from "@/lib/dates";

const formatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: LAGOS_TZ,
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});

const subscribe = () => () => {};

/**
 * Today's date in Lagos. Every "days left" figure in the app is measured
 * against this date, so showing it avoids confusion near midnight.
 * Rendered blank on the server and filled in by the browser.
 */
export function LagosDate({ className = "" }: { className?: string }) {
  const text = useSyncExternalStore(
    subscribe,
    () => formatter.format(new Date()),
    () => "",
  );
  return (
    <span className={className} suppressHydrationWarning>
      {text ? `${text} · Lagos time` : " "}
    </span>
  );
}
