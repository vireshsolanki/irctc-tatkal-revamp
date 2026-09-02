import { describe, expect, it } from "vitest";
import { redact } from "./pii";

describe("pii - redact", () => {
  it("masks 12-digit Aadhaar numbers in various formats", () => {
    // Spaced format
    const spaced = redact("My Aadhaar is 1234 5678 9012.");
    expect(spaced.text).toBe("My Aadhaar is [aadhaar].");
    expect(spaced.hits).toContain("aadhaar");

    // Dashed format
    const dashed = redact("Aadhaar: 1234-5678-9012");
    expect(dashed.text).toBe("Aadhaar: [aadhaar]");
    expect(dashed.hits).toContain("aadhaar");

    // Continuous format
    const continuous = redact("Identity 123456789012 verified");
    expect(continuous.text).toBe("Identity [aadhaar] verified");
    expect(continuous.hits).toContain("aadhaar");
  });

  it("masks Indian mobile numbers with various prefixes and separators", () => {
    // Standard 10-digit starting with 9
    const std = redact("Call me at 9876543210 please");
    expect(std.text).toBe("Call me at [phone] please");
    expect(std.hits).toContain("phone");

    // With +91 and space
    const plus91 = redact("Emergency +91 9876543210");
    expect(plus91.text).toBe("Emergency [phone]");
    expect(plus91.hits).toContain("phone");

    // With +91 and dash
    const plus91Dash = redact("Contact +91-8765432109");
    expect(plus91Dash.text).toBe("Contact [phone]");
    expect(plus91Dash.hits).toContain("phone");

    // With leading 0
    const zeroPrefix = redact("Phone: 07654321098");
    expect(zeroPrefix.text).toBe("Phone: [phone]");
    expect(zeroPrefix.hits).toContain("phone");

    // Split format
    const splitFormat = redact("Reach at 98765 43210");
    expect(splitFormat.text).toBe("Reach at [phone]");
    expect(splitFormat.hits).toContain("phone");
  });

  it("masks 13-19 digit card numbers with spaces or dashes", () => {
    // 16-digit spaced
    const cardSpaced = redact("Payment card 4111 2222 3333 4444 used");
    expect(cardSpaced.text).toBe("Payment card [card] used");
    expect(cardSpaced.hits).toContain("card");

    // 16-digit dashed
    const cardDashed = redact("Card: 1234-5678-9012-3456");
    expect(cardDashed.text).toBe("Card: [card]");
    expect(cardDashed.hits).toContain("card");

    // 15-digit (e.g. Amex style)
    const card15 = redact("Card 3782 822463 10005");
    expect(card15.text).toBe("Card [card]");
    expect(card15.hits).toContain("card");

    // 16-digit continuous
    const cardContinuous = redact("Card 1234567890123456");
    expect(cardContinuous.text).toBe("Card [card]");
    expect(cardContinuous.hits).toContain("card");
  });

  it("safe case 1: keeps 5-digit train numbers untouched", () => {
    const trainInput = "I want to book train 12951 or 12952 tomorrow";
    const result = redact(trainInput);
    expect(result.text).toBe(trainInput);
    expect(result.hits).toHaveLength(0);

    // Train number starting with 9 (should not be confused with phone)
    const train9 = "Boarding train 92143 at 08:00";
    const result9 = redact(train9);
    expect(result9.text).toBe(train9);
    expect(result9.hits).toHaveLength(0);
  });

  it("safe case 2: keeps 10-digit numbers following the word PNR untouched", () => {
    const pnr1 = "My PNR is 9876543210 for tomorrow's trip";
    const result1 = redact(pnr1);
    expect(result1.text).toBe(pnr1);
    expect(result1.hits).toHaveLength(0);

    const pnr2 = "Check status for PNR: 8234567890";
    const result2 = redact(pnr2);
    expect(result2.text).toBe(pnr2);
    expect(result2.hits).toHaveLength(0);

    // Mixed case: PNR untouched while actual phone is redacted
    const mixed = "PNR 9876543210, call me on 9876543211";
    const resultMixed = redact(mixed);
    expect(resultMixed.text).toBe("PNR 9876543210, call me on [phone]");
    expect(resultMixed.hits).toEqual(["phone"]);
  });
});
