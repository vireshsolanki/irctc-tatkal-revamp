"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useState } from "react";
import { BookingPassengers } from "./BookingPassengers";
import { Button } from "./Button";
import { PlanSetupPickers } from "./PlanSetupPickers";
import type { Train } from "@/lib/contract";
import { paymentMethods, savedPassengers } from "@/fixtures/trains";
import { usePlansStore } from "@/lib/plans";
import { deriveWindow, formatOpensAt } from "@/lib/window";

interface PlanSetupProps {
  trains: Train[];
  nowEpoch: number;
  onCreate: (planId: string) => void;
  onCancel?: () => void;
}

export function PlanSetup({ trains, nowEpoch, onCreate, onCancel }: PlanSetupProps) {
  const reduceMotion = useReducedMotion();
  const createPlan = usePlansStore((state) => state.createPlan);
  const [trainId, setTrainId] = useState(trains[0]?.id ?? "");
  const [classCode, setClassCode] = useState(trains[0]?.classes[0]?.code ?? "");
  const [date, setDate] = useState("");
  const [passengers, setPassengers] = useState(savedPassengers);

  const train = trains.find((item) => item.id === trainId) ?? trains[0];
  const activeClass = train?.classes.find((item) => item.code === classCode) ?? train?.classes[0];
  const remaining = savedPassengers.filter((person) => !passengers.some((selected) => selected.id === person.id));
  const ready = Boolean(train && activeClass && date && passengers.length > 0);
  const wallet = paymentMethods[0];
  const tatkalWindow = train && activeClass && date ? deriveWindow(train.id, activeClass.code, date, nowEpoch) : null;

  const handleTrain = (id: string) => {
    setTrainId(id);
    const next = trains.find((item) => item.id === id);
    setClassCode(next?.classes[0]?.code ?? "");
    setDate("");
  };

  const handleClass = (code: string) => {
    setClassCode(code);
    setDate("");
  };

  const submit = () => {
    if (!train || !activeClass || !date) return;
    const plan = createPlan({
      trainId: train.id,
      classCode: activeClass.code,
      date,
      passengerIds: passengers.map((person) => person.id),
      paymentMethodId: wallet.id,
      farePerPassenger: activeClass.fare,
    });
    onCreate(plan.id);
  };

  return (
    <motion.section
      initial={reduceMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 100, damping: 20 }}
      className="rounded-2xl bg-surface p-5 shadow-[var(--shadow-surface)] sm:p-6"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold">{onCancel ? "New plan" : "Create your Tatkal plan"}</h2>
          <p className="mt-1 text-sm text-muted">Set train, class, date, and passengers now — book with one tap when the window opens.</p>
        </div>
        {onCancel && (
          <button type="button" onClick={onCancel} className="min-h-11 rounded-lg px-2 text-sm font-bold text-muted">
            Cancel
          </button>
        )}
      </div>

      <div className="mt-5">
        <PlanSetupPickers
          trains={trains}
          trainId={train?.id ?? ""}
          classCode={activeClass?.code ?? ""}
          date={date}
          onTrain={handleTrain}
          onClass={handleClass}
          onDate={setDate}
        />
      </div>

      {tatkalWindow && <p className="mt-3 text-xs text-muted">{formatOpensAt(tatkalWindow)} IST · Tatkal opening for this date</p>}

      <div className="mt-5">
        <BookingPassengers
          selected={passengers}
          available={remaining}
          onRemove={(person) => setPassengers((current) => current.filter((item) => item.id !== person.id))}
          onAdd={(person) => setPassengers((current) => [...current, person])}
        />
      </div>

      <div className="mt-5 flex min-h-11 items-center justify-between rounded-xl bg-canvas px-4 py-3 text-sm">
        <span className="font-bold text-ink">RailWallet ready</span>
        <span className="text-muted">{wallet.label} · {wallet.detail}</span>
      </div>

      <Button tone="primary" className="mt-5 w-full" disabled={!ready} onClick={submit}>
        Schedule this plan
      </Button>
    </motion.section>
  );
}
