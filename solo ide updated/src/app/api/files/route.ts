import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { projectFiles } from "@/db/schema";
import { eq, and } from "drizzle-orm";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId");
    if (!projectId) return NextResponse.json({ error: "projectId required" }, { status: 400 });
    
    const files = await db.select().from(projectFiles)
      .where(eq(projectFiles.projectId, parseInt(projectId)));
    return NextResponse.json(files);
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { projectId, path, content, language } = body;
    if (!projectId || !path) {
      return NextResponse.json({ error: "projectId and path required" }, { status: 400 });
    }
    
    const existing = await db.select().from(projectFiles)
      .where(and(eq(projectFiles.projectId, projectId), eq(projectFiles.path, path)));
    
    if (existing.length > 0) {
      const [updated] = await db.update(projectFiles)
        .set({ content: content || "", language: language || "plaintext", updatedAt: new Date() })
        .where(eq(projectFiles.id, existing[0].id))
        .returning();
      return NextResponse.json(updated);
    }
    
    const [file] = await db.insert(projectFiles).values({
      projectId,
      path,
      content: content || "",
      language: language || detectLanguage(path),
    }).returning();
    return NextResponse.json(file, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, content, path } = body;
    if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
    
    const updateData: Record<string, unknown> = { updatedAt: new Date() };
    if (content !== undefined) updateData.content = content;
    if (path !== undefined) {
      updateData.path = path;
      updateData.language = detectLanguage(path);
    }
    
    const [updated] = await db.update(projectFiles)
      .set(updateData)
      .where(eq(projectFiles.id, id))
      .returning();
    return NextResponse.json(updated);
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
    await db.delete(projectFiles).where(eq(projectFiles.id, parseInt(id)));
    return NextResponse.json({ success: true });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

function detectLanguage(filePath: string): string {
  const ext = filePath.split(".").pop()?.toLowerCase();
  const langMap: Record<string, string> = {
    ts: "typescript", tsx: "typescript", js: "javascript", jsx: "javascript",
    py: "python", html: "html", htm: "html", css: "css", scss: "css",
    json: "json", md: "markdown", yaml: "yaml", yml: "yaml",
    sql: "sql", sh: "shell", bash: "shell", rs: "rust", go: "go",
    java: "java", c: "c", cpp: "cpp", h: "c", hpp: "cpp",
    rb: "ruby", php: "php", swift: "swift", kt: "kotlin",
    xml: "xml", toml: "toml", ini: "ini", cfg: "ini",
    txt: "plaintext", log: "plaintext", env: "plaintext",
  };
  return langMap[ext || ""] || "plaintext";
}
