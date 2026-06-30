import { NextRequest, NextResponse } from "next/server";
import { execFile } from "child_process";
import { writeFileSync, unlinkSync, mkdirSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { randomUUID } from "crypto";
import { db } from "@/db";
import { installedLanguages } from "@/db/schema";
import { eq } from "drizzle-orm";

function runProcess(cmd: string, args: string[], timeout = 15000): Promise<{ stdout: string; stderr: string; exitCode: number }> {
  return new Promise((resolve) => {
    try {
      const proc = execFile(cmd, args, { timeout, maxBuffer: 1024 * 512 }, (error, stdout, stderr) => {
        resolve({
          stdout: stdout || "",
          stderr: stderr || "",
          exitCode: error ? (error as NodeJS.ErrnoException & { code?: number | string }).code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER" ? 1 : (typeof (error as { code?: number }).code === "number" ? (error as { code: number }).code : 1) : 0,
        });
      });
      // Kill on timeout
      setTimeout(() => {
        try { proc.kill("SIGKILL"); } catch { /* ignore */ }
      }, timeout);
    } catch (e) {
      resolve({ stdout: "", stderr: String(e), exitCode: 1 });
    }
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { code, language, fileName } = body;

    if (!code) {
      return NextResponse.json({ error: "No code provided" }, { status: 400 });
    }

    // Check if language is installed
    const langName = language?.toLowerCase() || detectLang(fileName || "");
    const langRecord = await db.select().from(installedLanguages).where(eq(installedLanguages.name, langName));
    
    if (langRecord.length > 0 && !langRecord[0].isInstalled) {
      return NextResponse.json({ 
        error: `Language "${langName}" is not installed. Please install it from the Language Store.`,
        languageNotInstalled: true,
        language: langName 
      }, { status: 400 });
    }

    const tmpDir = join(tmpdir(), "nexuside-run");
    try { mkdirSync(tmpDir, { recursive: true }); } catch { /* exists */ }

    const id = randomUUID().slice(0, 8);
    const startTime = Date.now();
    let result: { stdout: string; stderr: string; exitCode: number };

    const lang = langName;

    switch (lang) {
      case "javascript":
      case "js": {
        const filePath = join(tmpDir, `run_${id}.js`);
        writeFileSync(filePath, code);
        result = await runProcess("node", [filePath]);
        try { unlinkSync(filePath); } catch { /* ignore */ }
        break;
      }
      case "typescript":
      case "ts":
      case "tsx": {
        // Use Node with --experimental-strip-types or tsx
        const filePath = join(tmpDir, `run_${id}.ts`);
        writeFileSync(filePath, code);
        // Try npx tsx first, fallback to node
        result = await runProcess("node", ["--experimental-strip-types", filePath]);
        try { unlinkSync(filePath); } catch { /* ignore */ }
        break;
      }
      case "python":
      case "py": {
        const filePath = join(tmpDir, `run_${id}.py`);
        writeFileSync(filePath, code);
        result = await runProcess("python3", [filePath]);
        if (result.exitCode !== 0 && result.stderr.includes("not found")) {
          result = await runProcess("python", [filePath]);
        }
        try { unlinkSync(filePath); } catch { /* ignore */ }
        break;
      }
      case "shell":
      case "bash":
      case "sh": {
        const filePath = join(tmpDir, `run_${id}.sh`);
        writeFileSync(filePath, code);
        result = await runProcess("bash", [filePath]);
        try { unlinkSync(filePath); } catch { /* ignore */ }
        break;
      }
      case "html": {
        // Can't run HTML server-side, return a message
        result = {
          stdout: "",
          stderr: "HTML files can be previewed in a browser. Server-side execution is not supported for HTML.",
          exitCode: 0,
        };
        break;
      }
      case "json": {
        // Validate JSON
        try {
          JSON.parse(code);
          result = { stdout: "✓ Valid JSON", stderr: "", exitCode: 0 };
        } catch (e) {
          result = { stdout: "", stderr: `Invalid JSON: ${e}`, exitCode: 1 };
        }
        break;
      }
      default: {
        result = {
          stdout: "",
          stderr: `Language "${lang}" is not supported for execution. Supported: JavaScript, TypeScript, Python, Shell.`,
          exitCode: 1,
        };
      }
    }

    const elapsed = Date.now() - startTime;

    return NextResponse.json({
      stdout: result.stdout,
      stderr: result.stderr,
      exitCode: result.exitCode,
      language: lang,
      elapsed,
    });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

function detectLang(fileName: string): string {
  const ext = fileName.split(".").pop()?.toLowerCase() || "";
  const map: Record<string, string> = {
    js: "javascript", jsx: "javascript", mjs: "javascript", cjs: "javascript",
    ts: "typescript", tsx: "typescript",
    py: "python",
    sh: "shell", bash: "shell",
    html: "html", htm: "html",
    json: "json",
  };
  return map[ext] || "plaintext";
}
