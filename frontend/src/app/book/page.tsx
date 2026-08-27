import { Suspense } from "react";
import { BookingForm } from "../../components/BookingForm";
import { BookingSummary } from "../../components/BookingSummary";

export default function BookPage() {
  return <div data-ready="true" className="min-h-[100dvh] bg-canvas"><Suspense fallback={<main className="min-h-[60dvh]" />}><BookingSummary /><BookingForm /></Suspense></div>;
}
