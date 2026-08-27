import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Platform 10 · Tatkal, without the scramble",
  description: "A deterministic, backend-free product and system showcase for fairer Tatkal booking.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
