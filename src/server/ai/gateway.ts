import { assertNoPiiInPrompt } from "./pii-guard";

export interface LessonNotePromptInput {
  classLevel: string;
  subject: string;
  termName: string;
  weekNumber: number;
  topic: string;
  objectives: string[];
  examAlignment: string;
  teacherGuidance?: string;
}

/**
 * AI Gateway boundary (Phase 7).
 * All model/LLM calls live exclusively in this file.
 * Uses Gemini REST API when GEMINI_API_KEY is set, with a deterministic
 * curriculum-grounded fallback for unconfigured dev/test environments.
 */
export async function generateLessonNoteFromScheme(input: LessonNotePromptInput): Promise<string> {
  const guidance = input.teacherGuidance?.trim() ?? "";
  if (guidance) {
    assertNoPiiInPrompt(guidance);
  }
  assertNoPiiInPrompt(input.topic);

  const prompt = [
    `Generate a structured Nigerian secondary school lesson note aligned with ${input.examAlignment}.`,
    `Class: ${input.classLevel}`,
    `Subject: ${input.subject}`,
    `Term: ${input.termName}, Week ${input.weekNumber}`,
    `Topic: ${input.topic}`,
    `Objectives: ${input.objectives.join("; ")}`,
    guidance ? `Teacher pedagogical guidance: ${guidance}` : "",
    "Include: 1. Learning Objectives, 2. Instructional Materials, 3. Step-by-step Presentation, 4. Evaluation Questions, 5. Assignment.",
  ]
    .filter(Boolean)
    .join("\n");

  const apiKey = process.env.GEMINI_API_KEY;
  const isRealKey = Boolean(apiKey && !apiKey.startsWith("replace-with"));

  if (!isRealKey) {
    return [
      `# ${input.subject} — ${input.topic} (${input.classLevel}, Week ${input.weekNumber})`,
      `**Alignment:** ${input.examAlignment} | **Term:** ${input.termName}`,
      "",
      "## 1. Learning Objectives",
      ...input.objectives.map((o) => `- ${o}`),
      "",
      "## 2. Instructional Materials",
      "- Nigerian curriculum textbook, chalkboard/whiteboard, and visual charts.",
      "",
      "## 3. Presentation",
      `- Introduce ${input.topic} with everyday Nigerian classroom examples.`,
      guidance ? `- Teacher focus: ${guidance}` : "- Guide students through worked examples.",
      "",
      "## 4. Evaluation",
      `- Ask 3 formative questions aligned with ${input.examAlignment} standards.`,
      "",
      "## 5. Assignment",
      `- Practice exercises on ${input.topic}.`,
    ].join("\n");
  }

  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey!)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
      }),
    },
  );

  if (!res.ok) {
    throw new Error(`AI gateway failed with status ${res.status}`);
  }

  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };

  const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!text) {
    throw new Error("AI gateway returned an empty lesson note.");
  }

  return text;
}
