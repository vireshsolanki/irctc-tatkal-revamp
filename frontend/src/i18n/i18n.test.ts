import { describe, it, expect } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import { missingKeys } from "./index";
import { common } from "./common";
import { landing } from "./landing";
import { planner } from "./planner";

describe("i18n completeness and validity", () => {
  const allEn: Record<string, string> = {
    ...common.en,
    ...landing.en,
    ...planner.en,
  };
  const allHi: Record<string, string> = {
    ...common.hi,
    ...landing.hi,
    ...planner.hi,
  };
  const allGu: Record<string, string> = {
    ...common.gu,
    ...landing.gu,
    ...planner.gu,
  };

  // (a) missingKeys("hi") and missingKeys("gu") are empty arrays
  it("has no missing keys in Hindi or Gujarati", () => {
    const missingHi = missingKeys("hi");
    const missingGu = missingKeys("gu");
    expect(missingHi, `Missing Hindi keys: ${missingHi.join(", ")}`).toEqual([]);
    expect(missingGu, `Missing Gujarati keys: ${missingGu.join(", ")}`).toEqual([]);
  });

  // (b) every dotted key found by the grep above (pattern /^[a-z]+\.[A-Za-z0-9._]+$/)
  // exists in the English dictionary — list any offenders in the assertion message
  it("defines every dotted key used by components in the English dictionary", () => {
    const targetDirs = [
      path.resolve(__dirname, "../components"),
      path.resolve(__dirname, "../app"),
    ];

    function walkDir(dir: string, fileList: string[] = []): string[] {
      if (!fs.existsSync(dir)) return fileList;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walkDir(fullPath, fileList);
        } else if (/\.(tsx?|jsx?)$/.test(entry.name)) {
          fileList.push(fullPath);
        }
      }
      return fileList;
    }

    const files = targetDirs.flatMap((d) => walkDir(d));
    const grepPattern = /t\("([a-z]+\.[A-Za-z0-9._]+)"/g;
    const keyPattern = /^[a-z]+\.[A-Za-z0-9._]+$/;

    const usedKeys = new Set<string>();
    for (const file of files) {
      const content = fs.readFileSync(file, "utf-8");
      let match: RegExpExecArray | null;
      while ((match = grepPattern.exec(content)) !== null) {
        const key = match[1];
        if (keyPattern.test(key)) {
          usedKeys.add(key);
        }
      }
    }

    const missingInEnglish: string[] = [];
    for (const key of usedKeys) {
      if (!(key in allEn)) {
        missingInEnglish.push(key);
      }
    }

    expect(
      missingInEnglish,
      `Dotted keys used in components but missing in English dictionary: ${missingInEnglish.join(", ")}`
    ).toEqual([]);
  });

  // (c) every value containing {name} placeholders has the same placeholder set in all three languages
  it("has consistent {name} placeholders across English, Hindi, and Gujarati", () => {
    function extractPlaceholders(value: string): string[] {
      const matches = value.match(/\{(\w+)\}/g);
      if (!matches) return [];
      return Array.from(new Set(matches)).sort();
    }

    for (const key of Object.keys(allEn)) {
      const enPlaceholders = extractPlaceholders(allEn[key]);
      const hiPlaceholders = extractPlaceholders(allHi[key] ?? "");
      const guPlaceholders = extractPlaceholders(allGu[key] ?? "");

      expect(
        hiPlaceholders,
        `Placeholder mismatch for key "${key}" between EN and HI: expected ${JSON.stringify(enPlaceholders)}, got ${JSON.stringify(hiPlaceholders)}`
      ).toEqual(enPlaceholders);

      expect(
        guPlaceholders,
        `Placeholder mismatch for key "${key}" between EN and GU: expected ${JSON.stringify(enPlaceholders)}, got ${JSON.stringify(guPlaceholders)}`
      ).toEqual(enPlaceholders);
    }
  });

  // (d) no Hindi value contains Gujarati script and vice versa (Unicode ranges U+0900–097F vs U+0A80–0AFF),
  // except keys under lang. and landing.example.
  it("does not mix Devanagari and Gujarati scripts across translations (except lang. and landing.example.)", () => {
    const devanagariRegex = /[\u0900-\u097F]/;
    const gujaratiRegex = /[\u0A80-\u0AFF]/;

    const isExcluded = (key: string) =>
      key.startsWith("lang.") || key.startsWith("landing.example.");

    const hiOffenders: { key: string; val: string }[] = [];
    for (const [key, val] of Object.entries(allHi)) {
      if (isExcluded(key)) continue;
      if (gujaratiRegex.test(val)) {
        hiOffenders.push({ key, val });
      }
    }

    const guOffenders: { key: string; val: string }[] = [];
    for (const [key, val] of Object.entries(allGu)) {
      if (isExcluded(key)) continue;
      if (devanagariRegex.test(val)) {
        guOffenders.push({ key, val });
      }
    }

    expect(
      hiOffenders,
      `Hindi values containing Gujarati characters: ${JSON.stringify(hiOffenders)}`
    ).toEqual([]);

    expect(
      guOffenders,
      `Gujarati values containing Devanagari characters: ${JSON.stringify(guOffenders)}`
    ).toEqual([]);
  });
});
