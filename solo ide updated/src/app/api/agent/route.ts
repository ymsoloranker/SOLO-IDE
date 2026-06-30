import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { agentTasks, projectFiles, appSettings } from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import { getOllamaUrl } from "@/lib/ollama";

async function getOllamaUrlFromDb(): Promise<string> {
  try {
    const rows = await db.select().from(appSettings).where(eq(appSettings.key, "ollamaUrl"));
    return rows.length > 0 ? rows[0].value : getOllamaUrl();
  } catch {
    return getOllamaUrl();
  }
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId");
    const where = projectId ? eq(agentTasks.projectId, parseInt(projectId)) : undefined;
    const tasks = await db.select().from(agentTasks)
      .where(where)
      .orderBy(desc(agentTasks.createdAt))
      .limit(50);
    return NextResponse.json(tasks);
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { description, model, projectId } = body;

    if (!description || !model) {
      return NextResponse.json({ error: "description and model required" }, { status: 400 });
    }

    const ollamaUrl = await getOllamaUrlFromDb();

    // Create task
    const [task] = await db.insert(agentTasks).values({
      projectId: projectId || null,
      description,
      model,
      status: "running",
      steps: "[]",
    }).returning();

    // Get current project files for context
    let projectContext = "";
    if (projectId) {
      const files = await db.select().from(projectFiles)
        .where(eq(projectFiles.projectId, parseInt(projectId)));
      projectContext = files.map((f) => `--- ${f.path} ---\n${f.content}`).join("\n\n");
    }

    const systemPrompt = `You are an autonomous coding agent. You receive a task and must complete it by generating or modifying code files.

IMPORTANT: Your response MUST be valid JSON. Respond with a JSON object containing:
{
  "plan": ["step 1", "step 2", ...],
  "files": [
    {"action": "create|modify|delete", "path": "file/path.ext", "content": "file content here"},
    ...
  ],
  "summary": "Brief summary of what was done"
}

Current project files:
${projectContext || "(empty project)"}`;

    try {
      const res = await fetch(`${ollamaUrl}/api/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          prompt: `Task: ${description}\n\nComplete this task and respond with JSON containing your plan, file changes, and summary.`,
          system: systemPrompt,
          stream: false,
          options: { temperature: 0.3 },
        }),
      });

      if (!res.ok) {
        await db.update(agentTasks).set({
          status: "failed",
          result: `Ollama error: ${res.statusText}`,
          updatedAt: new Date(),
        }).where(eq(agentTasks.id, task.id));
        return NextResponse.json({ error: "Ollama error", task });
      }

      const data = await res.json();
      const responseText = data.response;

      // Try to parse JSON from response
      let parsed;
      try {
        // Try to extract JSON from the response
        const jsonMatch = responseText.match(/\{[\s\S]*\}/);
        parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : null;
      } catch {
        parsed = null;
      }

      if (parsed && parsed.files) {
        // Apply file changes
        for (const file of parsed.files) {
          if (file.action === "delete" && projectId) {
            // skip deletion for safety
            continue;
          }
          if (projectId && file.path && file.content !== undefined) {
            const existing = await db.select().from(projectFiles)
              .where(eq(projectFiles.projectId, parseInt(projectId)));
            const existingFile = existing.find((f) => f.path === file.path);
            
            if (existingFile) {
              await db.update(projectFiles).set({
                content: file.content,
                updatedAt: new Date(),
              }).where(eq(projectFiles.id, existingFile.id));
            } else {
              await db.insert(projectFiles).values({
                projectId: parseInt(projectId),
                path: file.path,
                content: file.content,
                language: detectLanguage(file.path),
              });
            }
          }
        }
      }

      await db.update(agentTasks).set({
        status: "completed",
        steps: JSON.stringify(parsed?.plan || []),
        result: parsed?.summary || responseText,
        updatedAt: new Date(),
      }).where(eq(agentTasks.id, task.id));

      const [updatedTask] = await db.select().from(agentTasks).where(eq(agentTasks.id, task.id));
      return NextResponse.json(updatedTask);
    } catch (e) {
      await db.update(agentTasks).set({
        status: "failed",
        result: String(e),
        updatedAt: new Date(),
      }).where(eq(agentTasks.id, task.id));
      return NextResponse.json({ error: String(e), task }, { status: 500 });
    }
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

function detectLanguage(filePath: string): string {
  const ext = filePath.split(".").pop()?.toLowerCase();
  const langMap: Record<string, string> = {
    ts: "typescript", tsx: "typescript", js: "javascript", jsx: "javascript",
    py: "python", html: "html", css: "css", json: "json", md: "markdown",
    sql: "sql", sh: "shell", rs: "rust", go: "go", java: "java",
  };
  return langMap[ext || ""] || "plaintext";
}
