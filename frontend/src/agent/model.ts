// Server-only: must never be imported from a client component.
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

export const sarvam = createOpenAICompatible({
  name: "sarvam",
  baseURL: "https://api.sarvam.ai/v1",
  apiKey: process.env.SARVAM_API_KEY,
  headers: {
    "api-subscription-key": process.env.SARVAM_API_KEY ?? "",
  },
  supportsStructuredOutputs: true,
  includeUsage: true,
});

export const plannerModel = sarvam.chatModel("sarvam-105b");

export const MODEL_LIMITS = {
  extraction: { maxOutputTokens: 1024 },
  planning: { maxOutputTokens: 2048 },
};

export function reasoningOptions(effort: "low" | "medium" | "high") {
  return {
    sarvam: {
      reasoningEffort: effort,
    },
  };
}

export function agentEnabled(): boolean {
  return process.env.AGENT_DISABLED !== "1" && !!process.env.SARVAM_API_KEY;
}
