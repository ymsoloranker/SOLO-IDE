"use client";
import { useState, useEffect, useCallback, useRef } from "react";
import dynamic from "next/dynamic";
import {
  FolderOpen, File, Plus, Settings, Bot, Terminal, MessageSquare, 
  ChevronRight, ChevronDown, X, Save, Play, Trash2, RefreshCw,
  Download, Zap, Code2, FileCode, Sparkles, Cpu, Layers,
  Search, GitBranch, AlertCircle, Check, Loader2, PanelLeftClose,
  PanelLeftOpen, Send, FolderPlus, Wrench, BookOpen, Bug, TestTube,
  FileText, ArrowRight, MoreHorizontal, Square, Clock, CircleCheck,
  CircleX, MonitorPlay
} from "lucide-react";

const CodeEditor = dynamic(() => import("./CodeEditor"), { ssr: false });

// Types
interface ProjectFile {
  id: number;
  projectId: number;
  path: string;
  content: string;
  language: string;
  createdAt: string;
  updatedAt: string;
}
interface Project {
  id: number;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
}
interface ChatMessage {
  id?: number;
  role: string;
  content: string;
  model?: string;
  createdAt?: string;
}
interface AgentTask {
  id: number;
  description: string;
  status: string;
  steps: string;
  result: string;
  model: string;
  createdAt: string;
}
interface OllamaModel {
  name: string;
  size: number;
  digest: string;
  modified_at: string;
}

type RightPanel = "chat" | "copilot" | "agent" | "models" | "settings" | "languages" | null;
type BottomPanel = "terminal" | "output" | null;

export default function IDEApp() {
  // State
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProject, setActiveProject] = useState<Project | null>(null);
  const [files, setFiles] = useState<ProjectFile[]>([]);
  const [openFiles, setOpenFiles] = useState<ProjectFile[]>([]);
  const [activeFile, setActiveFile] = useState<ProjectFile | null>(null);
  const [editorContent, setEditorContent] = useState("");
  const [unsavedChanges, setUnsavedChanges] = useState<Set<number>>(new Set());

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [rightPanel, setRightPanel] = useState<RightPanel>(null);
  const [bottomPanel, setBottomPanel] = useState<BottomPanel>(null);

  const [models, setModels] = useState<OllamaModel[]>([]);
  const [selectedModel, setSelectedModel] = useState("");
  const [ollamaConnected, setOllamaConnected] = useState(false);
  const [ollamaUrl, setOllamaUrl] = useState("http://localhost:11434");

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatStreaming, setChatStreaming] = useState(false);

  const [terminalHistory, setTerminalHistory] = useState<string[]>([
    "SOLO IDE AI Terminal v1.0",
    'Type "help" for available commands',
    "",
  ]);
  const [terminalInput, setTerminalInput] = useState("");

  const [copilotAction, setCopilotAction] = useState("complete");
  const [copilotResult, setCopilotResult] = useState("");
  const [copilotLoading, setCopilotLoading] = useState(false);

  const [agentTasks, setAgentTasks] = useState<AgentTask[]>([]);
  const [agentInput, setAgentInput] = useState("");
  const [agentRunning, setAgentRunning] = useState(false);

  const [showNewProject, setShowNewProject] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [newProjectTemplate, setNewProjectTemplate] = useState("blank");
  const [newFileName, setNewFileName] = useState("");
  const [showNewFile, setShowNewFile] = useState(false);
  const [pullModelName, setPullModelName] = useState("");
  const [pullingModel, setPullingModel] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");

  const [languages, setLanguages] = useState<Array<{
    name: string;
    displayName: string;
    version: string;
    isInstalled: boolean;
    isPreinstalled: boolean;
    extensions: string[];
    installedAt?: string;
  }>>([]);
  const [installingLang, setInstallingLang] = useState<string | null>(null);
  const [installProgress, setInstallProgress] = useState("");

  const [codeRunning, setCodeRunning] = useState(false);
  const [runOutput, setRunOutput] = useState<{
    stdout: string;
    stderr: string;
    exitCode: number;
    language: string;
    elapsed: number;
    fileName: string;
    timestamp: string;
  } | null>(null);
  const [runHistory, setRunHistory] = useState<Array<{
    stdout: string;
    stderr: string;
    exitCode: number;
    language: string;
    elapsed: number;
    fileName: string;
    timestamp: string;
  }>>([]);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const terminalEndRef = useRef<HTMLDivElement>(null);
  const outputEndRef = useRef<HTMLDivElement>(null);
  const autoSaveTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Load initial data
  useEffect(() => {
    loadProjects();
    loadModels();
    loadSettings();
    loadLanguages();
  }, []);

  useEffect(() => {
    if (activeProject) {
      loadFiles(activeProject.id);
      loadChatHistory(activeProject.id);
      loadAgentTasks(activeProject.id);
    }
  }, [activeProject]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages]);

  useEffect(() => {
    terminalEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [terminalHistory]);

  // Cleanup auto-save timer on unmount or file change
  useEffect(() => {
    return () => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, [activeFile]);

  // API calls
  const loadSettings = async () => {
    try {
      const res = await fetch("/api/settings");
      const data = await res.json();
      if (data.ollamaUrl) setOllamaUrl(data.ollamaUrl);
    } catch { /* ignore */ }
  };

  const loadProjects = async () => {
    try {
      const res = await fetch("/api/projects");
      const data = await res.json();
      if (Array.isArray(data)) setProjects(data);
    } catch { /* ignore */ }
  };

  const loadFiles = async (projectId: number) => {
    try {
      const res = await fetch(`/api/files?projectId=${projectId}`);
      const data = await res.json();
      if (Array.isArray(data)) setFiles(data);
    } catch { /* ignore */ }
  };

  const loadModels = async () => {
    try {
      const res = await fetch("/api/models");
      const data = await res.json();
      setOllamaConnected(data.connected);
      if (data.models) setModels(data.models);
      if (data.url) setOllamaUrl(data.url);
      if (data.models?.length > 0 && !selectedModel) {
        setSelectedModel(data.models[0].name);
      }
    } catch {
      setOllamaConnected(false);
    }
  };

  const loadLanguages = async () => {
    try {
      const res = await fetch("/api/languages");
      const data = await res.json();
      if (Array.isArray(data)) {
        setLanguages(data.map((l) => ({
          ...l,
          extensions: typeof l.extensions === "string" ? JSON.parse(l.extensions) : l.extensions || [],
        })));
      }
    } catch { /* ignore */ }
  };

  const installLanguage = async (name: string) => {
    setInstallingLang(name);
    setInstallProgress("Installing...");
    try {
      const res = await fetch("/api/languages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "install", name }),
      });
      const data = await res.json();
      if (data.success) {
        setStatusMessage(data.message || "Language installed!");
        loadLanguages();
      } else if (data.alreadyInstalled) {
        setStatusMessage("Already installed");
      } else {
        setStatusMessage(data.error || "Installation failed");
      }
      setTimeout(() => setStatusMessage(""), 3000);
    } catch (e) {
      setStatusMessage(`Error: ${e}`);
    }
    setInstallingLang(null);
    setInstallProgress("");
  };

  const isLanguageInstalled = (lang: string) => {
    const language = languages.find((l) => l.name === lang.toLowerCase());
    return language?.isInstalled || language?.isPreinstalled || false;
  };

  const loadChatHistory = async (projectId: number) => {
    try {
      const res = await fetch(`/api/chat?projectId=${projectId}`);
      const data = await res.json();
      if (Array.isArray(data)) setChatMessages(data);
    } catch { /* ignore */ }
  };

  const loadAgentTasks = async (projectId: number) => {
    try {
      const res = await fetch(`/api/agent?projectId=${projectId}`);
      const data = await res.json();
      if (Array.isArray(data)) setAgentTasks(data);
    } catch { /* ignore */ }
  };

  const createProject = async () => {
    if (!newProjectName.trim()) return;
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newProjectName, template: newProjectTemplate }),
      });
      const project = await res.json();
      setProjects((p) => [project, ...p]);
      setActiveProject(project);
      setShowNewProject(false);
      setNewProjectName("");
      setStatusMessage("Project created!");
      setTimeout(() => setStatusMessage(""), 3000);
    } catch { /* ignore */ }
  };

  const deleteProject = async (id: number) => {
    try {
      await fetch(`/api/projects?id=${id}`, { method: "DELETE" });
      setProjects((p) => p.filter((proj) => proj.id !== id));
      if (activeProject?.id === id) {
        setActiveProject(null);
        setFiles([]);
        setOpenFiles([]);
        setActiveFile(null);
      }
    } catch { /* ignore */ }
  };

  const createFile = async () => {
    if (!newFileName.trim() || !activeProject) return;
    try {
      const res = await fetch("/api/files", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: activeProject.id, path: newFileName, content: "" }),
      });
      const file = await res.json();
      setFiles((f) => [...f, file]);
      openFile(file);
      setShowNewFile(false);
      setNewFileName("");
    } catch { /* ignore */ }
  };

  const saveFile = async (file: ProjectFile, content: string) => {
    try {
      await fetch("/api/files", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: file.id, content }),
      });
      setFiles((fs) => fs.map((f) => f.id === file.id ? { ...f, content } : f));
      setOpenFiles((fs) => fs.map((f) => f.id === file.id ? { ...f, content } : f));
      setUnsavedChanges((s) => { const n = new Set(s); n.delete(file.id); return n; });
      setStatusMessage("File saved!");
      setTimeout(() => setStatusMessage(""), 2000);
    } catch { /* ignore */ }
  };

  const deleteFile = async (fileId: number) => {
    try {
      await fetch(`/api/files?id=${fileId}`, { method: "DELETE" });
      setFiles((f) => f.filter((file) => file.id !== fileId));
      setOpenFiles((f) => f.filter((file) => file.id !== fileId));
      if (activeFile?.id === fileId) {
        setActiveFile(null);
        setEditorContent("");
      }
    } catch { /* ignore */ }
  };

  const openFile = (file: ProjectFile) => {
    if (!openFiles.find((f) => f.id === file.id)) {
      setOpenFiles((f) => [...f, file]);
    }
    if (activeFile?.id !== file.id) {
      cancelAutoSave();
    }
    setActiveFile(file);
    setEditorContent(file.content || "");
  };

  const closeFile = (fileId: number) => {
    setOpenFiles((f) => f.filter((file) => file.id !== fileId));
    if (activeFile?.id === fileId) {
      cancelAutoSave();
      const remaining = openFiles.filter((f) => f.id !== fileId);
      if (remaining.length > 0) {
        const next = remaining[remaining.length - 1];
        setActiveFile(next);
        setEditorContent(next.content || "");
      } else {
        setActiveFile(null);
        setEditorContent("");
      }
    }
  };

  // Auto-save after 30 seconds of inactivity
  const scheduleAutoSave = useCallback(() => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
    }
    autoSaveTimerRef.current = setTimeout(() => {
      if (activeFile && unsavedChanges.has(activeFile.id)) {
        saveFile(activeFile, editorContent);
        setStatusMessage("Auto-saved");
        setTimeout(() => setStatusMessage(""), 2000);
      }
    }, 30000); // 30 seconds
  }, [activeFile, editorContent, unsavedChanges]); // eslint-disable-line react-hooks/exhaustive-deps

  const cancelAutoSave = useCallback(() => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
  }, []);

  const handleEditorChange = useCallback((value: string) => {
    setEditorContent(value);
    if (activeFile) {
      setUnsavedChanges((s) => new Set(s).add(activeFile.id));
      scheduleAutoSave();
    }
  }, [activeFile, scheduleAutoSave]);

  const handleSave = () => {
    if (activeFile) {
      saveFile(activeFile, editorContent);
      cancelAutoSave();
    }
  };

  // Chat
  const sendChat = async () => {
    if (!chatInput.trim() || !selectedModel || chatStreaming) return;
    const userMsg: ChatMessage = { role: "user", content: chatInput };
    setChatMessages((m) => [...m, userMsg]);
    setChatInput("");
    setChatStreaming(true);

    const context = activeFile ? `Current file: ${activeFile.path}\n\`\`\`\n${editorContent}\n\`\`\`` : "";

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: chatInput,
          model: selectedModel,
          projectId: activeProject?.id,
          context,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        setChatMessages((m) => [...m, { role: "assistant", content: `Error: ${err.error}` }]);
        setChatStreaming(false);
        return;
      }

      const reader = res.body?.getReader();
      if (!reader) return;
      const decoder = new TextDecoder();
      let assistantContent = "";
      setChatMessages((m) => [...m, { role: "assistant", content: "" }]);

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split("\n").filter((l) => l.startsWith("data: "));
        for (const line of lines) {
          try {
            const parsed = JSON.parse(line.slice(6));
            if (parsed.content) {
              assistantContent += parsed.content;
              setChatMessages((m) => {
                const updated = [...m];
                updated[updated.length - 1] = { role: "assistant", content: assistantContent };
                return updated;
              });
            }
          } catch { /* skip */ }
        }
      }
    } catch (e) {
      setChatMessages((m) => [...m, { role: "assistant", content: `Error: ${e}` }]);
    }
    setChatStreaming(false);
  };

  // Copilot
  const runCopilot = async () => {
    if (!selectedModel || !editorContent || copilotLoading) return;
    setCopilotLoading(true);
    setCopilotResult("");
    try {
      const res = await fetch("/api/copilot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: editorContent,
          language: activeFile?.language || "plaintext",
          fileName: activeFile?.path || "untitled",
          model: selectedModel,
          action: copilotAction,
        }),
      });
      const data = await res.json();
      setCopilotResult(data.result || data.error || "No result");
    } catch (e) {
      setCopilotResult(`Error: ${e}`);
    }
    setCopilotLoading(false);
  };

  const applyCopilotResult = () => {
    if (copilotResult && activeFile) {
      if (copilotAction === "complete") {
        setEditorContent(editorContent + "\n" + copilotResult);
      } else {
        setEditorContent(copilotResult);
      }
      setUnsavedChanges((s) => new Set(s).add(activeFile.id));
    }
  };

  // Agent
  const runAgent = async () => {
    if (!agentInput.trim() || !selectedModel || agentRunning) return;
    setAgentRunning(true);
    try {
      const res = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: agentInput,
          model: selectedModel,
          projectId: activeProject?.id,
        }),
      });
      const task = await res.json();
      if (task.id) {
        setAgentTasks((t) => [task, ...t]);
      }
      setAgentInput("");
      if (activeProject) loadFiles(activeProject.id);
    } catch { /* ignore */ }
    setAgentRunning(false);
  };

  // Run Code
  const runCode = async () => {
    if (!activeFile || !editorContent.trim() || codeRunning) return;
    setCodeRunning(true);
    setBottomPanel("output");

    const lang = activeFile.language || "plaintext";
    
    // Check if language is installed
    if (!isLanguageInstalled(lang)) {
      const langInfo = languages.find(l => l.name === lang);
      const output = {
        stdout: "",
        stderr: `Language "${lang}" is not installed.\n\nTo install it:\n1. Click the Language Store icon (</>) in the top toolbar\n2. Find "${langInfo?.displayName || lang}" in the list\n3. Click "Install"\n\nPre-installed languages: JavaScript, Python`,
        exitCode: 1,
        language: lang,
        elapsed: 0,
        fileName: activeFile.path,
        timestamp: new Date().toLocaleTimeString(),
      };
      setRunOutput(output);
      setRunHistory((h) => [output, ...h].slice(0, 20));
      setCodeRunning(false);
      return;
    }

    const supported = ["javascript", "typescript", "python", "shell", "json", "html", "rust", "go", "java", "cpp", "c", "ruby", "php", "swift", "kotlin", "r", "perl", "lua"];
    
    if (!supported.includes(lang)) {
      const output = {
        stdout: "",
        stderr: `Language "${lang}" is installed but not yet supported for execution.\n\nSupported languages: JavaScript, TypeScript, Python, Shell, JSON, Rust, Go, Java, C++, C, Ruby, PHP, Swift, Kotlin, R, Perl, Lua`,
        exitCode: 1,
        language: lang,
        elapsed: 0,
        fileName: activeFile.path,
        timestamp: new Date().toLocaleTimeString(),
      };
      setRunOutput(output);
      setRunHistory((h) => [output, ...h].slice(0, 20));
      setCodeRunning(false);
      return;
    }

    try {
      const res = await fetch("/api/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: editorContent,
          language: lang,
          fileName: activeFile.path,
        }),
      });
      const data = await res.json();
      const output = {
        stdout: data.stdout || "",
        stderr: data.stderr || data.error || "",
        exitCode: data.exitCode ?? (data.error ? 1 : 0),
        language: data.language || lang,
        elapsed: data.elapsed || 0,
        fileName: activeFile.path,
        timestamp: new Date().toLocaleTimeString(),
      };
      setRunOutput(output);
      setRunHistory((h) => [output, ...h].slice(0, 20));
    } catch (e) {
      const output = {
        stdout: "",
        stderr: `Failed to run code: ${e}`,
        exitCode: 1,
        language: lang,
        elapsed: 0,
        fileName: activeFile.path,
        timestamp: new Date().toLocaleTimeString(),
      };
      setRunOutput(output);
      setRunHistory((h) => [output, ...h].slice(0, 20));
    }
    setCodeRunning(false);
  };

  const clearOutput = () => {
    setRunOutput(null);
    setRunHistory([]);
  };

  const isRunnable = (lang: string) => {
    return ["javascript", "typescript", "python", "shell", "json"].includes(lang);
  };

  // Terminal
  const handleTerminalCommand = async (cmd: string) => {
    const newHistory = [...terminalHistory, `$ ${cmd}`];
    const parts = cmd.trim().split(/\s+/);
    const command = parts[0]?.toLowerCase();

    switch (command) {
      case "help":
         newHistory.push(
          "Available commands:",
          "  help          - Show this help",
          "  clear         - Clear terminal",
          "  ls            - List project files",
          "  cat <file>    - Display file contents",
          "  pwd           - Current project",
          "  models        - List AI models",
          "  ask <prompt>  - Ask AI a question",
          "  run           - Run current file",
          "  save          - Save current file",
          "  status        - Show connection status",
          "  projects      - List all projects",
          ""
        );
        break;
      case "clear":
        setTerminalHistory([]);
        return;
      case "ls":
        if (files.length === 0) {
          newHistory.push("(no files)", "");
        } else {
          files.forEach((f) => newHistory.push(`  ${f.path}`));
          newHistory.push("");
        }
        break;
      case "cat": {
        const fileName = parts.slice(1).join(" ");
        const file = files.find((f) => f.path === fileName);
        if (file) {
          newHistory.push(file.content || "(empty)", "");
        } else {
          newHistory.push(`File not found: ${fileName}`, "");
        }
        break;
      }
      case "pwd":
        newHistory.push(activeProject ? `Project: ${activeProject.name}` : "No project open", "");
        break;
      case "run": {
        if (!activeFile) {
          newHistory.push("No file open. Open a file first.", "");
          break;
        }
        newHistory.push(`Running ${activeFile.path}...`);
        setTerminalHistory([...newHistory]);
        try {
          const res = await fetch("/api/run", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              code: editorContent,
              language: activeFile.language || "plaintext",
              fileName: activeFile.path,
            }),
          });
          const data = await res.json();
          newHistory.pop();
          if (data.stdout) newHistory.push(data.stdout);
          if (data.stderr) newHistory.push(`stderr: ${data.stderr}`);
          if (!data.stdout && !data.stderr) newHistory.push("(no output)");
          newHistory.push(`Exit code: ${data.exitCode ?? 0} (${data.elapsed || 0}ms)`, "");
        } catch (e) {
          newHistory.pop();
          newHistory.push(`Error: ${e}`, "");
        }
        break;
      }
      case "models":
        if (models.length === 0) {
          newHistory.push("No models available. Connect to Ollama first.", "");
        } else {
          models.forEach((m) => newHistory.push(`  ${m.name} (${formatBytes(m.size)})`));
          newHistory.push("");
        }
        break;
      case "save":
        if (activeFile) {
          await saveFile(activeFile, editorContent);
          newHistory.push(`Saved: ${activeFile.path}`, "");
        } else {
          newHistory.push("No file open", "");
        }
        break;
      case "status":
        newHistory.push(
          `Ollama: ${ollamaConnected ? "Connected ✓" : "Disconnected ✗"}`,
          `URL: ${ollamaUrl}`,
          `Models: ${models.length}`,
          `Model: ${selectedModel || "none selected"}`,
          ""
        );
        break;
      case "projects":
        if (projects.length === 0) {
          newHistory.push("No projects", "");
        } else {
          projects.forEach((p) => newHistory.push(`  ${p.id}: ${p.name}`));
          newHistory.push("");
        }
        break;
      case "ask": {
        const prompt = parts.slice(1).join(" ");
        if (!prompt) {
          newHistory.push("Usage: ask <question>", "");
          break;
        }
        if (!selectedModel) {
          newHistory.push("No model selected. Configure in Models panel.", "");
          break;
        }
        newHistory.push("Thinking...");
        setTerminalHistory([...newHistory]);
        try {
          const res = await fetch("/api/copilot", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ code: prompt, model: selectedModel, action: "explain" }),
          });
          const data = await res.json();
          newHistory.pop(); // Remove "Thinking..."
          newHistory.push(data.result || data.error || "No response", "");
        } catch (e) {
          newHistory.pop();
          newHistory.push(`Error: ${e}`, "");
        }
        break;
      }
      default:
        if (cmd.trim()) {
          newHistory.push(`Command not found: ${command}. Type "help" for available commands.`, "");
        }
    }
    setTerminalHistory(newHistory);
  };

  // Model management
  const saveOllamaUrl = async () => {
    try {
      await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: "ollamaUrl", value: ollamaUrl }),
      });
      loadModels();
      setStatusMessage("Settings saved!");
      setTimeout(() => setStatusMessage(""), 3000);
    } catch { /* ignore */ }
  };

  const pullModel = async () => {
    if (!pullModelName.trim()) return;
    setPullingModel(true);
    setStatusMessage(`Pulling ${pullModelName}...`);
    try {
      await fetch("/api/models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "pull", model: pullModelName }),
      });
      setPullModelName("");
      loadModels();
      setStatusMessage("Model pulled successfully!");
    } catch (e) {
      setStatusMessage(`Error: ${e}`);
    }
    setPullingModel(false);
    setTimeout(() => setStatusMessage(""), 5000);
  };

  const deleteModel = async (name: string) => {
    try {
      await fetch("/api/models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", model: name }),
      });
      loadModels();
    } catch { /* ignore */ }
  };

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
        handleSave();
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "b") {
        e.preventDefault();
        setSidebarOpen((s) => !s);
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "`") {
        e.preventDefault();
        setBottomPanel((p) => p === "terminal" ? null : "terminal");
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        runCode();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
  };

  const getFileIcon = (path: string) => {
    const ext = path.split(".").pop()?.toLowerCase();
    switch (ext) {
      case "ts": case "tsx": return <span className="text-blue-400 text-xs font-bold mr-1.5">TS</span>;
      case "js": case "jsx": return <span className="text-yellow-400 text-xs font-bold mr-1.5">JS</span>;
      case "py": return <span className="text-green-400 text-xs font-bold mr-1.5">PY</span>;
      case "html": return <span className="text-orange-400 text-xs font-bold mr-1.5">{"<>"}</span>;
      case "css": case "scss": return <span className="text-purple-400 text-xs font-bold mr-1.5">#</span>;
      case "json": return <span className="text-yellow-300 text-xs font-bold mr-1.5">{"{}"}</span>;
      case "md": return <span className="text-gray-400 text-xs font-bold mr-1.5">MD</span>;
      default: return <File size={14} className="mr-1.5 text-gray-400" />;
    }
  };

  // Render
  return (
    <div className="h-screen flex flex-col overflow-hidden" style={{ background: "var(--bg-tertiary)" }}>
      {/* Top Toolbar */}
      <div className="flex items-center justify-between px-3 py-1.5" style={{ background: "var(--bg-secondary)", borderBottom: "1px solid var(--border)" }}>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded flex items-center justify-center overflow-hidden cursor-pointer hover:opacity-80 transition-opacity" 
                 style={{ background: "var(--accent)" }}
                 onClick={() => setActiveFile(null)}>
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M4 3H6V7H4V3Z" fill="#000"/>
                <path d="M12 3H14V7H12V3Z" fill="#000"/>
                <path d="M2 7H4V10H2V7Z" fill="#000"/>
                <path d="M14 7H16V10H14V7Z" fill="#000"/>
                <path d="M4 10H14V12H4V10Z" fill="#000"/>
                <path d="M8 12H10V16H8V12Z" fill="#000"/>
              </svg>
            </div>
            <span className="font-bold text-sm tracking-tighter cursor-pointer hover:text-[var(--accent)] transition-colors" 
                  style={{ color: "var(--text-primary)" }}
                  onClick={() => setActiveFile(null)}>
              SOLO IDE
            </span>
          </div>
          <div className="h-4 w-px" style={{ background: "var(--border)" }} />
          <button 
            onClick={() => setActiveFile(null)} 
            className="btn-ghost w-7 h-7 flex items-center justify-center font-bold text-xs rounded border border-[var(--border)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-all"
            title="Go to Home / Welcome Screen"
          >
            H
          </button>
          <div className="h-4 w-px" style={{ background: "var(--border)" }} />
          <button onClick={() => setSidebarOpen(!sidebarOpen)} className="btn-ghost p-1.5" title="Toggle sidebar (Ctrl+B)">
            {sidebarOpen ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
          </button>
          <button onClick={handleSave} className="btn-ghost p-1.5" title="Save (Ctrl+S)">
            <Save size={16} />
          </button>
          <div className="h-4 w-px" style={{ background: "var(--border)" }} />
          {/* Run Button */}
          <button
            onClick={runCode}
            disabled={!activeFile || codeRunning || !isRunnable(activeFile?.language || "")}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold transition-all ${
              activeFile && isRunnable(activeFile.language || "")
                ? codeRunning
                  ? "bg-red-500/20 text-red-400 border border-red-500/30"
                  : "bg-[var(--accent)]/10 text-[var(--accent)] border border-[var(--accent)]/30 hover:bg-[var(--accent)]/20"
                : "opacity-40 cursor-not-allowed border border-transparent"
            }`}
            title={activeFile && isRunnable(activeFile.language || "") ? "Run Code (Ctrl+Enter)" : "Open a runnable file (JS, TS, Python, Shell)"}
          >
            {codeRunning ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                <span>Running</span>
              </>
            ) : (
              <>
                <Play size={14} className="fill-current" />
                <span>Run</span>
              </>
            )}
          </button>
        </div>

        <div className="flex items-center gap-2">
          {/* Model selector */}
          <div className="flex items-center gap-2">
            <div className={`w-2 h-2 rounded-full ${ollamaConnected ? "bg-green-400" : "bg-red-400"}`} />
            <select
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              className="input-dark py-1 px-2 text-xs"
              style={{ width: "180px" }}
            >
              <option value="">Select model...</option>
              {models.map((m) => (
                <option key={m.name} value={m.name}>{m.name}</option>
              ))}
            </select>
          </div>
          <div className="h-4 w-px" style={{ background: "var(--border)" }} />
          {/* Right panel toggles */}
          <button onClick={() => setRightPanel(rightPanel === "chat" ? null : "chat")} className={`btn-ghost p-1.5 ${rightPanel === "chat" ? "!bg-[var(--bg-surface)]" : ""}`} title="AI Chat">
            <MessageSquare size={16} />
          </button>
          <button onClick={() => setRightPanel(rightPanel === "copilot" ? null : "copilot")} className={`btn-ghost p-1.5 ${rightPanel === "copilot" ? "!bg-[var(--bg-surface)]" : ""}`} title="Copilot">
            <Sparkles size={16} />
          </button>
          <button onClick={() => setRightPanel(rightPanel === "agent" ? null : "agent")} className={`btn-ghost p-1.5 ${rightPanel === "agent" ? "!bg-[var(--bg-surface)]" : ""}`} title="Agent">
            <Bot size={16} />
          </button>
          <button onClick={() => setRightPanel(rightPanel === "models" ? null : "models")} className={`btn-ghost p-1.5 ${rightPanel === "models" ? "!bg-[var(--bg-surface)]" : ""}`} title="Models">
            <Cpu size={16} />
          </button>
          <button onClick={() => setRightPanel(rightPanel === "languages" ? null : "languages")} className={`btn-ghost p-1.5 ${rightPanel === "languages" ? "!bg-[var(--bg-surface)]" : ""}`} title="Language Store">
            <Code2 size={16} />
          </button>
          <button onClick={() => setRightPanel(rightPanel === "settings" ? null : "settings")} className={`btn-ghost p-1.5 ${rightPanel === "settings" ? "!bg-[var(--bg-surface)]" : ""}`} title="Settings">
            <Settings size={16} />
          </button>
          <div className="h-4 w-px" style={{ background: "var(--border)" }} />
          <button onClick={() => setBottomPanel(bottomPanel === "terminal" ? null : "terminal")} className={`btn-ghost p-1.5 ${bottomPanel === "terminal" ? "!bg-[var(--bg-surface)]" : ""}`} title="Terminal (Ctrl+`)">
            <Terminal size={16} />
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        {sidebarOpen && (
          <div className="flex flex-col" style={{ width: "260px", background: "var(--bg-secondary)", borderRight: "1px solid var(--border)" }}>
            {/* Project Explorer */}
            <div className="panel-header">
              <span className="flex items-center gap-1.5">
                <Layers size={12} />
                Explorer
              </span>
              <div className="flex gap-1">
                <button onClick={() => setShowNewProject(true)} className="btn-ghost p-0.5" title="New Project">
                  <FolderPlus size={14} />
                </button>
                {activeProject && (
                  <button onClick={() => setShowNewFile(true)} className="btn-ghost p-0.5" title="New File">
                    <Plus size={14} />
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto py-1">
              {/* New Project Dialog */}
              {showNewProject && (
                <div className="p-3 animate-slide-in" style={{ borderBottom: "1px solid var(--border)" }}>
                  <input
                    type="text"
                    placeholder="Project name..."
                    value={newProjectName}
                    onChange={(e) => setNewProjectName(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && createProject()}
                    className="input-dark mb-2"
                    autoFocus
                  />
                  <div className="flex gap-1 mb-2 flex-wrap">
                    {["blank", "react", "python", "node"].map((t) => (
                      <button
                        key={t}
                        onClick={() => setNewProjectTemplate(t)}
                        className={`text-xs px-2 py-1 rounded ${newProjectTemplate === t ? "btn-primary" : "btn-ghost"}`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <button onClick={createProject} className="btn-primary text-xs flex-1">Create</button>
                    <button onClick={() => setShowNewProject(false)} className="btn-ghost text-xs">Cancel</button>
                  </div>
                </div>
              )}

              {/* New File Dialog */}
              {showNewFile && activeProject && (
                <div className="p-3 animate-slide-in" style={{ borderBottom: "1px solid var(--border)" }}>
                  <input
                    type="text"
                    placeholder="File path (e.g., src/utils.ts)..."
                    value={newFileName}
                    onChange={(e) => setNewFileName(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && createFile()}
                    className="input-dark mb-2"
                    autoFocus
                  />
                  <div className="flex gap-2">
                    <button onClick={createFile} className="btn-primary text-xs flex-1">Create</button>
                    <button onClick={() => setShowNewFile(false)} className="btn-ghost text-xs">Cancel</button>
                  </div>
                </div>
              )}

              {/* Projects */}
              {projects.length === 0 && !showNewProject && (
                <div className="p-4 text-center" style={{ color: "var(--text-muted)" }}>
                  <FolderOpen size={32} className="mx-auto mb-2 opacity-50" />
                  <p className="text-xs mb-2">No projects yet</p>
                  <button onClick={() => setShowNewProject(true)} className="btn-primary text-xs">
                    Create Project
                  </button>
                </div>
              )}

              {projects.map((project) => (
                <div key={project.id}>
                  <div
                    className="flex items-center gap-1 px-2 py-1.5 cursor-pointer text-sm group"
                    style={{
                      background: activeProject?.id === project.id ? "var(--bg-surface)" : undefined,
                      color: activeProject?.id === project.id ? "var(--text-primary)" : "var(--text-secondary)",
                    }}
                    onClick={() => setActiveProject(project)}
                  >
                    {activeProject?.id === project.id ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                    <FolderOpen size={14} className="text-blue-400" />
                    <span className="flex-1 truncate text-xs">{project.name}</span>
                    <button
                      onClick={(e) => { e.stopPropagation(); deleteProject(project.id); }}
                      className="opacity-0 group-hover:opacity-100 btn-ghost p-0.5"
                    >
                      <Trash2 size={12} className="text-red-400" />
                    </button>
                  </div>
                  {activeProject?.id === project.id && (
                    <div className="ml-4">
                      {files.map((file) => (
                        <div
                          key={file.id}
                          className="flex items-center gap-0.5 px-2 py-1 cursor-pointer text-xs group"
                          style={{
                            background: activeFile?.id === file.id ? "var(--bg-surface)" : undefined,
                            color: activeFile?.id === file.id ? "var(--text-primary)" : "var(--text-secondary)",
                          }}
                          onClick={() => openFile(file)}
                        >
                          {getFileIcon(file.path)}
                          <span className="flex-1 truncate">{file.path}</span>
                          {unsavedChanges.has(file.id) && <span className="w-2 h-2 rounded-full bg-yellow-400 mr-1" />}
                          <button
                            onClick={(e) => { e.stopPropagation(); deleteFile(file.id); }}
                            className="opacity-0 group-hover:opacity-100 btn-ghost p-0.5"
                          >
                            <Trash2 size={10} className="text-red-400" />
                          </button>
                        </div>
                      ))}
                      {files.length === 0 && (
                        <p className="px-4 py-2 text-xs" style={{ color: "var(--text-muted)" }}>No files</p>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Center: Editor Area */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Tabs */}
          {openFiles.length > 0 && (
            <div className="flex items-center" style={{ background: "var(--bg-secondary)", borderBottom: "1px solid var(--border)" }}>
              <div className="flex overflow-x-auto flex-1">
                {openFiles.map((file) => (
                  <div
                    key={file.id}
                    className={`flex items-center gap-1.5 px-3 py-2 cursor-pointer text-xs border-r group min-w-0 ${
                      activeFile?.id === file.id ? "tab-active" : ""
                    }`}
                    style={{
                      borderColor: "var(--border)",
                      color: activeFile?.id === file.id ? "var(--text-primary)" : "var(--text-secondary)",
                      background: activeFile?.id === file.id ? "var(--bg-primary)" : undefined,
                    }}
                    onClick={() => { setActiveFile(file); setEditorContent(file.content || ""); }}
                  >
                    {getFileIcon(file.path)}
                    <span className="truncate max-w-[120px]">{file.path.split("/").pop()}</span>
                    {unsavedChanges.has(file.id) && <span className="w-1.5 h-1.5 rounded-full bg-yellow-400" />}
                    <button
                      onClick={(e) => { e.stopPropagation(); closeFile(file.id); }}
                      className="opacity-0 group-hover:opacity-100 hover:bg-[var(--bg-hover)] rounded p-0.5 ml-1"
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
              {/* Inline Run Button in Tab Bar */}
              {activeFile && isRunnable(activeFile.language || "") && (
                <button
                  onClick={runCode}
                  disabled={codeRunning}
                  className="flex items-center gap-1.5 px-3 py-1.5 mx-1 rounded text-xs font-medium transition-all shrink-0"
                  style={{
                    background: codeRunning ? "rgba(239,68,68,0.15)" : "rgba(34,197,94,0.15)",
                    color: codeRunning ? "#f87171" : "#4ade80",
                  }}
                  title="Run Code (Ctrl+Enter)"
                >
                  {codeRunning ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} className="fill-current" />}
                  {codeRunning ? "Stop" : "Run"}
                </button>
              )}
            </div>
          )}

          {/* Editor / Welcome */}
          <div className="flex-1 overflow-hidden flex flex-col">
            {activeFile ? (
              <div className="flex-1 overflow-hidden">
                <CodeEditor
                  content={editorContent}
                  language={activeFile.language || "plaintext"}
                  onChange={handleEditorChange}
                />
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center font-mono" style={{ background: "var(--bg-primary)" }}>
                <div className="text-center max-w-2xl px-6">
                  {/* Banner */}
                  <div className="inline-flex items-center gap-2 px-4 py-1 border rounded mb-12 animate-slide-in" 
                       style={{ borderColor: "var(--accent)", background: "rgba(229, 139, 139, 0.05)", color: "var(--accent)" }}>
                    <span className="text-lg">✻</span>
                    <span className="text-sm font-medium tracking-wide">Welcome to Solo IDE research preview!</span>
                  </div>

                  {/* ASCII Logo & Robot Claw */}
                  <div className="mb-8 select-none pointer-events-none animate-slide-in flex flex-col items-center" style={{ color: "var(--accent)" }}>
                    <div className="mb-6 p-4 border-2 rounded-xl" style={{ borderColor: "var(--accent)", background: "rgba(229, 139, 139, 0.05)" }}>
                      <svg width="64" height="64" viewBox="0 0 18 18" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M4 3H6V7H4V3Z" fill="currentColor"/>
                        <path d="M12 3H14V7H12V3Z" fill="currentColor"/>
                        <path d="M2 7H4V10H2V7Z" fill="currentColor"/>
                        <path d="M14 7H16V10H14V7Z" fill="currentColor"/>
                        <path d="M4 10H14V12H4V10Z" fill="currentColor"/>
                        <path d="M8 12H10V16H8V12Z" fill="currentColor"/>
                      </svg>
                    </div>
                    <pre className="text-[12px] md:text-[16px] leading-[1.1] font-bold" style={{ textShadow: "4px 4px 0px rgba(229, 139, 139, 0.2)" }}>
{`
  ██████  ██████  ██      ██████      ██ ██████  ███████ 
 ██      ██    ██ ██     ██    ██     ██ ██   ██ ██      
  █████  ██    ██ ██     ██    ██     ██ ██   ██ █████   
      ██ ██    ██ ██     ██    ██     ██ ██   ██ ██      
  ██████  ██████  ███████  ██████      ██ ██████  ███████ 
`}
                    </pre>
                  </div>

                  {/* Description */}
                  <div className="space-y-4 mb-12 text-left md:text-center animate-slide-in" style={{ animationDelay: "0.1s" }}>
                    <p className="text-sm" style={{ color: "var(--text-primary)" }}>
                      Solo IDE is powered by local AI models via Ollama.
                    </p>
                    <p className="text-sm" style={{ color: "var(--text-muted)" }}>
                      Experience fully autonomous coding and AI-assisted development.
                    </p>
                  </div>

                  {/* Actions */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8 animate-slide-in" style={{ animationDelay: "0.2s" }}>
                    <button 
                      onClick={() => setShowNewProject(true)}
                      className="flex items-center justify-between p-4 rounded border transition-all hover:bg-[var(--bg-surface)] hover:border-[var(--accent)] group"
                      style={{ background: "var(--bg-secondary)", borderColor: "var(--border)" }}
                    >
                      <div className="flex items-center gap-3">
                        <FolderPlus size={18} className="group-hover:text-[var(--accent)]" />
                        <span className="text-sm font-medium">Start New Project</span>
                      </div>
                      <ChevronRight size={14} className="opacity-50" />
                    </button>
                    <button 
                      onClick={() => setRightPanel("models")}
                      className="flex items-center justify-between p-4 rounded border transition-all hover:bg-[var(--bg-surface)] hover:border-[var(--accent)] group"
                      style={{ background: "var(--bg-secondary)", borderColor: "var(--border)" }}
                    >
                      <div className="flex items-center gap-3">
                        <Cpu size={18} className="group-hover:text-[var(--accent)]" />
                        <span className="text-sm font-medium">Manage Models</span>
                      </div>
                      <ChevronRight size={14} className="opacity-50" />
                    </button>
                  </div>

                  <div className="animate-slide-in flex items-center justify-center gap-2 text-xs" style={{ animationDelay: "0.3s", color: "var(--text-muted)" }}>
                    <span className="text-blue-400">Press Ctrl+Enter to run code</span>
                    <span>•</span>
                    <span className={`flex items-center gap-1.5 ${ollamaConnected ? "text-green-400" : "text-red-400"}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${ollamaConnected ? "bg-green-400 shadow-[0_0_8px_rgba(74,222,128,0.5)]" : "bg-red-400"}`} />
                      {ollamaConnected ? "Ollama Connected" : "Ollama Offline"}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Bottom Panel */}
            {bottomPanel && (
              <div style={{ height: "260px", background: "var(--bg-secondary)", borderTop: "1px solid var(--border)" }}>
                <div className="panel-header">
                  <div className="flex gap-1">
                    <button
                      onClick={() => setBottomPanel("terminal")}
                      className={`text-xs px-2.5 py-1 rounded flex items-center gap-1.5 transition-all ${
                        bottomPanel === "terminal"
                          ? "bg-[var(--bg-surface)] text-[var(--text-primary)]"
                          : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
                      }`}
                    >
                      <Terminal size={12} /> Terminal
                    </button>
                    <button
                      onClick={() => setBottomPanel("output")}
                      className={`text-xs px-2.5 py-1 rounded flex items-center gap-1.5 transition-all ${
                        bottomPanel === "output"
                          ? "bg-[var(--bg-surface)] text-[var(--text-primary)]"
                          : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
                      }`}
                    >
                      <MonitorPlay size={12} /> Output
                      {runOutput && (
                        <span className={`w-1.5 h-1.5 rounded-full ${runOutput.exitCode === 0 ? "bg-green-400" : "bg-red-400"}`} />
                      )}
                    </button>
                  </div>
                  <div className="flex items-center gap-1">
                    {bottomPanel === "output" && (
                      <>
                        <button
                          onClick={runCode}
                          disabled={!activeFile || codeRunning || !isRunnable(activeFile?.language || "")}
                          className="btn-ghost p-0.5 text-green-400 hover:text-green-300 disabled:opacity-30"
                          title="Run (Ctrl+Enter)"
                        >
                          {codeRunning ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
                        </button>
                        <button onClick={clearOutput} className="btn-ghost p-0.5" title="Clear output">
                          <Trash2 size={14} />
                        </button>
                      </>
                    )}
                    <button onClick={() => setBottomPanel(null)} className="btn-ghost p-0.5">
                      <X size={14} />
                    </button>
                  </div>
                </div>

                {/* Terminal Content */}
                {bottomPanel === "terminal" && (
                  <div className="flex flex-col" style={{ height: "calc(100% - 36px)" }}>
                    <div className="flex-1 overflow-y-auto p-2 font-mono text-xs" style={{ color: "var(--text-secondary)" }}>
                      {terminalHistory.map((line, i) => (
                        <div key={i} className={line.startsWith("$") ? "text-green-400" : ""}>{line || "\u00A0"}</div>
                      ))}
                      <div ref={terminalEndRef} />
                    </div>
                    <div className="flex items-center px-2 pb-2 gap-2">
                      <span className="text-green-400 text-xs font-mono">$</span>
                      <input
                        type="text"
                        value={terminalInput}
                        onChange={(e) => setTerminalInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && terminalInput.trim()) {
                            handleTerminalCommand(terminalInput);
                            setTerminalInput("");
                          }
                        }}
                        className="flex-1 bg-transparent outline-none font-mono text-xs"
                        style={{ color: "var(--text-primary)" }}
                        placeholder="Type a command..."
                      />
                    </div>
                  </div>
                )}

                {/* Output Content */}
                {bottomPanel === "output" && (
                  <div className="flex flex-col" style={{ height: "calc(100% - 36px)" }}>
                    {runOutput ? (
                      <div className="flex-1 overflow-y-auto">
                        {/* Run Info Bar */}
                        <div className="flex items-center gap-3 px-3 py-1.5 text-xs border-b" style={{ borderColor: "var(--border)", background: runOutput.exitCode === 0 ? "rgba(34,197,94,0.06)" : "rgba(239,68,68,0.06)" }}>
                          <span className="flex items-center gap-1.5">
                            {runOutput.exitCode === 0
                              ? <CircleCheck size={13} className="text-green-400" />
                              : <CircleX size={13} className="text-red-400" />
                            }
                            <span style={{ color: runOutput.exitCode === 0 ? "#4ade80" : "#f87171" }}>
                              {runOutput.exitCode === 0 ? "Success" : `Exit code ${runOutput.exitCode}`}
                            </span>
                          </span>
                          <span className="flex items-center gap-1" style={{ color: "var(--text-muted)" }}>
                            <Clock size={11} /> {runOutput.elapsed}ms
                          </span>
                          <span style={{ color: "var(--text-muted)" }}>{runOutput.fileName}</span>
                          <span className="px-1.5 py-0.5 rounded text-xs" style={{ background: "var(--bg-surface)", color: "var(--text-muted)" }}>
                            {runOutput.language}
                          </span>
                          <span style={{ color: "var(--text-muted)" }} className="ml-auto">{runOutput.timestamp}</span>
                        </div>

                        {/* stdout */}
                        {runOutput.stdout && (
                          <div className="px-3 py-2">
                            <pre className="font-mono text-xs whitespace-pre-wrap" style={{ color: "var(--text-primary)" }}>
                              {runOutput.stdout}
                            </pre>
                          </div>
                        )}

                        {/* stderr */}
                        {runOutput.stderr && (
                          <div className="px-3 py-2" style={{ borderTop: runOutput.stdout ? "1px solid var(--border)" : undefined }}>
                            <pre className="font-mono text-xs whitespace-pre-wrap text-red-400">
                              {runOutput.stderr}
                            </pre>
                          </div>
                        )}

                        {!runOutput.stdout && !runOutput.stderr && (
                          <div className="px-3 py-2 text-xs" style={{ color: "var(--text-muted)" }}>
                            (no output)
                          </div>
                        )}

                        {/* Run History */}
                        {runHistory.length > 1 && (
                          <div className="px-3 py-2" style={{ borderTop: "1px solid var(--border)" }}>
                            <p className="text-xs font-medium mb-2" style={{ color: "var(--text-muted)" }}>Previous Runs</p>
                            <div className="space-y-1">
                              {runHistory.slice(1, 6).map((run, i) => (
                                <button
                                  key={i}
                                  onClick={() => setRunOutput(run)}
                                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded text-xs text-left transition-all hover:bg-[var(--bg-surface)]"
                                >
                                  {run.exitCode === 0
                                    ? <CircleCheck size={11} className="text-green-400 shrink-0" />
                                    : <CircleX size={11} className="text-red-400 shrink-0" />
                                  }
                                  <span className="truncate" style={{ color: "var(--text-secondary)" }}>{run.fileName}</span>
                                  <span className="shrink-0" style={{ color: "var(--text-muted)" }}>{run.elapsed}ms</span>
                                  <span className="shrink-0 ml-auto" style={{ color: "var(--text-muted)" }}>{run.timestamp}</span>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                        <div ref={outputEndRef} />
                      </div>
                    ) : (
                      <div className="flex-1 flex flex-col items-center justify-center text-center">
                        <MonitorPlay size={28} className="mb-2 opacity-30" style={{ color: "var(--text-muted)" }} />
                        <p className="text-xs" style={{ color: "var(--text-muted)" }}>No output yet</p>
                        <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>
                          Open a file and click <Play size={10} className="inline text-green-400" /> <strong>Run</strong> or press <kbd className="px-1 py-0.5 rounded text-xs" style={{ background: "var(--bg-surface)" }}>Ctrl+Enter</kbd>
                        </p>
                        <p className="text-xs mt-2" style={{ color: "var(--text-muted)" }}>
                          Supports: JavaScript, TypeScript, Python, Shell
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Panel */}
        {rightPanel && (
          <div className="flex flex-col" style={{ width: "380px", background: "var(--bg-secondary)", borderLeft: "1px solid var(--border)" }}>
            {/* AI Chat Panel */}
            {rightPanel === "chat" && (
              <>
                <div className="panel-header">
                  <span className="flex items-center gap-1.5"><MessageSquare size={12} /> AI Chat</span>
                  <button onClick={() => setRightPanel(null)} className="btn-ghost p-0.5"><X size={14} /></button>
                </div>
                <div className="flex-1 overflow-y-auto p-3 space-y-3">
                  {chatMessages.length === 0 && (
                    <div className="text-center py-8">
                      <MessageSquare size={32} className="mx-auto mb-2 opacity-30" style={{ color: "var(--text-muted)" }} />
                      <p className="text-xs" style={{ color: "var(--text-muted)" }}>Start a conversation with your AI assistant</p>
                      <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>It has context of your current file</p>
                    </div>
                  )}
                  {chatMessages.map((msg, i) => (
                    <div key={i} className={`animate-slide-in ${msg.role === "user" ? "flex justify-end" : ""}`}>
                      <div
                        className="rounded-lg px-3 py-2 text-sm max-w-[95%]"
                        style={{
                          background: msg.role === "user" ? "var(--accent)" : "var(--bg-surface)",
                          color: msg.role === "user" ? "var(--bg-tertiary)" : "var(--text-primary)",
                        }}
                      >
                        <div className="markdown-content whitespace-pre-wrap break-words text-xs">{msg.content || (chatStreaming && i === chatMessages.length - 1 ? "..." : "")}</div>
                      </div>
                    </div>
                  ))}
                  <div ref={chatEndRef} />
                </div>
                <div className="p-3" style={{ borderTop: "1px solid var(--border)" }}>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && sendChat()}
                      className="input-dark flex-1"
                      placeholder={selectedModel ? "Ask AI anything..." : "Select a model first..."}
                      disabled={!selectedModel || chatStreaming}
                    />
                    <button onClick={sendChat} disabled={!selectedModel || chatStreaming} className="btn-primary px-3">
                      {chatStreaming ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                    </button>
                  </div>
                </div>
              </>
            )}

            {/* Copilot Panel */}
            {rightPanel === "copilot" && (
              <>
                <div className="panel-header">
                  <span className="flex items-center gap-1.5"><Sparkles size={12} /> Code Copilot</span>
                  <button onClick={() => setRightPanel(null)} className="btn-ghost p-0.5"><X size={14} /></button>
                </div>
                <div className="flex-1 overflow-y-auto p-3">
                  <p className="text-xs mb-3" style={{ color: "var(--text-muted)" }}>
                    Select an action to perform on your current code:
                  </p>
                  <div className="grid grid-cols-2 gap-2 mb-4">
                    {[
                      { key: "complete", icon: <Code2 size={14} />, label: "Complete", color: "text-blue-400" },
                      { key: "fix", icon: <Bug size={14} />, label: "Fix Bugs", color: "text-red-400" },
                      { key: "refactor", icon: <Wrench size={14} />, label: "Refactor", color: "text-yellow-400" },
                      { key: "explain", icon: <BookOpen size={14} />, label: "Explain", color: "text-green-400" },
                      { key: "test", icon: <TestTube size={14} />, label: "Gen Tests", color: "text-purple-400" },
                      { key: "document", icon: <FileText size={14} />, label: "Document", color: "text-orange-400" },
                    ].map((action) => (
                      <button
                        key={action.key}
                        onClick={() => setCopilotAction(action.key)}
                        className={`flex items-center gap-2 p-2.5 rounded-lg text-xs transition-all ${
                          copilotAction === action.key ? "ring-1 ring-[var(--accent)]" : ""
                        }`}
                        style={{
                          background: copilotAction === action.key ? "var(--bg-surface)" : "var(--bg-tertiary)",
                          color: "var(--text-primary)",
                        }}
                      >
                        <span className={action.color}>{action.icon}</span>
                        {action.label}
                      </button>
                    ))}
                  </div>
                  <button
                    onClick={runCopilot}
                    disabled={copilotLoading || !selectedModel || !activeFile}
                    className="btn-primary w-full flex items-center justify-center gap-2 mb-4"
                  >
                    {copilotLoading ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
                    {copilotLoading ? "Processing..." : `Run ${copilotAction}`}
                  </button>
                  {!activeFile && (
                    <p className="text-xs text-center mb-4" style={{ color: "var(--text-muted)" }}>Open a file to use Copilot</p>
                  )}
                  {copilotResult && (
                    <div className="animate-slide-in">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>Result:</span>
                        <button onClick={applyCopilotResult} className="btn-ghost text-xs flex items-center gap-1" style={{ color: "var(--accent)" }}>
                          <ArrowRight size={12} /> Apply
                        </button>
                      </div>
                      <pre className="p-3 rounded-lg text-xs overflow-auto" style={{ background: "var(--bg-tertiary)", color: "var(--text-primary)", maxHeight: "400px" }}>
                        {copilotResult}
                      </pre>
                    </div>
                  )}
                </div>
              </>
            )}

            {/* Agent Panel */}
            {rightPanel === "agent" && (
              <>
                <div className="panel-header">
                  <span className="flex items-center gap-1.5"><Bot size={12} /> Autonomous Agent</span>
                  <button onClick={() => setRightPanel(null)} className="btn-ghost p-0.5"><X size={14} /></button>
                </div>
                <div className="flex-1 overflow-y-auto p-3">
                  <p className="text-xs mb-3" style={{ color: "var(--text-muted)" }}>
                    Describe a task and the agent will autonomously create/modify files to complete it.
                  </p>
                  <textarea
                    value={agentInput}
                    onChange={(e) => setAgentInput(e.target.value)}
                    className="input-dark mb-3 resize-none"
                    rows={4}
                    placeholder="e.g., Create a REST API with Express.js that has CRUD endpoints for a todo list..."
                    disabled={agentRunning}
                  />
                  <button
                    onClick={runAgent}
                    disabled={agentRunning || !selectedModel || !activeProject}
                    className="btn-primary w-full flex items-center justify-center gap-2 mb-4"
                  >
                    {agentRunning ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
                    {agentRunning ? "Agent Working..." : "Run Agent"}
                  </button>
                  {!activeProject && (
                    <p className="text-xs text-center mb-4" style={{ color: "var(--text-muted)" }}>Create a project first</p>
                  )}

                  {/* Agent Tasks History */}
                  <div className="space-y-3">
                    {agentTasks.map((task) => (
                      <div key={task.id} className="rounded-lg p-3 animate-slide-in" style={{ background: "var(--bg-tertiary)" }}>
                        <div className="flex items-start gap-2 mb-2">
                          <span className={`mt-0.5 ${
                            task.status === "completed" ? "text-green-400" :
                            task.status === "running" ? "text-yellow-400" :
                            task.status === "failed" ? "text-red-400" : "text-gray-400"
                          }`}>
                            {task.status === "completed" ? <Check size={14} /> :
                             task.status === "running" ? <Loader2 size={14} className="animate-spin" /> :
                             task.status === "failed" ? <AlertCircle size={14} /> :
                             <MoreHorizontal size={14} />}
                          </span>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-medium truncate" style={{ color: "var(--text-primary)" }}>{task.description}</p>
                            <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>{task.model} • {task.status}</p>
                          </div>
                        </div>
                        {task.steps && task.steps !== "[]" && (
                          <div className="mt-2">
                            <p className="text-xs font-medium mb-1" style={{ color: "var(--text-secondary)" }}>Steps:</p>
                            {(() => {
                              try {
                                const steps = JSON.parse(task.steps);
                                return (
                                  <ul className="space-y-0.5">
                                    {(steps as string[]).map((step: string, i: number) => (
                                      <li key={i} className="text-xs flex items-start gap-1.5" style={{ color: "var(--text-muted)" }}>
                                        <Check size={10} className="mt-0.5 text-green-400 flex-shrink-0" />
                                        <span>{step}</span>
                                      </li>
                                    ))}
                                  </ul>
                                );
                              } catch {
                                return null;
                              }
                            })()}
                          </div>
                        )}
                        {task.result && (
                          <div className="mt-2 p-2 rounded text-xs" style={{ background: "var(--bg-surface)", color: "var(--text-secondary)" }}>
                            {task.result}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* Models Panel */}
            {rightPanel === "models" && (
              <>
                <div className="panel-header">
                  <span className="flex items-center gap-1.5"><Cpu size={12} /> Ollama Models</span>
                  <div className="flex gap-1">
                    <button onClick={loadModels} className="btn-ghost p-0.5"><RefreshCw size={14} /></button>
                    <button onClick={() => setRightPanel(null)} className="btn-ghost p-0.5"><X size={14} /></button>
                  </div>
                </div>
                <div className="flex-1 overflow-y-auto p-3">
                  {/* Connection Status */}
                  <div className="rounded-lg p-3 mb-4" style={{ background: "var(--bg-tertiary)" }}>
                    <div className="flex items-center gap-2 mb-2">
                      <div className={`w-3 h-3 rounded-full ${ollamaConnected ? "bg-green-400 animate-pulse-dot" : "bg-red-400"}`} />
                      <span className="text-xs font-medium" style={{ color: "var(--text-primary)" }}>
                        {ollamaConnected ? "Connected to Ollama" : "Not Connected"}
                      </span>
                    </div>
                    <p className="text-xs" style={{ color: "var(--text-muted)" }}>URL: {ollamaUrl}</p>
                  </div>

                  {/* Pull Model */}
                  <div className="mb-4">
                    <label className="text-xs font-medium block mb-1.5" style={{ color: "var(--text-secondary)" }}>Pull a Model</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={pullModelName}
                        onChange={(e) => setPullModelName(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && pullModel()}
                        className="input-dark flex-1"
                        placeholder="e.g., codellama, deepseek-coder"
                      />
                      <button onClick={pullModel} disabled={pullingModel} className="btn-primary px-3">
                        {pullingModel ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {["codellama", "deepseek-coder:6.7b", "llama3.2", "qwen2.5-coder", "starcoder2"].map((m) => (
                        <button
                          key={m}
                          onClick={() => setPullModelName(m)}
                          className="text-xs px-2 py-0.5 rounded-full"
                          style={{ background: "var(--bg-surface)", color: "var(--text-muted)" }}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Installed Models */}
                  <label className="text-xs font-medium block mb-2" style={{ color: "var(--text-secondary)" }}>
                    Installed Models ({models.length})
                  </label>
                  <div className="space-y-2">
                    {models.map((model) => (
                      <div key={model.name} className="rounded-lg p-3 group" style={{ background: "var(--bg-tertiary)" }}>
                        <div className="flex items-center justify-between">
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-medium truncate" style={{ color: "var(--text-primary)" }}>{model.name}</p>
                            <p className="text-xs" style={{ color: "var(--text-muted)" }}>{formatBytes(model.size)}</p>
                          </div>
                          <div className="flex gap-1">
                            <button
                              onClick={() => setSelectedModel(model.name)}
                              className={`text-xs px-2 py-1 rounded ${selectedModel === model.name ? "btn-primary" : "btn-ghost"}`}
                            >
                              {selectedModel === model.name ? "Active" : "Use"}
                            </button>
                            <button
                              onClick={() => deleteModel(model.name)}
                              className="btn-ghost p-1 opacity-0 group-hover:opacity-100"
                            >
                              <Trash2 size={12} className="text-red-400" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                    {models.length === 0 && (
                      <div className="text-center py-6">
                        <Cpu size={24} className="mx-auto mb-2 opacity-30" style={{ color: "var(--text-muted)" }} />
                        <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                          {ollamaConnected ? "No models installed. Pull one above." : "Connect to Ollama to see models."}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}

            {/* Language Store Panel */}
            {rightPanel === "languages" && (
              <>
                <div className="panel-header">
                  <span className="flex items-center gap-1.5"><Code2 size={12} /> Language Store</span>
                  <div className="flex gap-1">
                    <button onClick={loadLanguages} className="btn-ghost p-0.5"><RefreshCw size={14} /></button>
                    <button onClick={() => setRightPanel(null)} className="btn-ghost p-0.5"><X size={14} /></button>
                  </div>
                </div>
                <div className="flex-1 overflow-y-auto p-3">
                  {/* Pre-installed Banner */}
                  <div className="rounded-lg p-3 mb-4 animate-slide-in" style={{ background: "rgba(34, 197, 94, 0.1)", border: "1px solid rgba(34, 197, 94, 0.3)" }}>
                    <div className="flex items-start gap-2">
                      <Check size={16} className="text-green-400 mt-0.5 shrink-0" />
                      <div>
                        <p className="text-xs font-medium" style={{ color: "var(--text-primary)" }}>Quick Start Ready</p>
                        <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                          JavaScript and Python are pre-installed. Start coding immediately!
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Installed Languages Summary */}
                  <div className="mb-4">
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                        Available Languages
                      </label>
                      <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                        {languages.filter(l => l.isInstalled).length} / {languages.length} installed
                      </span>
                    </div>
                  </div>

                  {/* Languages List */}
                  <div className="space-y-2">
                    {languages.map((lang) => (
                      <div 
                        key={lang.name} 
                        className="rounded-lg p-3 group animate-slide-in" 
                        style={{ 
                          background: lang.isInstalled ? "var(--bg-tertiary)" : "var(--bg-surface)",
                          border: lang.isInstalled ? "1px solid rgba(34, 197, 94, 0.2)" : "1px solid var(--border)",
                        }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <p className="text-xs font-medium truncate" style={{ color: "var(--text-primary)" }}>
                                {lang.displayName}
                              </p>
                              {lang.isPreinstalled && (
                                <span className="text-[9px] px-1.5 py-0.5 rounded-full font-medium" style={{ background: "rgba(34, 197, 94, 0.2)", color: "#4ade80" }}>
                                  PRE-INSTALLED
                                </span>
                              )}
                              {lang.isInstalled && !lang.isPreinstalled && (
                                <span className="text-[9px] px-1.5 py-0.5 rounded-full font-medium" style={{ background: "rgba(34, 197, 94, 0.2)", color: "#4ade80" }}>
                                  INSTALLED
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 text-xs" style={{ color: "var(--text-muted)" }}>
                              <span className="flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full" style={{ background: lang.isInstalled ? "#4ade80" : "#737373" }} />
                                {lang.isInstalled ? (lang.version || "Ready") : "Not installed"}
                              </span>
                              {lang.installedAt && (
                                <>
                                  <span>•</span>
                                  <span>Installed {new Date(lang.installedAt).toLocaleDateString()}</span>
                                </>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-1 mt-2">
                              {lang.extensions.slice(0, 5).map((ext) => (
                                <span 
                                  key={ext} 
                                  className="text-[10px] px-1.5 py-0.5 rounded" 
                                  style={{ background: "var(--bg-surface)", color: "var(--text-muted)" }}
                                >
                                  .{ext}
                                </span>
                              ))}
                            </div>
                          </div>
                          <div className="shrink-0">
                            {lang.isInstalled ? (
                              lang.isPreinstalled ? (
                                <button 
                                  disabled 
                                  className="text-xs px-3 py-1.5 rounded font-medium opacity-50 cursor-not-allowed"
                                  style={{ background: "var(--bg-surface)", color: "var(--text-muted)" }}
                                >
                                  Built-in
                                </button>
                              ) : (
                                <button 
                                  onClick={() => {}}
                                  className="text-xs px-3 py-1.5 rounded font-medium"
                                  style={{ background: "rgba(239, 68, 68, 0.15)", color: "#f87171" }}
                                  title="Cannot uninstall (would require system changes)"
                                >
                                  Installed
                                </button>
                              )
                            ) : (
                              <button 
                                onClick={() => installLanguage(lang.name)}
                                disabled={installingLang === lang.name}
                                className="text-xs px-3 py-1.5 rounded font-medium flex items-center gap-1.5 transition-all"
                                style={{ 
                                  background: installingLang === lang.name ? "var(--bg-surface)" : "var(--accent)", 
                                  color: installingLang === lang.name ? "var(--text-muted)" : "#000",
                                }}
                              >
                                {installingLang === lang.name ? (
                                  <>
                                    <Loader2 size={12} className="animate-spin" />
                                    Installing...
                                  </>
                                ) : (
                                  <>
                                    <Download size={12} />
                                    Install
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Info Box */}
                  <div className="mt-4 rounded-lg p-3" style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border)" }}>
                    <p className="text-xs font-medium mb-1" style={{ color: "var(--text-primary)" }}>About Language Support</p>
                    <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                      Installing a language adds the compiler/interpreter to this environment. 
                      Pre-installed languages (JavaScript, Python) are ready to use immediately.
                    </p>
                  </div>
                </div>
              </>
            )}

            {/* Settings Panel */}
            {rightPanel === "settings" && (
              <>
                <div className="panel-header">
                  <span className="flex items-center gap-1.5"><Settings size={12} /> Settings</span>
                  <button onClick={() => setRightPanel(null)} className="btn-ghost p-0.5"><X size={14} /></button>
                </div>
                <div className="flex-1 overflow-y-auto p-3">
                  <div className="space-y-4">
                    <div>
                      <label className="text-xs font-medium block mb-1.5" style={{ color: "var(--text-secondary)" }}>Ollama Server URL</label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={ollamaUrl}
                          onChange={(e) => setOllamaUrl(e.target.value)}
                          className="input-dark flex-1"
                          placeholder="http://localhost:11434"
                        />
                        <button onClick={saveOllamaUrl} className="btn-primary px-3">Save</button>
                      </div>
                      <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>
                        Make sure Ollama is running and accessible
                      </p>
                    </div>

                    <div className="rounded-lg p-3" style={{ background: "var(--bg-tertiary)" }}>
                      <h3 className="text-xs font-medium mb-2" style={{ color: "var(--text-primary)" }}>Keyboard Shortcuts</h3>
                      <div className="space-y-1.5">
                        {[
                          ["Ctrl+S", "Save file"],
                          ["Ctrl+Enter", "Run code"],
                          ["Ctrl+B", "Toggle sidebar"],
                          ["Ctrl+`", "Toggle terminal"],
                        ].map(([key, desc]) => (
                          <div key={key} className="flex items-center justify-between">
                            <span className="text-xs" style={{ color: "var(--text-muted)" }}>{desc}</span>
                            <kbd className="text-xs px-1.5 py-0.5 rounded" style={{ background: "var(--bg-surface)", color: "var(--text-secondary)" }}>{key}</kbd>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-lg p-3" style={{ background: "var(--bg-tertiary)" }}>
                      <h3 className="text-xs font-medium mb-2" style={{ color: "var(--text-primary)" }}>About Solo IDE</h3>
                      <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                        AI-Powered Development Environment with integrated Chat, Copilot, Autonomous Agent, and Terminal. Connect your own Ollama models for fully local AI assistance.
                      </p>
                      <div className="mt-3 space-y-1">
                        <div className="flex items-center gap-2 text-xs" style={{ color: "var(--text-muted)" }}>
                          <MessageSquare size={12} className="text-blue-400" /> AI Chat — Pair program with context awareness
                        </div>
                        <div className="flex items-center gap-2 text-xs" style={{ color: "var(--text-muted)" }}>
                          <Sparkles size={12} className="text-purple-400" /> Copilot — Complete, fix, refactor, explain, test
                        </div>
                        <div className="flex items-center gap-2 text-xs" style={{ color: "var(--text-muted)" }}>
                          <Bot size={12} className="text-green-400" /> Agent — Autonomous multi-file coding
                        </div>
                        <div className="flex items-center gap-2 text-xs" style={{ color: "var(--text-muted)" }}>
                          <Terminal size={12} className="text-orange-400" /> Terminal — AI-powered command line
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Status Bar */}
      <div className="flex items-center justify-between px-3 py-1" style={{ background: "var(--bg-surface)", borderTop: "1px solid var(--border)", fontSize: "11px", color: "var(--text-muted)" }}>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1">
            <GitBranch size={11} /> main
          </span>
          {activeFile && (
            <>
              <span>{activeFile.language}</span>
              <span>Ln {editorContent.split("\n").length}</span>
            </>
          )}
          {statusMessage && (
            <span className="text-green-400 flex items-center gap-1">
              <Check size={11} /> {statusMessage}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1">
            <span className={`w-1.5 h-1.5 rounded-full ${ollamaConnected ? "bg-green-400" : "bg-red-400"}`} />
            {ollamaConnected ? "Ollama" : "Offline"}
          </span>
          {selectedModel && <span className="flex items-center gap-1"><Cpu size={11} /> {selectedModel}</span>}
          <span className="font-bold tracking-tighter">SOLO IDE</span>
        </div>
      </div>
    </div>
  );
}
