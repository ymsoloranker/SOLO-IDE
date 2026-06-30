import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { appSettings } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getOllamaUrl } from "@/lib/ollama";

async function getOllamaUrlFromDb(): Promise<string> {
  try {
    const rows = await db.select().from(appSettings).where(eq(appSettings.key, "ollamaUrl"));
    return rows.length > 0 ? rows[0].value : getOllamaUrl();
  } catch {
    return getOllamaUrl();
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { code, language, cursorPosition, fileName, model, action } = body;

    if (!model) {
      return NextResponse.json({ error: "model required" }, { status: 400 });
    }

    const ollamaUrl = await getOllamaUrlFromDb();

    let prompt = "";
    let systemPrompt = "You are an expert code assistant. Respond ONLY with code, no explanations unless asked.";

    if (action === "complete") {
      systemPrompt = "You are a code completion engine. Complete the code from where it ends. Only output the completion, nothing else. No markdown formatting, no code blocks, just raw code.";
      prompt = `File: ${fileName || "untitled"} (${language || "plaintext"})\nComplete this code:\n\n${code}\n\n// Continue from here:`;
    } else if (action === "explain") {
      systemPrompt = "You are a code explanation expert. Explain the code clearly and concisely.";
      prompt = `Explain this ${language || ""} code:\n\n${code}`;
    } else if (action === "refactor") {
      systemPrompt = "You are a code refactoring expert. Improve the code quality while maintaining functionality. Return only the refactored code.";
      prompt = `Refactor this ${language || ""} code:\n\n${code}`;
    } else if (action === "fix") {
      systemPrompt = "You are a bug-fixing expert. Find and fix issues in the code. Return the fixed code with brief comments about what was fixed.";
      prompt = `Fix any bugs in this ${language || ""} code:\n\n${code}`;
    } else if (action === "test") {
      systemPrompt = "You are a testing expert. Generate comprehensive tests for the given code.";
      prompt = `Generate tests for this ${language || ""} code:\n\n${code}`;
    } else if (action === "document") {
      systemPrompt = "You are a documentation expert. Add comprehensive documentation/comments to the code.";
      prompt = `Add documentation to this ${language || ""} code:\n\n${code}`;
    } else {
      prompt = code || "";
    }

    const res = await fetch(`${ollamaUrl}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        prompt,
        system: systemPrompt,
        stream: false,
        options: { temperature: action === "complete" ? 0.2 : 0.5 },
      }),
    });

    if (!res.ok) {
      return NextResponse.json({ error: `Ollama error: ${res.statusText}` }, { status: 502 });
    }

    const data = await res.json();
    return NextResponse.json({ result: data.response, action });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
