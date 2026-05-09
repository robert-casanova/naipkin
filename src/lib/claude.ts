import Anthropic from "@anthropic-ai/sdk";

const MODEL = "claude-sonnet-4-6";

export interface EquationResult {
  equation: string | null;
}

export interface SolveResult {
  equations: EquationResult[];
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
}

const INPUT_COST_PER_M = 3.0;
const OUTPUT_COST_PER_M = 15.0;

function buildPrompt(numRegions: number): string {
  return `This image has ${numRegions} numbered region(s) outlined in red, each containing a handwritten math expression.

Read ONLY the content inside each red-outlined region — ignore any handwriting outside the red box.

Read each expression using these conventions: exponents as ^ (2³ → "2^3"), square root as sqrt(...) (√9 → "sqrt(9)", √(4+5) → "sqrt(4+5)"), multiplication as * (middle dot, cross, ×), division as /, parentheses as-is, π → pi. Two adjacent vertical strokes = "11" not "II".

Return null for a region if it has no explicit "=" sign and no underline bar, or is a standalone number with no operator.

Vertical column arithmetic: numbers stacked with an operator on the left of the bottom row, and a horizontal underline bar below — read it as a flat expression (e.g. "3" above "+47" with underline → "3+47"). Do NOT read stacked numbers as a fraction.

Return ONLY a JSON array of exactly ${numRegions} strings or nulls — the equation WITHOUT the "=" or underline. No markdown, no prose, no computation.
Example for 3 regions: ["20+0", null, "2^8"]`;
}

export async function solveCanvas(
  apiKey: string,
  base64Image: string,
  numRegions: number,
): Promise<SolveResult> {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 512,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: { type: "base64", media_type: "image/png", data: base64Image },
          },
          { type: "text", text: buildPrompt(numRegions) },
        ],
      },
    ],
  });

  const raw = response.content[0].type === "text" ? response.content[0].text.trim() : "[]";
  const inputTokens = response.usage.input_tokens;
  const outputTokens = response.usage.output_tokens;
  const estimatedCostUsd =
    (inputTokens / 1_000_000) * INPUT_COST_PER_M +
    (outputTokens / 1_000_000) * OUTPUT_COST_PER_M;

  let equations: EquationResult[] = [];
  try {
    const jsonMatch = raw.match(/\[[\s\S]*\]/);
    const cleaned = jsonMatch
      ? jsonMatch[0]
      : raw.replace(/^```[a-z]*\n?/i, "").replace(/\n?```$/i, "").trim();
    const parsed = JSON.parse(cleaned);
    if (Array.isArray(parsed)) {
      equations = parsed.map((item) => {
        if (item === null || item === undefined) return { equation: null };
        if (typeof item === "string") return { equation: item };
        if (typeof item === "object" && typeof item.equation === "string") return { equation: item.equation };
        return { equation: null };
      });
    }
  } catch {
    // unparseable — treat as no equations
  }

  return { equations, inputTokens, outputTokens, estimatedCostUsd };
}

export async function validateApiKey(apiKey: string): Promise<void> {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  await client.messages.create({
    model: MODEL,
    max_tokens: 1,
    messages: [{ role: "user", content: "hi" }],
  });
}
