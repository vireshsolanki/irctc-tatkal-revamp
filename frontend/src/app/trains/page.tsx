import { Suspense } from "react";
import { TrainResults } from "@/components/TrainResults";

export default async function TrainsPage() {
  return <Suspense fallback={<main data-ready="true" />} ><TrainResults /></Suspense>;
}
