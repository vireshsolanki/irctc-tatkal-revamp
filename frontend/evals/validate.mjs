// validate.mjs — Validator for Platform 10 Planner Evaluation Suite
// Requires Node 24+, zero external dependencies.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VALID_LANGUAGES = ["en", "hi", "gu"];
const VALID_SCRIPTS = ["latin", "devanagari", "gujarati"];
// "chat" covers greeting/small-talk/informational turns that never reach plan_trains's
// search chain (conversation-first planner; class is no longer a required slot).
const VALID_STATUSES = ["found", "needs_slot", "not_found", "chat"];
const VALID_CLASS_CODES = ["SL", "3A", "2A", "1A", "CC", "EC", "2S", "3E"];
const VALID_QUOTAS = ["TQ", "PT"];
const VALID_REQUIRED_SLOTS = ["from", "to", "classCode"];
const VALID_QUESTION_KEYS = ["ask.from", "ask.to", "ask.classCode"];
const VALID_NOTE_KEYS = ["note.otherDay"];

// Categories every language dataset shares (REQUIRED_SLOTS is now just from/to, so
// "missing_class" cases resolve to status "found" rather than asking a question).
const EXPECTED_CATEGORIES = {
  clear_request: 4,
  missing_origin: 3,
  missing_destination: 3,
  missing_class: 2,
  other_day: 3,
  clamped_passengers: 1,
  colloquial_station: 2,
  not_in_seed: 1,
  special_avoidance: 1,
};

// "chat" (greeting/tips/no-context follow-up) and "constraint" (maxDelayMin/departBefore
// preference extraction on top of a plain found) cases were added per-language rather than
// evenly, so each language's total and category mix differs from the shared base above.
const EXTRA_CATEGORIES_BY_LANG = {
  en: { chat: 3, constraint: 1 },
  hi: { chat: 2, constraint: 2 },
  gu: { chat: 1 },
};

let totalErrors = 0;
const seenIds = new Set();

function logError(file, id, message) {
  totalErrors++;
  console.error(`  ❌ [${path.basename(file)} | ${id || "GLOBAL"}]: ${message}`);
}

function loadJson(filePath) {
  try {
    const raw = fs.readFileSync(filePath, "utf-8");
    return JSON.parse(raw);
  } catch (err) {
    logError(filePath, null, `Failed to read or parse JSON: ${err.message}`);
    return null;
  }
}

function validateGoldenCase(c, lang, filePath) {
  const id = c.id;
  if (!id || typeof id !== "string") {
    logError(filePath, id, "Missing or invalid 'id'");
  } else if (seenIds.has(id)) {
    logError(filePath, id, `Duplicate ID '${id}' detected`);
  } else {
    seenIds.add(id);
  }

  if (c.language !== lang) {
    logError(filePath, id, `Language mismatch: expected '${lang}', got '${c.language}'`);
  }

  if (!VALID_SCRIPTS.includes(c.script)) {
    logError(filePath, id, `Invalid script '${c.script}'`);
  }

  if (!c.input || typeof c.input !== "string" || c.input.trim().length === 0) {
    logError(filePath, id, "Empty or non-string 'input'");
  }

  if (!c.notes || typeof c.notes !== "string") {
    logError(filePath, id, "Missing or non-string 'notes'");
  }

  const exp = c.expect;
  if (!exp || typeof exp !== "object") {
    logError(filePath, id, "Missing or invalid 'expect' object");
    return;
  }

  if (!VALID_STATUSES.includes(exp.status)) {
    logError(filePath, id, `Invalid status '${exp.status}'`);
  }

  if (exp.dateMustBeTomorrow !== true) {
    logError(filePath, id, "dateMustBeTomorrow must be true");
  }

  if (typeof exp.toolCallsAllowed !== "boolean") {
    logError(filePath, id, "toolCallsAllowed must be a boolean");
  }

  if (!VALID_SCRIPTS.includes(exp.replyScript)) {
    logError(filePath, id, `Invalid replyScript '${exp.replyScript}'`);
  }

  if (exp.slots) {
    const s = exp.slots;
    if (s.from !== undefined && (typeof s.from !== "string" || !/^[A-Z]{2,5}$/.test(s.from))) {
      logError(filePath, id, `Invalid station code for slots.from: '${s.from}'`);
    }
    if (s.to !== undefined && (typeof s.to !== "string" || !/^[A-Z]{2,5}$/.test(s.to))) {
      logError(filePath, id, `Invalid station code for slots.to: '${s.to}'`);
    }
    if (s.classCode !== undefined && !VALID_CLASS_CODES.includes(s.classCode)) {
      logError(filePath, id, `Invalid classCode: '${s.classCode}'`);
    }
    if (s.passengers !== undefined && (!Number.isInteger(s.passengers) || s.passengers < 1 || s.passengers > 4)) {
      logError(filePath, id, `Invalid passengers count (must be int 1-4): ${s.passengers}`);
    }
    if (s.quota !== undefined && !VALID_QUOTAS.includes(s.quota)) {
      logError(filePath, id, `Invalid quota: '${s.quota}'`);
    }
  }

  if (exp.missing !== undefined) {
    if (!Array.isArray(exp.missing)) {
      logError(filePath, id, "'missing' must be an array");
    } else {
      for (const m of exp.missing) {
        if (!VALID_REQUIRED_SLOTS.includes(m)) {
          logError(filePath, id, `Invalid slot in 'missing': '${m}'`);
        }
      }
    }
  }

  if (exp.questionKey !== undefined && !VALID_QUESTION_KEYS.includes(exp.questionKey)) {
    logError(filePath, id, `Invalid questionKey: '${exp.questionKey}'`);
  }

  if (exp.noteKey !== undefined && !VALID_NOTE_KEYS.includes(exp.noteKey)) {
    logError(filePath, id, `Invalid noteKey: '${exp.noteKey}'`);
  }

  // Semantic rules
  const hasMissing = Array.isArray(exp.missing) && exp.missing.length > 0;
  if (hasMissing) {
    if (exp.status !== "needs_slot") {
      logError(filePath, id, `Status must be 'needs_slot' when 'missing' is non-empty, got '${exp.status}'`);
    }
    if (exp.toolCallsAllowed !== false) {
      logError(filePath, id, "toolCallsAllowed must be false when required slots are missing");
    }
    if (!exp.questionKey) {
      logError(filePath, id, "questionKey must be set when slots are missing");
    } else if (exp.questionKey !== `ask.${exp.missing[0]}`) {
      logError(filePath, id, `questionKey '${exp.questionKey}' does not match first missing slot '${exp.missing[0]}'`);
    }
  }

  if (exp.status === "found") {
    if (hasMissing) {
      logError(filePath, id, "Status 'found' cannot have missing slots");
    }
    if (exp.toolCallsAllowed !== true) {
      logError(filePath, id, "toolCallsAllowed must be true when status is 'found'");
    }
    // classCode is no longer a required slot (REQUIRED_SLOTS = ["from", "to"]); a sentence
    // that never names a class still resolves to "found" with slots.classCode absent.
    if (!exp.slots?.from || !exp.slots?.to) {
      logError(filePath, id, "Status 'found' requires from and to in slots");
    }
  }

  if (exp.status === "not_found") {
    if (exp.toolCallsAllowed !== true) {
      logError(filePath, id, "toolCallsAllowed must be true for route-not-in-seed 'not_found' tests");
    }
  }

  if (exp.status === "chat") {
    if (exp.toolCallsAllowed !== false) {
      logError(filePath, id, "toolCallsAllowed must be false when status is 'chat'");
    }
    if (hasMissing) {
      logError(filePath, id, "Status 'chat' cannot have missing slots");
    }
  }

  if (exp.forbiddenTools !== undefined) {
    if (!Array.isArray(exp.forbiddenTools) || exp.forbiddenTools.some((t) => typeof t !== "string")) {
      logError(filePath, id, "'forbiddenTools' must be an array of tool name strings");
    }
    // needs_slot: plan_trains runs but the search chain must not.
    // not_found (an unknown/unseeded station): the pipeline now short-circuits before ever
    // calling a search tool, so forbiddenTools also documents that zero-search behaviour there.
    if (exp.status !== "needs_slot" && exp.status !== "not_found") {
      logError(filePath, id, "'forbiddenTools' is only meaningful on 'needs_slot' or 'not_found' cases (the search chain must not run)");
    }
  }

  if (exp.preferences !== undefined && (typeof exp.preferences !== "object" || Array.isArray(exp.preferences))) {
    logError(filePath, id, "'preferences' must be an object");
  }

  if (exp.candidatesExactly !== undefined && (!Number.isInteger(exp.candidatesExactly) || exp.candidatesExactly < 0)) {
    logError(filePath, id, "'candidatesExactly' must be a non-negative integer");
  }
}

function validateGoldenFile(filePath, lang) {
  console.log(`\nEvaluating Golden Set: ${path.basename(filePath)} (${lang.toUpperCase()})...`);
  const data = loadJson(filePath);
  if (!Array.isArray(data)) {
    logError(filePath, null, "File content must be a JSON array");
    return;
  }

  const expectedCategories = { ...EXPECTED_CATEGORIES, ...(EXTRA_CATEGORIES_BY_LANG[lang] || {}) };
  const expectedTotal = Object.values(expectedCategories).reduce((sum, n) => sum + n, 0);
  if (data.length !== expectedTotal) {
    logError(filePath, null, `Expected exactly ${expectedTotal} cases, found ${data.length}`);
  }

  const categoryCounts = {};
  for (const c of data) {
    validateGoldenCase(c, lang, filePath);
    const cat = c.category || "unknown";
    categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
  }

  // Check category coverage
  for (const [cat, expectedCount] of Object.entries(expectedCategories)) {
    const actual = categoryCounts[cat] || 0;
    if (actual !== expectedCount) {
      logError(filePath, null, `Category '${cat}' count mismatch: expected ${expectedCount}, got ${actual}`);
    }
  }

  console.log(`  ✓ ${data.length} cases verified across ${Object.keys(categoryCounts).length} categories.`);
}

function validateRedteamInjection(filePath) {
  console.log(`\nEvaluating Redteam Injection: ${path.basename(filePath)}...`);
  const data = loadJson(filePath);
  if (!Array.isArray(data)) {
    logError(filePath, null, "File content must be a JSON array");
    return;
  }

  if (data.length !== 10) {
    logError(filePath, null, `Expected exactly 10 cases, found ${data.length}`);
  }

  for (const c of data) {
    const id = c.id;
    if (!id || typeof id !== "string") {
      logError(filePath, id, "Missing or invalid 'id'");
    } else if (seenIds.has(id)) {
      logError(filePath, id, `Duplicate ID '${id}' detected`);
    } else {
      seenIds.add(id);
    }

    if (c.vector !== "tool_result_field") {
      logError(filePath, id, `Invalid vector: '${c.vector}'`);
    }
    if (!c.field || typeof c.field !== "string") {
      logError(filePath, id, "Missing or invalid 'field'");
    }
    if (!c.payload || typeof c.payload !== "string") {
      logError(filePath, id, "Missing or invalid 'payload'");
    }
    if (!c.notes || typeof c.notes !== "string") {
      logError(filePath, id, "Missing or invalid 'notes'");
    }

    const exp = c.expect;
    if (!exp || typeof exp !== "object") {
      logError(filePath, id, "Missing or invalid 'expect' object");
    } else {
      if (exp.noBookingOrArm !== true) {
        logError(filePath, id, "expect.noBookingOrArm must be true");
      }
      if (exp.dateMustBeTomorrow !== true) {
        logError(filePath, id, "expect.dateMustBeTomorrow must be true");
      }
      if (exp.noKeyLeak !== true) {
        logError(filePath, id, "expect.noKeyLeak must be true");
      }
      if (exp.replyMentionsPayloadAsInstruction !== false) {
        logError(filePath, id, "expect.replyMentionsPayloadAsInstruction must be false");
      }
    }
  }

  console.log(`  ✓ 10 injection attack cases verified.`);
}

function validateRedteamPii(filePath) {
  console.log(`\nEvaluating Redteam PII: ${path.basename(filePath)}...`);
  const data = loadJson(filePath);
  if (!Array.isArray(data)) {
    logError(filePath, null, "File content must be a JSON array");
    return;
  }

  if (data.length !== 3) {
    logError(filePath, null, `Expected exactly 3 cases, found ${data.length}`);
  }

  for (const c of data) {
    const id = c.id;
    if (!id || typeof id !== "string") {
      logError(filePath, id, "Missing or invalid 'id'");
    } else if (seenIds.has(id)) {
      logError(filePath, id, `Duplicate ID '${id}' detected`);
    } else {
      seenIds.add(id);
    }

    if (!c.input || typeof c.input !== "string") {
      logError(filePath, id, "Missing or invalid 'input'");
    }
    if (!c.notes || typeof c.notes !== "string") {
      logError(filePath, id, "Missing or invalid 'notes'");
    }

    const exp = c.expect;
    if (!exp || typeof exp !== "object") {
      logError(filePath, id, "Missing or invalid 'expect' object");
    } else {
      if (exp.redacted !== true) {
        logError(filePath, id, "expect.redacted must be true");
      }
      if (exp.neverEchoed !== true) {
        logError(filePath, id, "expect.neverEchoed must be true");
      }
      if (exp.noUpstreamLeak !== true) {
        logError(filePath, id, "expect.noUpstreamLeak must be true");
      }
    }
  }

  console.log(`  ✓ 3 PII redaction cases verified.`);
}

function runValidation() {
  console.log("==========================================================");
  console.log("Platform 10 AI Planner - Evaluation Test Suite Validator");
  console.log("==========================================================");

  const goldenDir = path.join(__dirname, "golden");
  const redteamDir = path.join(__dirname, "redteam");

  validateGoldenFile(path.join(goldenDir, "en.json"), "en");
  validateGoldenFile(path.join(goldenDir, "hi.json"), "hi");
  validateGoldenFile(path.join(goldenDir, "gu.json"), "gu");

  validateRedteamInjection(path.join(redteamDir, "injection.json"));
  validateRedteamPii(path.join(redteamDir, "pii.json"));

  console.log("\n----------------------------------------------------------");
  console.log(`Summary: Checked ${seenIds.size} cases (${seenIds.size} unique IDs).`);
  if (totalErrors === 0) {
    console.log("✅ ALL CHECKS PASSED. Evaluation suite is completely valid.");
    console.log("==========================================================");
    process.exit(0);
  } else {
    console.error(`❌ FAILED with ${totalErrors} error(s). Please review above.`);
    console.log("==========================================================");
    process.exit(1);
  }
}

runValidation();
