import type { BookingResult, Passenger } from "./contract";

export type MemberStatus = "confirmed" | "waitlisted" | "soldout" | "error";

export interface GroupMember {
  passenger: Passenger;
  status: MemberStatus;
  result?: BookingResult;
  waitlistPosition?: number;
  ms?: number;
  respondedAt?: number;
  error?: string;
}

export type GroupState = "confirmed" | "partial" | "waitlisted" | "soldout" | "error";

export interface GroupBooking {
  members: GroupMember[];
  primaryPnr?: string;
  state: GroupState;
}

export function deriveGroupState(members: GroupMember[]): GroupState {
  if (!members.length) return "error";
  const confirmed = members.filter((member) => member.status === "confirmed").length;
  const waitlisted = members.some((member) => member.status === "waitlisted");
  const soldout = members.filter((member) => member.status === "soldout").length;

  if (confirmed === members.length) return "confirmed";
  if (confirmed > 0) return "partial";
  if (waitlisted) return "waitlisted";
  if (soldout === members.length) return "soldout";
  return "error";
}

export function fixtureGroup(
  passengers: Passenger[],
  kind: "confirmed" | "partial" | "waitlisted",
  base: Pick<BookingResult, "trainId" | "classCode" | "date" | "quota" | "fare">
): GroupBooking {
  const members = passengers.map((passenger, index) => {
    const confirmed = kind === "confirmed" || (kind === "partial" && index === 0);
    const result: BookingResult = {
      ...base,
      pnr: `PNRDEMO${index + 1}`,
      passengerCount: 1,
      status: confirmed ? "confirmed" : "waitlisted",
      coach: confirmed ? "S1" : "",
      berth: confirmed ? 23 + index : 0,
      ...(confirmed ? {} : { waitlistPosition: kind === "partial" ? index + 1 : index + 1 }),
      bookedAt: Date.now(),
    };
    return {
      passenger,
      status: confirmed ? ("confirmed" as const) : ("waitlisted" as const),
      result,
      ...(confirmed ? {} : { waitlistPosition: result.waitlistPosition }),
    };
  });

  const primaryPnr = members.find((member) => member.status === "confirmed")?.result?.pnr ?? members[0]?.result?.pnr;
  return { members, primaryPnr, state: kind };
}
