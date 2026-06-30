# SOLO IDE

**Why pay big tech for your code?**

Solo IDE is a fully local, AI-powered code editor — built for developers who want full control over their workflow without sending a single line of code to the cloud.

## 🔒 Your Code. Your Machine. Your Rules.

No subscriptions. No API keys. No data leaving your PC. Solo IDE runs entirely on your local machine, powered by **Ollama** — meaning every AI suggestion, every chat, every agent action happens offline, on hardware you own.

Big tech doesn't need to see your code to help you write it.

## ⚡ Features

- **AI Chat** — Ask questions about your code, get explanations, debug issues — all powered by local Ollama models
- **Copilot Mode** — Complete, fix, refactor, explain, test, and document your code with one click
- **Autonomous Agent** — Describe a task, let the agent create and modify files to get it done
- **Built-in Code Editor** — Syntax highlighting, multi-file tabs, project explorer
- **Integrated Terminal** — Run commands without leaving the IDE
- **Model Manager** — Switch between any Ollama model you have installed
- **Language Store** — Quick setup for JavaScript, Python, and more
- **Zero Telemetry** — What happens on your machine, stays on your machine

## 🛠️ Tech Stack

- Next.js + React
- TypeScript
- Drizzle ORM + SQLite
- Ollama (local AI inference)
- Tailwind CSS

## 🚀 Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

Make sure [Ollama](https://ollama.com) is installed and running locally:

```bash
ollama serve
```

Pull a model to get started:

```bash
ollama pull qwen2.5:7b
```

## 💡 Why Local?

Cloud-based AI coding tools cost $20–$700+ a year and require you to trust a third party with your codebase. Solo IDE flips that — your models, your data, your machine, your control.

## 🛣️ Roadmap

- [ ] Live Preview panel for HTML/CSS/JS
- [ ] Browser console integration
- [ ] Visual dependency manager
- [ ] Terminal multiplexer
- [ ] Electron desktop build (.exe)

## 🧠 Built By

A solo developer who believes you shouldn't need permission — or a subscription — to build.

---

*This is the start of the journey. Star the repo, follow along, and build something that's actually yours.*
