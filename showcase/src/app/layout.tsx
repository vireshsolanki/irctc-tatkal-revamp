import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Platform 10 · Tatkal, without the scramble",
  description: "A deterministic Tatkal showcase covering the product story, system model, engineering report, and demo film.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
