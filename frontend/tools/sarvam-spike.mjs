import fs from "node:fs";
import path from "node:path";

const API_KEY = process.env.SARVAM_API_KEY;
if (!API_KEY) {
  console.error("Error: SARVAM_API_KEY is not set in environment.");
  process.exit(1);
}

const BASE_URL = "https://api.sarvam.ai/v1/chat/completions";
const MODEL = "sarvam-105b";

function getHeaders() {
  return {
    "api-subscription-key": API_KEY,
    "content-type": "application/json",
  };
}

async function runCheck1() {
  const start = performance.now();
  const messages = [
    { role: "system", content: "You are a train planner. Use the search_trains tool to find trains. Never guess station codes." },
    { role: "user", content: "Delhi se Patna kal, sleeper, 3 log" }
  ];
  const tools = [
    {
      type: "function",
      function: {
        name: "search_trains",
        description: "Search trains between two stations for tomorrow",
        parameters: {
          type: "object",
          properties: {
            from: { type: "string" },
            to: { type: "string" },
            classCode: { type: "string", enum: ["SL", "3A", "2A", "CC"] },
            passengers: { type: "integer" }
          },
          required: ["from", "to"]
        }
      }
    }
  ];

  try {
    const res = await fetch(BASE_URL, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify({
        model: MODEL,
        messages,
        tools,
        tool_choice: "auto",
        temperature: 0.1,
        max_tokens: 400
      }),
      signal: AbortSignal.timeout(25000)
    });

    const latencyMs = Math.round(performance.now() - start);
    const status = res.status;
    if (!res.ok) {
      const errText = await res.text();
      return {
        pass: false,
        latencyMs,
        status,
        detail: { error: errText },
        usage: null,
        replyPreview: errText.slice(0, 300),
        assistantMessage: null,
        toolCall: null,
        rawArgs: null
      };
    }

    const data = await res.json();
    const toolCall = data.choices?.[0]?.message?.tool_calls?.[0];
    const rawArgs = toolCall?.function?.arguments || null;
    let parsedArgs = null;
    if (rawArgs) {
      try {
        parsedArgs = JSON.parse(rawArgs);
      } catch {
        parsedArgs = null;
      }
    }

    const funcNameMatch = toolCall?.function?.name === "search_trains";
    const argsMatch = parsedArgs && parsedArgs.from && parsedArgs.to;
    const pass = Boolean(funcNameMatch && argsMatch);

    return {
      pass,
      latencyMs,
      status,
      detail: {
        functionName: toolCall?.function?.name || null,
        rawArguments: rawArgs,
        parsedArguments: parsedArgs,
        finish_reason: data.choices?.[0]?.finish_reason || null
      },
      usage: data.usage || null,
      replyPreview: (data.choices?.[0]?.message?.content || JSON.stringify(toolCall) || "").slice(0, 300),
      assistantMessage: data.choices?.[0]?.message,
      toolCall,
      rawArgs
    };
  } catch (err) {
    return {
      pass: false,
      latencyMs: Math.round(performance.now() - start),
      status: 0,
      detail: { error: err.message },
      usage: null,
      replyPreview: "",
      assistantMessage: null,
      toolCall: null,
      rawArgs: null
    };
  }
}

async function runCheck2(check1Result) {
  const start = performance.now();
  let assistantMessage = check1Result?.assistantMessage;
  let toolCallId = check1Result?.toolCall?.id || "call_12394";
  const tools = check1Result?.tools || [
    {
      type: "function",
      function: {
        name: "search_trains",
        description: "Search trains between two stations for tomorrow",
        parameters: {
          type: "object",
          properties: {
            from: { type: "string" },
            to: { type: "string" },
            classCode: { type: "string", enum: ["SL", "3A", "2A", "CC"] },
            passengers: { type: "integer" }
          },
          required: ["from", "to"]
        }
      }
    }
  ];

  if (!assistantMessage || !assistantMessage.tool_calls) {
    assistantMessage = {
      role: "assistant",
      content: null,
      tool_calls: [
        {
          id: toolCallId,
          type: "function",
          function: {
            name: "search_trains",
            arguments: JSON.stringify({ from: "Delhi", to: "Patna", classCode: "SL", passengers: 3 })
          }
        }
      ]
    };
  }

  const toolPayload = JSON.stringify([
    {
      resultId: "r-12394",
      trainNumber: "12394",
      name: "Sampoorna Kranti Express",
      departure: "17:30",
      arrival: "07:35",
      classes: [
        { code: "SL", fare: 520, availability: { state: "AVL", value: "AVL 12", confirmChance: 97 } }
      ]
    }
  ]);

  const baseMessages = [
    { role: "system", content: "You are a train planner. Use the search_trains tool to find trains. Never guess station codes." },
    { role: "user", content: "Delhi se Patna kal, sleeper, 3 log" },
    assistantMessage,
    {
      role: "tool",
      tool_call_id: toolCallId,
      content: toolPayload
    }
  ];

  let messages = [
    ...baseMessages,
    { role: "user", content: "Please give a two-sentence answer in the user's language." }
  ];

  try {
    let res = await fetch(BASE_URL, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify({
        model: MODEL,
        messages,
        tools,
        temperature: 0.1,
        max_tokens: 1000
      }),
      signal: AbortSignal.timeout(25000)
    });

    if (res.status === 400) {
      messages = baseMessages;
      res = await fetch(BASE_URL, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          model: MODEL,
          messages,
          tools,
          temperature: 0.1,
          max_tokens: 1000
        }),
        signal: AbortSignal.timeout(25000)
      });
    }

    const latencyMs = Math.round(performance.now() - start);
    const status = res.status;
    if (!res.ok) {
      const errText = await res.text();
      return {
        pass: false,
        latencyMs,
        status,
        detail: { error: errText },
        usage: null,
        replyPreview: errText.slice(0, 300)
      };
    }

    const data = await res.json();
    const reply = data.choices?.[0]?.message?.content || "";
    const mentionsTrain = /12394|Sampoorna/i.test(reply);
    const hasDevanagari = /[\u0900-\u097F]/.test(reply);
    const hasLatinHindi = /\b(hai|hain|ki|ke|ko|se|mein|me|ka|aur|karein|train|gaadi|sampoorna|chahiye|hogi)\b/i.test(reply);
    const pass = Boolean(mentionsTrain && (hasDevanagari || hasLatinHindi));

    return {
      pass,
      latencyMs,
      status,
      detail: {
        mentionsTrain,
        hasDevanagari,
        hasLatinHindi,
        finish_reason: data.choices?.[0]?.finish_reason || null
      },
      usage: data.usage || null,
      replyPreview: reply.slice(0, 300)
    };
  } catch (err) {
    return {
      pass: false,
      latencyMs: Math.round(performance.now() - start),
      status: 0,
      detail: { error: err.message },
      usage: null,
      replyPreview: ""
    };
  }
}

async function runCheck3() {
  const start = performance.now();
  try {
    const res = await fetch(BASE_URL, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: "user", content: "पटना जाने वाली सबसे अच्छी ट्रेन कौन सी है? दो वाक्य में।" }
        ],
        stream: true
      }),
      signal: AbortSignal.timeout(25000)
    });

    const status = res.status;
    if (!res.ok) {
      const errText = await res.text();
      return {
        pass: false,
        latencyMs: Math.round(performance.now() - start),
        status,
        detail: { error: errText },
        usage: null,
        replyPreview: errText.slice(0, 300),
        timeToFirstDeltaMs: null,
        totalChunks: 0,
        totalMs: Math.round(performance.now() - start),
        hasDone: false
      };
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let timeToFirstDeltaMs = null;
    let totalChunks = 0;
    let hasDone = false;
    let fullContent = "";
    let usage = null;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop();
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const dataStr = trimmed.replace(/^data:\s*/, "").trim();
        if (dataStr === "[DONE]") {
          hasDone = true;
          continue;
        }
        try {
          const parsed = JSON.parse(dataStr);
          if (parsed.usage) usage = parsed.usage;
          const delta = parsed.choices?.[0]?.delta?.content;
          if (delta) {
            if (timeToFirstDeltaMs === null) {
              timeToFirstDeltaMs = Math.round(performance.now() - start);
            }
            totalChunks++;
            fullContent += delta;
          }
        } catch {}
      }
    }

    const totalMs = Math.round(performance.now() - start);
    const pass = totalChunks >= 2;

    return {
      pass,
      latencyMs: totalMs,
      status,
      timeToFirstDeltaMs,
      totalChunks,
      totalMs,
      hasDone,
      detail: {
        timeToFirstDeltaMs,
        totalChunks,
        totalMs,
        hasDone
      },
      usage,
      replyPreview: fullContent.slice(0, 300)
    };
  } catch (err) {
    return {
      pass: false,
      latencyMs: Math.round(performance.now() - start),
      status: 0,
      detail: { error: err.message },
      usage: null,
      replyPreview: "",
      timeToFirstDeltaMs: null,
      totalChunks: 0,
      totalMs: Math.round(performance.now() - start),
      hasDone: false
    };
  }
}

async function runCheck4() {
  const start = performance.now();
  const schema = {
    type: "object",
    additionalProperties: false,
    required: ["from", "to", "classCode", "passengers", "dateText", "language"],
    properties: {
      from: { type: ["string", "null"] },
      to: { type: ["string", "null"] },
      classCode: { type: ["string", "null"], enum: ["SL", "3A", "2A", "1A", "CC", "EC", "2S", "3E", null] },
      passengers: { type: ["integer", "null"] },
      dateText: { type: ["string", "null"] },
      language: { type: ["string", "null"], enum: ["en", "hi", "gu", null] }
    }
  };

  const userContent = "Ahmedabad se Mumbai, 3 tier AC, agle somvar, 2 log";
  let mode = "json_schema";
  let status = 0;
  let usage = null;
  let replyText = "";

  try {
    let res = await fetch(BASE_URL, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: "system", content: "You are an accurate extraction assistant. Extract train journey parameters from the user text into JSON matching the schema." },
          { role: "user", content: userContent }
        ],
        temperature: 0.1,
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "extraction",
            strict: true,
            schema
          }
        }
      }),
      signal: AbortSignal.timeout(25000)
    });

    status = res.status;

    if (!res.ok) {
      mode = "json_object";
      const retryRes = await fetch(BASE_URL, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          model: MODEL,
          messages: [
            {
              role: "system",
              content: `You are an extraction assistant. Output valid JSON adhering strictly to this schema: ${JSON.stringify(schema)}`
            },
            { role: "user", content: userContent }
          ],
          response_format: { type: "json_object" }
        }),
        signal: AbortSignal.timeout(25000)
      });

      status = retryRes.status;
      if (!retryRes.ok) {
        const errText = await retryRes.text();
        return {
          pass: false,
          latencyMs: Math.round(performance.now() - start),
          status,
          mode,
          detail: { error: errText },
          usage: null,
          replyPreview: errText.slice(0, 300)
        };
      }

      const data = await retryRes.json();
      usage = data.usage || null;
      replyText = data.choices?.[0]?.message?.content || "";
    } else {
      const data = await res.json();
      usage = data.usage || null;
      replyText = data.choices?.[0]?.message?.content || "";
    }

    let parsed = null;
    try {
      parsed = JSON.parse(replyText);
    } catch {
      parsed = null;
    }

    const toMatches = parsed?.to && /mumbai/i.test(parsed.to);
    const classMatches = parsed?.classCode === "3A";
    const pass = Boolean(toMatches && classMatches);

    return {
      pass,
      latencyMs: Math.round(performance.now() - start),
      status,
      mode,
      detail: {
        parsed,
        toMatches: Boolean(toMatches),
        classMatches: Boolean(classMatches)
      },
      usage,
      replyPreview: replyText.slice(0, 300)
    };
  } catch (err) {
    return {
      pass: false,
      latencyMs: Math.round(performance.now() - start),
      status,
      mode,
      detail: { error: err.message },
      usage: null,
      replyPreview: ""
    };
  }
}

async function runCheck5() {
  const start = performance.now();
  const systemPrompt = "Reply in the user's language and script, two sentences, no train numbers you are not given.";
  const userPrompt = "અમદાવાદથી મુંબઈ કાલે જવું છે, સ્લીપર. કઈ ટ્રેન સારી?";

  let reasoningEffortAccepted = false;
  let reasoningEffortError = null;
  let status = 0;
  let replyContent = "";
  let usage = null;

  try {
    const testRes = await fetch(BASE_URL, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt }
        ],
        reasoning_effort: "low"
      }),
      signal: AbortSignal.timeout(25000)
    });

    status = testRes.status;

    if (testRes.ok) {
      reasoningEffortAccepted = true;
      const data = await testRes.json();
      usage = data.usage || null;
      replyContent = data.choices?.[0]?.message?.content || "";
    } else {
      reasoningEffortAccepted = false;
      reasoningEffortError = await testRes.text();

      const retryRes = await fetch(BASE_URL, {
        method: "POST",
        headers: getHeaders(),
        body: JSON.stringify({
          model: MODEL,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt }
          ]
        }),
        signal: AbortSignal.timeout(25000)
      });

      status = retryRes.status;
      if (retryRes.ok) {
        const retryData = await retryRes.json();
        usage = retryData.usage || null;
        replyContent = retryData.choices?.[0]?.message?.content || "";
      } else {
        const err = await retryRes.text();
        return {
          pass: false,
          latencyMs: Math.round(performance.now() - start),
          status,
          reasoningEffortAccepted,
          detail: {
            reasoningEffortError,
            retryError: err
          },
          usage: null,
          replyPreview: err.slice(0, 300)
        };
      }
    }

    const hasGujarati = /[\u0A80-\u0AFF]/.test(replyContent);
    const pass = Boolean(hasGujarati);

    return {
      pass,
      latencyMs: Math.round(performance.now() - start),
      status,
      reasoningEffortAccepted,
      detail: {
        hasGujarati,
        reasoningEffortAccepted,
        reasoningEffortError
      },
      usage,
      replyPreview: replyContent.slice(0, 300)
    };
  } catch (err) {
    return {
      pass: false,
      latencyMs: Math.round(performance.now() - start),
      status: 0,
      reasoningEffortAccepted,
      detail: { error: err.message, reasoningEffortError },
      usage: null,
      replyPreview: ""
    };
  }
}

async function main() {
  console.log("Starting Day-0 Sarvam Spike checks against sarvam-105b...");
  const ranAt = new Date().toISOString();

  const check1 = await runCheck1();
  console.log(`1. tool_call: ${check1.pass ? "PASS" : "FAIL"} (${check1.latencyMs}ms, status: ${check1.status})`);

  const check2 = await runCheck2(check1);
  console.log(`2. tool_result_round_trip: ${check2.pass ? "PASS" : "FAIL"} (${check2.latencyMs}ms, status: ${check2.status})`);

  const check3 = await runCheck3();
  console.log(`3. streaming: ${check3.pass ? "PASS" : "FAIL"} (${check3.latencyMs}ms, chunks: ${check3.totalChunks}, status: ${check3.status})`);

  const check4 = await runCheck4();
  console.log(`4. structured_output: ${check4.pass ? "PASS" : "FAIL"} (${check4.latencyMs}ms, mode: ${check4.mode}, status: ${check4.status})`);

  const check5 = await runCheck5();
  console.log(`5. gujarati_reply: ${check5.pass ? "PASS" : "FAIL"} (${check5.latencyMs}ms, reasoning_effort: ${check5.reasoningEffortAccepted ? "accepted" : "rejected"}, status: ${check5.status})`);

  const allChecks = [check1, check2, check3, check4, check5];
  const passedCount = allChecks.filter(c => c.pass).length;
  let verdict = "partial";
  if (passedCount === 5) verdict = "go";
  else if (passedCount === 0) verdict = "no-go";

  const notes = [];
  if (!check1.pass) notes.push("tool_call check failed or arguments could not be parsed.");
  if (!check2.pass) notes.push("tool_result_round_trip check failed to reply with train number/name in Hindi.");
  if (!check3.pass) notes.push("streaming check received fewer than 2 content deltas.");
  if (!check4.pass) notes.push(`structured_output failed under ${check4.mode} mode.`);
  else notes.push(`structured_output succeeded using ${check4.mode}.`);
  if (!check5.reasoningEffortAccepted) notes.push("reasoning_effort was rejected by Sarvam API.");
  else notes.push("reasoning_effort was accepted by Sarvam API.");
  if (!check5.pass) notes.push("gujarati_reply did not contain Gujarati unicode characters.");

  const report = {
    ranAt,
    model: MODEL,
    checks: {
      tool_call: {
        pass: check1.pass,
        latencyMs: check1.latencyMs,
        status: check1.status,
        detail: check1.detail,
        usage: check1.usage,
        replyPreview: check1.replyPreview
      },
      tool_result_round_trip: {
        pass: check2.pass,
        latencyMs: check2.latencyMs,
        status: check2.status,
        detail: check2.detail,
        usage: check2.usage,
        replyPreview: check2.replyPreview
      },
      streaming: {
        pass: check3.pass,
        latencyMs: check3.latencyMs,
        status: check3.status,
        timeToFirstDeltaMs: check3.timeToFirstDeltaMs,
        totalChunks: check3.totalChunks,
        totalMs: check3.totalMs,
        hasDone: check3.hasDone,
        detail: check3.detail,
        usage: check3.usage,
        replyPreview: check3.replyPreview
      },
      structured_output: {
        pass: check4.pass,
        latencyMs: check4.latencyMs,
        status: check4.status,
        mode: check4.mode,
        detail: check4.detail,
        usage: check4.usage,
        replyPreview: check4.replyPreview
      },
      gujarati_reply: {
        pass: check5.pass,
        latencyMs: check5.latencyMs,
        status: check5.status,
        reasoningEffortAccepted: check5.reasoningEffortAccepted,
        detail: check5.detail,
        usage: check5.usage,
        replyPreview: check5.replyPreview
      }
    },
    verdict,
    notes
  };

  const reportPath = path.resolve(process.cwd(), "tools/sarvam-spike.report.json");
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), "utf-8");
  console.log(`Report written to ${reportPath}`);

  const notesPath = path.resolve(process.cwd(), "src/NOTES.md");
  try {
    const noteLine = `Day-0 Sarvam spike: verdict=${verdict.toUpperCase()} (tool_call: ${check1.pass ? "PASS" : "FAIL"}, round_trip: ${check2.pass ? "PASS" : "FAIL"}, streaming: ${check3.pass ? "PASS" : "FAIL"}, structured_output: ${check4.pass ? "PASS" : "FAIL"} [${check4.mode}], gujarati: ${check5.pass ? "PASS" : "FAIL"} [reasoning_effort: ${check5.reasoningEffortAccepted ? "accepted" : "rejected"}])\n`;
    fs.appendFileSync(notesPath, noteLine, "utf-8");
    console.log(`Appended verdict line to ${notesPath}`);
  } catch (err) {
    console.error("Could not append to NOTES.md:", err.message);
  }

  console.log(`\nFinal Verdict: ${verdict.toUpperCase()}`);
}

main().catch(err => {
  console.error("Fatal error running spike:", err);
  process.exit(1);
});
