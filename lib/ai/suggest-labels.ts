import Anthropic from "@anthropic-ai/sdk";
import { AI_MODEL_FAST } from "./pricing";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

export interface LabelSuggestion {
  existing: string[];
  new_label: string | null;
}

const PROMPT = `You sort a person's archived documents into THEIR OWN labels (topics such as a trip, the house, the car, a project).

Pick the labels from the LABELS list that clearly fit this document. Only pick a label when the document itself supports it; when in doubt, pick nothing.
You may also propose ONE new label, but only when the document plainly belongs to a distinct, lasting topic that no existing label covers (for example a specific trip, a renovation, a car, an event). Never propose generic words like "receipt", "groceries", "tax", "health", "payment". A new label is 1-4 words, Title Case, in the document's main language or English.
Most documents get no new label.

Reply with JSON only: {"existing": ["<exact label name>", ...], "new_label": "<name>" | null}`;

/** Ask the fast model which of the user's labels fit. Never throws. */
export async function suggestLabels(
  documentBlock: string,
  labelNames: string[]
): Promise<LabelSuggestion | null> {
  try {
    const res = await client.messages.create({
      model: AI_MODEL_FAST,
      max_tokens: 200,
      temperature: 0,
      messages: [
        {
          role: "user",
          content: `${PROMPT}\n\n--- LABELS ---\n${
            labelNames.length ? labelNames.map((n) => `- ${n}`).join("\n") : "(none yet)"
          }\n\n--- DOCUMENT ---\n${documentBlock}\n\nJSON:`,
        },
      ],
    });
    const text = res.content
      .map((b) => (b.type === "text" ? b.text : ""))
      .join("")
      .trim();
    const json = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    const names = new Set(labelNames.map((n) => n.toLowerCase()));
    return {
      existing: Array.isArray(json.existing)
        ? json.existing.filter((n: unknown) => typeof n === "string" && names.has(n.toLowerCase()))
        : [],
      new_label:
        typeof json.new_label === "string" && json.new_label.trim() ? json.new_label.trim() : null,
    };
  } catch (e) {
    console.warn("[suggest-labels] failed", e instanceof Error ? e.message : e);
    return null;
  }
}
