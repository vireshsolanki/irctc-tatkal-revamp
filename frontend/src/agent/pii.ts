export type PiiHit = "aadhaar" | "phone" | "card";

export interface RedactResult {
  text: string;
  hits: Array<PiiHit>;
}

export function redact(text: string): RedactResult {
  if (!text) {
    return { text: "", hits: [] };
  }

  const hits: PiiHit[] = [];

  // 1. Protect 10-digit numbers that follow the word PNR
  const pnrTokens: string[] = [];
  const protectedText = text.replace(
    /\b(pnr(?:\s+(?:no\.?|number|is))*\s*[:#=-]?\s*)(\d{10})\b/gi,
    (_, prefix, digits) => {
      const token = `__PNR_SAFE_${pnrTokens.length}__`;
      pnrTokens.push(digits);
      return `${prefix}${token}`;
    },
  );

  let currentText = protectedText;

  // 2. Redact Card numbers (13–19 digits, spaces/dashes allowed)
  const cardRegex = /(?:(?<=^|[^\d])(?:\d[ -]?){12,18}\d(?=[^\d]|$))/g;
  currentText = currentText.replace(cardRegex, (match) => {
    const digits = match.replace(/[ -]/g, "");
    if (digits.length >= 13 && digits.length <= 19) {
      if (!hits.includes("card")) {
        hits.push("card");
      }
      return "[card]";
    }
    return match;
  });

  // 3. Redact Aadhaar (12-digit Aadhaar-shaped numbers: 12 continuous digits, or 4-4-4 with space/dash)
  const aadhaarRegex = /(?:(?<=^|[^\d])(?:\d{4}[ -]\d{4}[ -]\d{4}|\d{12})(?=[^\d]|$))/g;
  currentText = currentText.replace(aadhaarRegex, (match) => {
    const digits = match.replace(/[ -]/g, "");
    if (digits.length === 12) {
      if (!hits.includes("aadhaar")) {
        hits.push("aadhaar");
      }
      return "[aadhaar]";
    }
    return match;
  });

  // 4. Redact Indian mobiles (+91/0 optional, 10 digits starting 6–9)
  const phoneRegex = /(?:(?<=^|[^\w+])(?:\+91[\s-]?|0)?[6-9](?:\d{9}|\d{4}[\s-]\d{5})(?=[^\d]|$))/g;
  currentText = currentText.replace(phoneRegex, () => {
    if (!hits.includes("phone")) {
      hits.push("phone");
    }
    return "[phone]";
  });

  // 5. Restore protected PNR numbers
  currentText = currentText.replace(/__PNR_SAFE_(\d+)__/g, (_, idx) => pnrTokens[Number(idx)]);

  return {
    text: currentText,
    hits,
  };
}
