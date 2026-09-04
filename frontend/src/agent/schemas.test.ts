import { describe, expect, it } from "vitest";
import { ReliabilityRecordSchema } from "./schemas";
import { reliabilityRecords } from "@/fixtures/agent";

describe("schemas - ReliabilityRecordSchema", () => {
  it("parses live backend record with worstSegment object", () => {
    // Exact JSON from: curl -s http://localhost:8090/api/trains/12902/reliability
    // {"trainNumber":"12902","category":"superfast","isSpecial":false,"avgDelayMin":28,"p90DelayMin":54,"onTimePct30d":74.7,"seasonalRisk":{"fogDecJan":1.2,"monsoonJunSep":1.6,"festivalOctNov":1.5},"worstSegment":{"from":"CVJ","to":"BRRD","reason":"monsoon_caution"},"sampleDays":90,"asOf":"2026-09-03T00:00:00+05:30","source":"synthetic-v1","illustrative":true}
    const rawCurl = {
      resultId: "rel-12902",
      trainNumber: "12902",
      category: "superfast",
      isSpecial: false,
      avgDelayMin: 28,
      p90DelayMin: 54,
      onTimePct30d: 74.7,
      seasonalRisk: { fogDecJan: 1.2, monsoonJunSep: 1.6, festivalOctNov: 1.5 },
      worstSegment: { from: "CVJ", to: "BRRD", reason: "monsoon_caution" },
      sampleDays: 90,
      asOf: "2026-09-03T00:00:00+05:30",
      source: "synthetic-v1" as const,
      illustrative: true as const,
    };

    const parsed = ReliabilityRecordSchema.parse(rawCurl);
    expect(parsed.resultId).toBe("rel-12902");
    expect(parsed.trainNumber).toBe("12902");
    expect(parsed.worstSegment).toEqual({
      from: "CVJ",
      to: "BRRD",
      reason: "monsoon_caution",
    });
  });

  it("parses fixture records with string worstSegment or undefined", () => {
    for (const [trainNumber, record] of Object.entries(reliabilityRecords)) {
      const parsed = ReliabilityRecordSchema.parse(record);
      expect(parsed.trainNumber).toBe(trainNumber);
    }
  });
});
