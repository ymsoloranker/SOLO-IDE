import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { projects, projectFiles } from "@/db/schema";
import { desc, eq } from "drizzle-orm";

export async function GET() {
  try {
    const allProjects = await db.select().from(projects).orderBy(desc(projects.updatedAt));
    return NextResponse.json(allProjects);
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { name, description, template } = body;
    if (!name) {
      return NextResponse.json({ error: "Name required" }, { status: 400 });
    }
    const [project] = await db.insert(projects).values({
      name,
      description: description || "",
    }).returning();

    // Create template files based on project type
    const templateFiles: { path: string; content: string; language: string }[] = [];
    
    if (template === "react") {
      templateFiles.push(
        { path: "src/App.tsx", content: `import React from 'react';\n\nexport default function App() {\n  return (\n    <div className="app">\n      <h1>Hello ${name}!</h1>\n    </div>\n  );\n}\n`, language: "typescript" },
        { path: "src/index.tsx", content: `import React from 'react';\nimport ReactDOM from 'react-dom/client';\nimport App from './App';\n\nconst root = ReactDOM.createRoot(document.getElementById('root')!);\nroot.render(<App />);\n`, language: "typescript" },
        { path: "package.json", content: `{\n  "name": "${name.toLowerCase().replace(/\\s/g, '-')}",\n  "version": "1.0.0",\n  "dependencies": {\n    "react": "^18.0.0",\n    "react-dom": "^18.0.0"\n  }\n}\n`, language: "json" },
      );
    } else if (template === "python") {
      templateFiles.push(
        { path: "main.py", content: `#!/usr/bin/env python3\n"""${name} - Main Entry Point"""\n\ndef main():\n    print("Hello from ${name}!")\n\nif __name__ == "__main__":\n    main()\n`, language: "python" },
        { path: "requirements.txt", content: "# Add your dependencies here\n", language: "plaintext" },
      );
    } else if (template === "node") {
      templateFiles.push(
        { path: "index.js", content: `// ${name}\nconsole.log("Hello from ${name}!");\n`, language: "javascript" },
        { path: "package.json", content: `{\n  "name": "${name.toLowerCase().replace(/\\s/g, '-')}",\n  "version": "1.0.0",\n  "main": "index.js"\n}\n`, language: "json" },
      );
    } else {
      templateFiles.push(
        { path: "README.md", content: `# ${name}\n\n${description || "A new project"}\n`, language: "markdown" },
        { path: "main.js", content: `// ${name}\nconsole.log("Hello World!");\n`, language: "javascript" },
      );
    }

    if (templateFiles.length > 0) {
      await db.insert(projectFiles).values(
        templateFiles.map((f) => ({
          projectId: project.id,
          path: f.path,
          content: f.content,
          language: f.language,
        }))
      );
    }

    return NextResponse.json(project, { status: 201 });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "ID required" }, { status: 400 });
    await db.delete(projects).where(eq(projects.id, parseInt(id)));
    return NextResponse.json({ success: true });
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
