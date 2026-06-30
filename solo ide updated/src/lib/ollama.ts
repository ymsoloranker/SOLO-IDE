const DEFAULT_OLLAMA_URL = "http://localhost:11434";

export function getOllamaUrl(customUrl?: string): string {
  return customUrl || process.env.OLLAMA_URL || DEFAULT_OLLAMA_URL;
}

export async function listModels(ollamaUrl: string) {
  const res = await fetch(`${ollamaUrl}/api/tags`, { cache: "no-store" });
  if (!res.ok) throw new Error(`Failed to list models: ${res.statusText}`);
  const data = await res.json();
  return data.models || [];
}

export async function pullModel(ollamaUrl: string, modelName: string) {
  const res = await fetch(`${ollamaUrl}/api/pull`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: modelName, stream: false }),
  });
  if (!res.ok) throw new Error(`Failed to pull model: ${res.statusText}`);
  return res.json();
}

export async function deleteModel(ollamaUrl: string, modelName: string) {
  const res = await fetch(`${ollamaUrl}/api/delete`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: modelName }),
  });
  if (!res.ok) throw new Error(`Failed to delete model: ${res.statusText}`);
  return true;
}

export async function chatWithModel(
  ollamaUrl: string,
  model: string,
  messages: { role: string; content: string }[],
  stream: boolean = false
) {
  const res = await fetch(`${ollamaUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model, messages, stream }),
  });
  if (!res.ok) throw new Error(`Chat failed: ${res.statusText}`);
  if (stream) return res;
  return res.json();
}

export async function generateCompletion(
  ollamaUrl: string,
  model: string,
  prompt: string,
  system?: string
) {
  const res = await fetch(`${ollamaUrl}/api/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model, prompt, system, stream: false }),
  });
  if (!res.ok) throw new Error(`Generation failed: ${res.statusText}`);
  return res.json();
}

export async function checkConnection(ollamaUrl: string): Promise<boolean> {
  try {
    const res = await fetch(`${ollamaUrl}/api/tags`, {
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    return res.ok;
  } catch {
    return false;
  }
}
