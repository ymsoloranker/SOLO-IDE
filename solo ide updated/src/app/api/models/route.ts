import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { appSettings } from "@/db/schema";
import { eq } from "drizzle-orm";
import { listModels, pullModel, deleteModel, checkConnection, getOllamaUrl } from "@/lib/ollama";

async function getOllamaUrlFromDb(): Promise<string> {
  try {
    const rows = await db.select().from(appSettings).where(eq(appSettings.key, "ollamaUrl"));
    return rows.length > 0 ? rows[0].value : getOllamaUrl();
  } catch {
    return getOllamaUrl();
  }
}

export async function GET() {
  try {
    const url = await getOllamaUrlFromDb();
    const connected = await checkConnection(url);
    if (!connected) {
      return NextResponse.json({ connected: false, models: [], url });
    }
    const models = await listModels(url);
    return NextResponse.json({ connected: true, models, url });
  } catch (e) {
    return NextResponse.json({ connected: false, models: [], error: String(e) }, { status: 200 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const url = await getOllamaUrlFromDb();
    const body = await req.json();
    const { action, model } = body;
    if (action === "pull") {
      const result = await pullModel(url, model);
      return NextResponse.json({ success: true, result });
    }
    if (action === "delete") {
      await deleteModel(url, model);
      return NextResponse.json({ success: true });
    }
    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
