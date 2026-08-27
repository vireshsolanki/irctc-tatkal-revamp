import { Suspense } from "react";
import { PnrConfirmation } from "../../../components/PnrConfirmation";

export default async function PnrPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Suspense fallback={<main className="min-h-[100dvh] bg-canvas" />}><PnrConfirmation id={id} /></Suspense>;
}
