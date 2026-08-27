import { Suspense } from "react";
import { ShowcaseApp } from "@/components/ShowcaseApp";

export default function Home() {
  return <Suspense fallback={<div className="app-loading" aria-label="Loading showcase"><span className="brand-mark">10</span></div>}><ShowcaseApp /></Suspense>;
}
