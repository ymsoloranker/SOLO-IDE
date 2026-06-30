import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { chatMessages, appSettings } from "@/db/schema";
import { eq, asc } from "drizzle-orm";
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
    
    const where = projectId ? eq(chatMessages.projectId, parseInt(projectId)) : undefined;
    const messages = await db.select().from(chatMessages)
      .where(where)
      .orderBy(asc(chatMessages.createdAt))
      .limit(100);
    return NextResponse.json(messages);
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { message, model, projectId, context } = body;
    
    if (!message || !model) {
      return NextResponse.json({ error: "message and model required" }, { status: 400 });
    }

    const ollamaUrl = await getOllamaUrlFromDb();

    // Save user message
    await db.insert(chatMessages).values({
      projectId: projectId || null,
      role: "user",
      content: message,
      model,
    });

    // Build messages array with context
    const systemPrompt = context
      ? `You are an expert AI coding assistant integrated into an IDE. You help write, debug, explain, and refactor code. You have access to the following project context:\n\n${context}\n\nProvide clear, concise, and accurate responses. When writing code, use proper formatting with code blocks.`
      : `You are an expert AI coding assistant integrated into an IDE. You help write, debug, explain, and refactor code. Provide clear, concise, and accurate responses. When writing code, use proper formatting with code blocks.`;

    const chatHistory = await db.select().from(chatMessages)
      .where(projectId ? eq(chatMessages.projectId, parseInt(projectId)) : undefined)
      .orderBy(asc(chatMessages.createdAt))
      .limit(20);

    const ollamaMessages = [
      { role: "system", content: systemPrompt },
      ...chatHistory.map((m) => ({ role: m.role, content: m.content })),
    ];

    // Stream response from Ollama
    const ollamaRes = await fetch(`${ollamaUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model, messages: ollamaMessages, stream: true }),
    });

    if (!ollamaRes.ok) {
      const errText = await ollamaRes.text();
      return NextResponse.json(
        { error: `Ollama error: ${ollamaRes.statusText} - ${errText}` },
        { status: 502 }
      );
    }

    const reader = ollamaRes.body?.getReader();
    if (!reader) {
      return NextResponse.json({ error: "No response body" }, { status: 502 });
    }

    let fullResponse = "";
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();

    const stream = new ReadableStream({
      async start(controller) {
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            
            const chunk = decoder.decode(value, { stream: true });
            const lines = chunk.split("\n").filter((l) => l.trim());
            
            for (const line of lines) {
              try {
                const parsed = JSON.parse(line);
                if (parsed.message?.content) {
                  fullResponse += parsed.message.content;
                  controller.enqueue(encoder.encode(`data: ${JSON.stringify({ content: parsed.message.content })}\n\n`));
                }
                if (parsed.done) {
                  // Save assistant message
                  await db.insert(chatMessages).values({
                    projectId: projectId || null,
                    role: "assistant",
                    content: fullResponse,
                    model,
                  });
                  controller.enqueue(encoder.encode(`data: ${JSON.stringify({ done: true })}\n\n`));
                }
              } catch {
                // Skip unparseable lines
              }
            }
          }
        } catch (e) {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ error: String(e) })}\n\n`));
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId");
    if (projectId) {
      await db.delete(chatMessages).where(eq(chatMessages.projectId, parseInt(projectId)));
    }
    return NextResponse.json({ success: true });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
