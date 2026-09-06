import { Fragment } from "react";
import type { FragmentationResponse } from "@/lib/contract";

export function BerthCalendar({ data }: { data: FragmentationResponse }) {
  const coaches = Array.from(new Set(data.rows.map((row) => row.coach)));

  return (
    <section className="overflow-hidden rounded-card border border-hairline bg-surface shadow-level-1">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline px-5 py-4">
        <div>
          <h2 className="text-base font-semibold text-ink">Berth fragmentation</h2>
          <p className="mt-1 text-xs text-muted">{data.rows.length} berths · {data.legs.length} legs · illustrative</p>
        </div>
        <p className="flex items-center gap-2 text-xs text-muted">
          <span className="h-4 w-4 rounded-sm border border-hairline bg-rail" aria-hidden="true" /> filled = booked leg
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-10 whitespace-nowrap bg-surface px-3 py-2 text-left text-[13px] font-medium text-muted">Coach / seat</th>
              {data.legs.map((leg) => (
                <th key={leg} scope="col" className="min-w-16 border-l border-hairline px-2 py-2 text-center text-[13px] font-medium text-muted">{leg}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {coaches.map((coach) => (
              <Fragment key={coach}>
                <tr>
                  <td colSpan={data.legs.length + 1} className="border-t border-hairline bg-canvas px-3 py-1.5 text-xs font-bold text-ink">Coach {coach}</td>
                </tr>
                {data.rows.filter((row) => row.coach === coach).map((row) => (
                  <tr key={row.berth}>
                    <th scope="row" className="sticky left-0 z-10 whitespace-nowrap border-t border-hairline bg-surface px-3 py-2 text-left text-xs font-medium text-ink">{row.coach} · seat {row.seat}</th>
                    {row.occupancy.split("").map((value, index) => (
                      <td key={index} className="border-l border-t border-hairline p-1 text-center">
                        <span
                          className={`inline-block h-4 w-4 rounded-sm border border-hairline ${value === "1" ? "bg-rail" : "bg-canvas"}`}
                          title={`${data.legs[index]} · ${value === "1" ? "booked" : "free"}`}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
