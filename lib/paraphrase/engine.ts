// The rewrite engine: an open language model running in the visitor's browser.
// Nothing is sent to a server: the model is fetched once from its own host
// after the first press and cached by the browser. A browser with WebGPU runs
// Llama 3.2 1B Instruct (q4f16) through WebLLM; every other browser runs
// SmolLM2-360M-Instruct (q4f16) through @huggingface/transformers on WASM.
// Both rewrite a few sentences at a time; which model runs follows the
// visitor's device, not a choice they are asked to make.
import { systemPrompt, type Tone } from "./annotations";

export type LoadEvent =
  | { kind: "download"; loaded: number; total: number }
  | { kind: "load" }
  | { kind: "fallback" };

/** A loaded model: `generate` writes one assistant answer for the messages. */
export type Generator = {
  lane: "webgpu" | "wasm";
  generate(messages: Array<{ role: "system" | "user"; content: string }>, maxTokens: number, stop: () => boolean, onText?: (text: string) => void): Promise<string>;
  interrupt(): void;
  unload(): Promise<void> | void;
};

/** How many sentences one model call rewrites together. */
export const CHUNK = 3;

// Pinned to the revision's commit hash; the model is public (Apache-2.0).
const WASM_MODEL = {
  repo: "HuggingFaceTB/SmolLM2-360M-Instruct",
  revision: "a10cc1512eabd3dde888204e902eca88bddb4951",
  bytes: 272_737_275 + 2_100_000,
};
const GPU_MODEL_ID = "Llama-3.2-1B-Instruct-q4f16_1-MLC";
const GPU_BYTES = 695_000_000;

let loading: Promise<Generator> | null = null;
let current: Generator | null = null;
const listeners = new Set<(event: LoadEvent) => void>();
const emit = (event: LoadEvent) => { for (const listener of listeners) listener(event); };

async function hasWebGPU(): Promise<boolean> {
  if (typeof navigator === "undefined" || !("gpu" in navigator) || !navigator.gpu) return false;
  try {
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) return false;
    // A software adapter (SwiftShader, llvmpipe — what headless and driverless
    // browsers hand out) would load the large model and then generate far too
    // slowly to finish; the WASM model is the honest lane for those.
    type AdapterInfo = { isFallback?: boolean; vendor?: string; architecture?: string; device?: string; description?: string };
    const info = (adapter as unknown as { isFallback?: boolean; info?: AdapterInfo });
    if (info.isFallback) return false;
    const detail = info.info ?? {};
    const label = `${detail.vendor ?? ""} ${detail.architecture ?? ""} ${detail.device ?? ""} ${detail.description ?? ""}`;
    if (/swiftshader|llvmpipe|lavapipe|software|virgl|venus/i.test(label)) return false;
    return true;
  } catch {
    return false;
  }
}

async function loadWebLLM(): Promise<Generator> {
  const mod = await import("@mlc-ai/web-llm");
  const engine = await mod.CreateMLCEngine(GPU_MODEL_ID, {
    initProgressCallback: (report: { progress: number; text: string }) => {
      // The library reports 0..1 over its whole start-up: the download is the first stretch.
      const value = Math.min(1, Math.max(0, report.progress / 0.9));
      if (value < 1) emit({ kind: "download", loaded: Math.round(value * GPU_BYTES), total: GPU_BYTES });
    },
  });
  emit({ kind: "load" });
  return {
    lane: "webgpu",
    generate: async (messages, maxTokens, stop, onText) => {
      const stream = await engine.chat.completions.create({ messages, stream: true, stream_options: { include_usage: false }, temperature: 0.3, top_p: 0.9, max_tokens: maxTokens, frequency_penalty: 0.2 });
      let text = "";
      for await (const piece of stream) {
        text += piece.choices[0]?.delta?.content ?? "";
        onText?.(text);
        if (stop()) { await engine.interruptGenerate(); break; }
      }
      return text;
    },
    interrupt: () => { void engine.interruptGenerate(); },
    unload: () => engine.unload(),
  };
}

async function loadWasm(): Promise<Generator> {
  const worker = new Worker(new URL("./engine.worker.ts", import.meta.url), { type: "module" });
  // Several threads when the page is cross-origin isolated (the Worker sends COOP/COEP), else one.
  const threads = typeof SharedArrayBuffer !== "undefined" && typeof self !== "undefined" && self.crossOriginIsolated ? Math.min(4, Math.max(1, navigator.hardwareConcurrency || 1)) : 1;
  const pending = new Map<number, { resolve: (text: string) => void; reject: (problem: Error) => void; onText?: (text: string) => void }>();
  let nextId = 0;
  let readyResolve: (() => void) | null = null;
  let readyReject: ((problem: Error) => void) | null = null;
  const ready = new Promise<void>((resolve, reject) => { readyResolve = resolve; readyReject = reject; });
  worker.addEventListener("message", (event: MessageEvent) => {
    const data = event.data as
      | { type: "progress"; loaded: number; total: number }
      | { type: "ready" }
      | { type: "text"; id: number; text: string }
      | { type: "done"; id: number; text: string }
      | { type: "error"; id: number | null; message: string };
    if (data.type === "progress") { emit({ kind: "download", loaded: data.loaded, total: data.total }); return; }
    if (data.type === "ready") { emit({ kind: "download", loaded: WASM_MODEL.bytes, total: WASM_MODEL.bytes }); emit({ kind: "load" }); readyResolve?.(); return; }
    if (data.type === "error" && data.id === null) { readyReject?.(new Error(data.message)); return; }
    const call = pending.get(data.id);
    if (!call) return;
    if (data.type === "text") { call.onText?.(data.text); return; }
    pending.delete(data.id);
    if (data.type === "done") call.resolve(data.text); else call.reject(new Error(data.message));
  });
  worker.addEventListener("error", (event: ErrorEvent) => {
    const problem = new Error(event.message || "The rewrite worker failed to start.");
    readyReject?.(problem);
    for (const call of pending.values()) call.reject(problem);
    pending.clear();
  });
  worker.postMessage({ type: "load", repo: WASM_MODEL.repo, revision: WASM_MODEL.revision, dtype: "q4f16", threads });
  await ready;
  return {
    lane: "wasm",
    generate: async (messages, maxTokens, stop, onText) => {
      const id = nextId++;
      const raw = await new Promise<string>((resolve, reject) => {
        pending.set(id, { resolve, reject, onText });
        worker.postMessage({ type: "generate", id, messages, maxTokens });
      });
      // The WASM backend cannot be halted inside one short call; `stop` is honoured between chunks.
      if (stop()) throw new Error("stopped");
      return cleanOutput(raw);
    },
    interrupt: () => {},
    unload: () => { worker.terminate(); },
  };
}

/** Load (once per page) and keep the model. `onEvent` reports the download as it moves. */
export function loadModel(onEvent: (event: LoadEvent) => void): Promise<Generator> {
  listeners.add(onEvent);
  if (current) { onEvent({ kind: "load" }); return Promise.resolve(current); }
  if (!loading) {
    loading = (async () => {
      let model: Generator;
      try {
        model = (await hasWebGPU()) ? await loadWebLLM() : await loadWasm();
      } catch (problem) {
        // A browser that reports WebGPU and then refuses its shaders (headless, old drivers) still gets the WASM model.
        if (!(await hasWebGPU())) throw problem;
        for (const notify of listeners) notify({ kind: "fallback" });
        model = await loadWasm();
      }
      current = model;
      loading = null;
      return model;
    })().catch((problem) => { loading = null; listeners.clear(); throw problem; });
  }
  return loading;
}

/** True once the model is loaded on this page. */
export function modelReady(): boolean {
  return Boolean(current);
}

/** Remove the model from memory (the browser keeps the downloaded files). */
export function unloadModel(): void {
  if (current) { void current.unload(); current = null; }
}

const REPEAT = /<\|im_end\|>|<\|endoftext\|>|<\|eot_id\|>/g;

/** What the model wrote back, cleaned to plain text. */
export function cleanOutput(text: string): string {
  return text
    .replace(REPEAT, "")
    .replace(/\s*\n+\s*/g, " ")
    .replace(/^(?:rewrite|rewritten|paraphrase|paraphrased|output|sentence)\s*:\s*/i, "")
    .replace(/^[\s"'“”‘’]+|[\s"'“”‘’]+$/g, "")
    .trim();
}

/** A broken answer: a word run wild, an announcement instead of the rewrite, or an unfinished sentence. */
export function degenerate(text: string): boolean {
  if (!text) return true;
  if (/(\b[\p{L}']+\b)(?:[,\s]+\1){3,}/iu.test(text)) return true;
  if (/^(?:here is|sure|certainly|the revised|rewritten|paraphrased)\b/i.test(text)) return true;
  return !/[.!?]["'”’)]*$/.test(text);
}

export function maxTokensFor(sentences: string[]): number {
  return Math.min(320, 40 + sentences.reduce((sum, sentence) => sum + sentence.split(/\s+/).length, 0) * 2.5);
}

/** The messages for one call: every sentence in the tone, one rewrite per line, in order. */
function messagesFor(sentences: string[], tone: Tone) {
  return [
    { role: "system" as const, content: systemPrompt(tone) },
    { role: "user" as const, content: sentences.length > 1 ? `Rewrite each of these ${sentences.length} sentences. Write one rewritten sentence per line, in the same order, with no numbering.\n\n${sentences.join("\n")}` : sentences[0] },
  ];
}

/**
 * Reword a few sentences together, in the tone, and return one rewrite per
 * input sentence. When the model's line count does not match, the sentences
 * are rewritten one at a time; an odd sentence that still fails keeps its
 * original words rather than show nonsense.
 */
export async function rewriteChunk(generator: Generator, sentences: string[], tone: Tone, stop: () => boolean, onText?: (text: string) => void): Promise<string[]> {
  if (stop()) throw new Error("stopped");
  const single = async (sentence: string): Promise<string> => {
    if (stop()) throw new Error("stopped");
    const maxTokens = Math.min(120, 24 + sentence.split(/\s+/).length * 2);
    let answer = cleanOutput(await generator.generate(messagesFor([sentence], tone), maxTokens, stop, onText));
    if (degenerate(answer)) {
      if (stop()) throw new Error("stopped");
      answer = cleanOutput(await generator.generate(messagesFor([sentence], tone), maxTokens, stop, onText));
    }
    return degenerate(answer) ? sentence : answer;
  };
  if (sentences.length === 1) return [await single(sentences[0])];
  const raw = await generator.generate(messagesFor(sentences, tone), maxTokensFor(sentences), stop, onText);
  const lines = raw.split(/\n+/).map((line) => cleanOutput(line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, ""))).filter(Boolean);
  if (lines.length === sentences.length && !lines.some(degenerate)) return lines;
  const reSplit = cleanOutput(raw.replace(/\n+/g, " ")).match(/[^.!?]+[.!?]+["'”’)]*|[^.!?]+$/g)?.map((part) => part.trim()).filter(Boolean) ?? [];
  if (reSplit.length === sentences.length && !reSplit.some(degenerate)) return reSplit;
  const out: string[] = [];
  for (const sentence of sentences) out.push(await single(sentence));
  return out;
}
