"use client";

import { useEffect, useRef } from "react";

/** Show the newest message when the chat opens or grows. */
export default function ScrollToEnd({ count }: { count: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "end" });
  }, [count]);
  return <div ref={ref} />;
}
