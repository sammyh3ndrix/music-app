import { CONFIDENCE_THRESHOLDS } from "./queryIntelligence.routing";
import { repairQueryIntelligence } from "./queryIntelligence.repair";
import type { ExecutionStep, QueryIntelligence } from "./queryIntelligence.types";

export interface OrchestratorContext {
  query: string;
  contract: QueryIntelligence;
  providerResults?: unknown;
  ragResults?: unknown;
  rendered?: unknown;
  clarificationPrompt?: { message: string; options: string[] };
}

export type StepHandlers = {
  [K in ExecutionStep]: (ctx: OrchestratorContext) => Promise<void>;
};

export function requiresClarification(contract: QueryIntelligence): boolean {
  if (contract.disambiguation.needed) return true;
  if (contract.confidence < CONFIDENCE_THRESHOLDS.CLARIFICATION_PROMPT) return true;
  if (contract.disambiguation.candidates.length >= 2) {
    const sorted = [...contract.disambiguation.candidates].sort((a, b) => b.confidence - a.confidence);
    return sorted[0].confidence - sorted[1].confidence < 0.15;
  }
  return false;
}

export async function orchestrateQueryIntelligence(input: {
  query: string;
  llmOutput: unknown;
  handlers: StepHandlers;
}): Promise<OrchestratorContext> {
  const repaired = repairQueryIntelligence(input.llmOutput, input.query);
  const ctx: OrchestratorContext = { query: input.query, contract: repaired.value };

  if (requiresClarification(ctx.contract)) {
    ctx.contract.routing.should_open_profile_directly = false;
    if (!ctx.contract.execution_plan.includes("maybe_disambiguate")) {
      ctx.contract.execution_plan = ["normalize_query", "classify_query", "resolve_entities", "maybe_disambiguate", "render_mixed_results"];
    }
  }

  for (const step of ctx.contract.execution_plan) {
    await input.handlers[step as ExecutionStep](ctx);
    if (step === "maybe_disambiguate" && ctx.clarificationPrompt) {
      return ctx;
    }
  }

  return ctx;
}
