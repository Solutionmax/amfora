import { Metadata } from "next";

import { CAPIO_NAME } from "@/components/capio/capio-mark";

export const metadata: Metadata = { title: CAPIO_NAME };

export default function CapioLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
