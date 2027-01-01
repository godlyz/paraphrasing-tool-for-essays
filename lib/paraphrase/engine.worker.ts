// The WASM lane runs in this worker: the open model writes off the main
// thread, so the page stays responsive and its progress keeps moving while a
// sentence is being rewritten. Each streamed token is posted back so the tool
// can show honest, advancing progress (the words already written).
import { pipeline, TextStreamer } from "@huggingface/transformers";

type LoadIn = { type: "load"; repo: string; revision: string; dtype: string; threads: number };
type GenerateIn = { type: "generate"; id: number; messages: Array<{ role: "system" | "user"; content: string }>; maxTokens: number };
type In = LoadIn | GenerateIn;

type Out =
  | { type: "progress"; loaded: number; total: number }
  | { type: "ready" }
  | { type: "text"; id: number; text: string }
  | { type: "done"; id: number; text: string }
  | { type: "error"; id: number | null; message: string };

const post = (message: Out) => (self as unknown as { postMessage: (message: Out) => void }).postMessage(message);

type GenerationPipeline = Awaited<ReturnType<typeof pipeline>> & { tokenizer: unknown };
let generator: GenerationPipeline | null = null;

const fail = (id: number | null, problem: unknown) =>
  post({ type: "error", id, message: problem instanceof Error ? problem.message : String(problem) });

self.onmessage = async (event: MessageEvent<In>) => {
  const data = event.data;
  if (data.type === "load") {
    try {
      const mod = await import("@huggingface/transformers");
      const backend = mod.env.backends.onnx as unknown as { wasm: Record<string, unknown> };
      backend.wasm ??= {};
      backend.wasm.numThreads = data.threads;
      const report = (item: { status?: string; loaded?: number; total?: number }) => {
        if (item?.status === "progress" && item.total && item.total > 1_000_000) {
          post({ type: "progress", loaded: Math.min(item.loaded ?? 0, item.total), total: item.total });
        }
      };
      generator = (await mod.pipeline("text-generation", data.repo, {
        dtype: data.dtype,
        revision: data.revision,
        device: "wasm",
        progress_callback: report,
      })) as GenerationPipeline;
      post({ type: "ready" });
    } catch (problem) {
      fail(null, problem);
    }
    return;
  }
  if (data.type === "generate") {
    if (!generator) { fail(data.id, "The model is not loaded."); return; }
    try {
      const mod = await import("@huggingface/transformers");
      let streamed = "";
      const streamer = new mod.TextStreamer(generator.tokenizer, {
        skip_prompt: true,
        skip_special_tokens: true,
        callback_function: (text: string) => {
          streamed += text;
          post({ type: "text", id: data.id, text: streamed });
        },
      });
      const output = (await generator(data.messages, {
        max_new_tokens: data.maxTokens,
        temperature: 0.3,
        top_p: 0.9,
        do_sample: true,
        repetition_penalty: 1.15,
        streamer,
      })) as Array<{ generated_text: Array<{ role?: string; content?: string }> | string }>;
      const text = output?.[0]?.generated_text;
      const last = Array.isArray(text) ? text[text.length - 1]?.content ?? "" : String(text ?? "");
      post({ type: "done", id: data.id, text: last });
    } catch (problem) {
      fail(data.id, problem);
    }
  }
};
