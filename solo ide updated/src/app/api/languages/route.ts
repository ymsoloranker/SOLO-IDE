import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { installedLanguages } from "@/db/schema";
import { eq, asc } from "drizzle-orm";
import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

const AVAILABLE_LANGUAGES = [
  {
    name: "javascript",
    displayName: "JavaScript (Node.js)",
    version: "",
    isInstalled: false,
    isPreinstalled: true,
    installCommand: "apt-get update && apt-get install -y nodejs npm",
    runCommand: "node",
    extensions: ["js", "jsx", "mjs", "cjs"],
  },
  {
    name: "python",
    displayName: "Python 3",
    version: "",
    isInstalled: false,
    isPreinstalled: true,
    installCommand: "apt-get update && apt-get install -y python3 python3-pip",
    runCommand: "python3",
    extensions: ["py"],
  },
  {
    name: "typescript",
    displayName: "TypeScript",
    version: "",
    isInstalled: false,
    isPreinstalled: false,
    installCommand: "npm install -g typescript ts-node",
    runCommand: "ts-node",
    extensions: ["ts", "tsx"],
  },
  {
    name: "rust",
    displayName: "Rust",
    version: "",
    isInstalled: false,
    isPreinstalled: false,
    installCommand: "curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y",
    runCommand: "rustc",
    extensions: ["rs"],
  },
  {
    name: "go",
    displayName: "Go",
    version: "",
    isInstalled: false,
    isPreinstalled: false,
    installCommand: "apt-get update && apt-get install -y golang-go",
    runCommand: "go run",
    extensions: ["go"],
  },
  {
    name: "java",
    displayName: "Java",
    version: "",
    isInstalled: false,
    isPreinstalled: false,
    installCommand: "apt-get update && apt-get install -y default-jdk",
    runCommand: "java",
    extensions: ["java"],
  },
  {
    name: "cpp",
    displayName: "C++",
    version: "",
    isInstalled: false,
    isPreinstalled: false,
    installCommand: "apt-get update && apt-get install -y g++",
    runCommand: "g++",
    extensions: ["cpp", "cc", "cxx", "c++"],
  },
  {
    name: "c",
    displayName: "C",
    version: "",
    isInstalled: false,
    isPreinstalled: false,
    installCommand: "apt-get update && apt-get install -y gcc",
    runCommand: "gcc",
    extensions: ["c", "h"],
  },
  {
    name: "ruby",
    displayName: "Ruby",
    version: "",
    isInstalled: false,
    isPreinstalled: false,
    installCommand: "apt-get update && apt-get install -y ruby",
    runCommand: "ruby",
    extensions: ["rb"],
  },
  {
    name: "php",
    displayName: "PHP",
    version: "",
    isInstalled: false,
    isPreinstalled: false,
    installCommand: "apt-get update && apt-get install -y php-cli",
    runCommand: "php",
    extensions: ["php"],
  },
  {
    name: "swift",
    displayName: "Swift",
    version: "",
    isInstalled: false,
    isPreinstalled: false,
    installCommand: "apt-get update && apt-get install -y swift",
    runCommand: "swift",
    extensions: ["swift"],
  },
  {
    name: "kotlin",
    displayName: "Kotlin",
    version: "",
    isInstalled: false,
    isPreinstalled: false,
    installCommand: "apt-get update && apt-get install -y kotlin",
    runCommand: "kotlinc",
    extensions: ["kt", "kts"],
  },
  {
    name: "r",
    displayName: "R",
    version: "",
    isInstalled: false,
    isPreinstalled: false,
    installCommand: "apt-get update && apt-get install -y r-base",
    runCommand: "Rscript",
    extensions: ["r", "R"],
  },
  {
    name: "perl",
    displayName: "Perl",
    version: "",
    isInstalled: false,
    isPreinstalled: false,
    installCommand: "apt-get update && apt-get install -y perl",
    runCommand: "perl",
    extensions: ["pl", "pm"],
  },
  {
    name: "lua",
    displayName: "Lua",
    version: "",
    isInstalled: false,
    isPreinstalled: false,
    installCommand: "apt-get update && apt-get install -y lua5.4",
    runCommand: "lua",
    extensions: ["lua"],
  },
];

export async function GET() {
  try {
    const installed = await db.select().from(installedLanguages).orderBy(asc(installedLanguages.name));
    
    // Merge with available languages
    const allLanguages = AVAILABLE_LANGUAGES.map((lang) => {
      const existing = installed.find((i) => i.name === lang.name);
      if (existing) {
        return {
          ...lang,
          isInstalled: existing.isInstalled,
          version: existing.version || "",
          installedAt: existing.installedAt,
        };
      }
      return lang;
    });

    return NextResponse.json(allLanguages);
  } catch (e) {
    return NextResponse.json(AVAILABLE_LANGUAGES);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action, name } = body;

    if (action === "install") {
      const lang = AVAILABLE_LANGUAGES.find((l) => l.name === name);
      if (!lang) {
        return NextResponse.json({ error: "Language not found" }, { status: 404 });
      }

      // Check if already installed
      const existing = await db.select().from(installedLanguages).where(eq(installedLanguages.name, name));
      if (existing.length > 0 && existing[0].isInstalled) {
        return NextResponse.json({ error: "Already installed", alreadyInstalled: true });
      }

      // Create or update record
      if (existing.length === 0) {
        await db.insert(installedLanguages).values({
          name: lang.name,
          displayName: lang.displayName,
          isInstalled: false,
          isPreinstalled: lang.isPreinstalled,
          installCommand: lang.installCommand,
          runCommand: lang.runCommand,
          extensions: JSON.stringify(lang.extensions),
        });
      }

      // For pre-installed languages (Python, JS), mark as installed immediately
      if (lang.isPreinstalled) {
        await db.update(installedLanguages)
          .set({ isInstalled: true, installedAt: new Date() })
          .where(eq(installedLanguages.name, name));
        return NextResponse.json({ success: true, message: `${lang.displayName} is ready to use!` });
      }

      // For other languages, attempt installation
      try {
        const { stdout, stderr } = await execAsync(lang.installCommand, { timeout: 300000 });
        
        // Verify installation
        let version = "";
        try {
          const versionCmd = lang.runCommand.includes(" ") 
            ? `${lang.runCommand.split(" ")[0]} --version` 
            : `${lang.runCommand} --version`;
          const { stdout: vOut } = await execAsync(versionCmd, { timeout: 10000 });
          version = vOut.trim().split("\n")[0];
        } catch {
          version = "installed";
        }

        await db.update(installedLanguages)
          .set({ isInstalled: true, version, installedAt: new Date() })
          .where(eq(installedLanguages.name, name));

        return NextResponse.json({ 
          success: true, 
          message: `${lang.displayName} installed successfully!`,
          version 
        });
      } catch (installError: unknown) {
        const errorMsg = installError instanceof Error ? installError.message : "Installation failed";
        await db.update(installedLanguages)
          .set({ isInstalled: false })
          .where(eq(installedLanguages.name, name));
        return NextResponse.json({ 
          error: `Installation failed: ${errorMsg}`,
          stdout: (installError as { stdout?: string }).stdout,
          stderr: (installError as { stderr?: string }).stderr 
        }, { status: 500 });
      }
    }

    if (action === "uninstall") {
      const lang = AVAILABLE_LANGUAGES.find((l) => l.name === name);
      if (!lang) {
        return NextResponse.json({ error: "Language not found" }, { status: 404 });
      }

      if (lang.isPreinstalled) {
        return NextResponse.json({ error: "Cannot uninstall pre-installed language" }, { status: 400 });
      }

      await db.update(installedLanguages)
        .set({ isInstalled: false, installedAt: null })
        .where(eq(installedLanguages.name, name));

      return NextResponse.json({ success: true, message: `${lang.displayName} uninstalled` });
    }

    if (action === "check") {
      const lang = AVAILABLE_LANGUAGES.find((l) => l.name === name);
      if (!lang) {
        return NextResponse.json({ error: "Language not found" }, { status: 404 });
      }

      try {
        const cmd = lang.runCommand.includes(" ") 
          ? `${lang.runCommand.split(" ")[0]} --version` 
          : `${lang.runCommand} --version`;
        const { stdout } = await execAsync(cmd, { timeout: 10000 });
        const version = stdout.trim().split("\n")[0];

        await db.update(installedLanguages)
          .set({ isInstalled: true, version })
          .where(eq(installedLanguages.name, name));

        return NextResponse.json({ isInstalled: true, version });
      } catch {
        return NextResponse.json({ isInstalled: false });
      }
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
