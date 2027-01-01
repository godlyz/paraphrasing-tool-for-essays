"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { CHUNK, loadModel, rewriteChunk, type LoadEvent } from "@/lib/paraphrase/engine";
import { changedWords, splitSentences, TONES, type Tone } from "@/lib/paraphrase/annotations";
import { formatMessage, type UiStrings } from "@/lib/ui-strings";

export const MAX_WORDS = 500;

type Pair = { original: string; rewrite: string | null };
type Phase = "idle" | "working" | "success" | "error";

const SAMPLE = "The industrial revolution caused big changes in how people lived. Many workers moved to cities because factories offered jobs.";

function countWords(text: string) {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

/** One word of the rewrite against the original: changed words are underlined. */
function Marked({ original, rewrite }: { original: string; rewrite: string }) {
  const changed = changedWords(original, rewrite);
  return (
    <>
      {rewrite.split(/(\s+)/).map((token, i) =>
        /\s/.test(token) ? token : changed.has(token.toLowerCase().replace(/[^\p{L}\p{N}’']/gu, "")) ? <u key={i}>{token}</u> : <span key={i}>{token}</span>
      )}
    </>
  );
}

export function ParaphraseTool({ t, sampleOnly, onPhase }: { t: UiStrings; sampleOnly?: boolean; onPhase?: (phase: Phase) => void }) {
  const [text, setText] = useState("");
  const [tone, setTone] = useState<Tone>("academic");
  const [phase, setPhase] = useState<Phase>("idle");
  const [pairs, setPairs] = useState<Pair[]>([]);
  const [line, setLine] = useState("");
  const [progress, setProgress] = useState<{ done: number; total: number; value: number } | null>(null);
  const [error, setError] = useState<{ code: string; message: string; field: "text" | "run" } | null>(null);
  const [copied, setCopied] = useState(false);
  const [sampleUsed, setSampleUsed] = useState(false);
  const [undo, setUndo] = useState<string | null>(null);
  const stopRef = useRef(false);
  const resultRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const words = countWords(text);
  // Over the limit the button stays pressable (P17): the press answers with the message beside the field.
  const ready = words > 0;
  const sentences = words > 0 && words <= MAX_WORDS ? splitSentences(text) : [];

  const run = useCallback(async () => {
    if (!text.trim()) { setError({ code: "empty", message: t.toolErrorEmpty, field: "text" }); textRef.current?.focus(); return; }
    if (words > MAX_WORDS) { setError({ code: "too_long", message: formatMessage(t.toolErrorTooLong, { count: words }), field: "text" }); textRef.current?.focus(); return; }
    const list = splitSentences(text);
    if (!list.length) { setError({ code: "empty", message: t.toolErrorEmpty, field: "text" }); return; }
    setError(null); setPairs(list.map((original) => ({ original, rewrite: null })));
    setPhase("working"); stopRef.current = false;
    try {
      let generator;
      try {
        generator = await loadModel((event: LoadEvent) => {
          if (event.kind === "fallback") setLine(t.toolFallback);
          if (event.kind === "load") setLine(t.toolLoading);
          else if (event.kind === "download") setLine(formatMessage(t.toolDownloading, { done: Math.round(event.loaded / 1048576), total: event.total ? Math.round(event.total / 1048576) : "…" }));
        });
      } catch (problem) {
        // The cause goes to the console for diagnosis; the visitor reads a plain line.
        console.error("The model could not be loaded.", problem);
        throw new Error("model");
      }
      // The sentences go through the model a few at a time; each pair appears as soon as it is written.
      for (let start = 0; start < list.length; start += CHUNK) {
        if (stopRef.current) throw new Error("stopped");
        const part = list.slice(start, start + CHUNK);
        const done = Math.min(list.length, start + part.length);
        const total = list.length;
        setLine(formatMessage(t.toolRewriting, { done, total }));
        // The streamed words keep the progress line honest while the model writes.
        const rewrites = await rewriteChunk(generator, part, tone, () => stopRef.current, (streamed) => {
          const written = countWords(streamed);
          if (written > 0) setLine(formatMessage(t.toolWriting, { done, total, count: written }));
        });
        if (stopRef.current) throw new Error("stopped");
        setPairs((current) => current.map((pair, at) => (at >= start && at < start + part.length ? { ...pair, rewrite: rewrites[at - start] } : pair)));
      }
      if (stopRef.current) throw new Error("stopped");
      setProgress(null); setLine(""); setPhase("success");
    } catch (problem) {
      const reason = problem instanceof Error && /^(stopped|model)$/.test(problem.message) ? problem.message : "run";
      setProgress(null);
      if (reason === "stopped") { setLine(t.toolStopped); setPairs((current) => (current.some((pair) => pair.rewrite) ? current : [])); setPhase("idle"); setError(null); }
      else { setPhase("error"); setError({ code: reason === "model" ? "model_load" : "run_failed", message: reason === "model" ? t.toolErrorModel : t.toolErrorRun, field: "run" }); }
    }
  }, [text, tone, words, t]);

  // The progress bar follows the sentences done.
  useEffect(() => {
    if (phase !== "working") return;
    const total = sentences.length || 1;
    const done = pairs.filter((pair) => pair.rewrite).length;
    if (done > pairs.length - 1 && done === total) return;
    setProgress({ done, total, value: Math.max(4, Math.round((done / total) * 100)) });
  }, [pairs, phase, sentences.length]);

  const result = pairs.length > 0;
  useEffect(() => { onPhase?.(phase); }, [phase]);
  useEffect(() => { if (phase === "success") resultRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [phase]);

  const useSample = () => {
    setUndo(text); setText(SAMPLE); setSampleUsed(true); setTone("academic"); setError(null);
  };
  const clearSample = () => { setText(undo ?? ""); setSampleUsed(false); setUndo(null); };

  return (
    <>
      <label className="pt-label" htmlFor={sampleOnly ? undefined : "essay-text"}>{t.toolEssayLabel}</label>
      <textarea
        id="essay-text" data-tool-input="essay-text" ref={textRef} rows={6}
        placeholder={t.toolEssayPlaceholder} value={text}
        onChange={(event) => { setText(event.target.value); setSampleUsed(false); setError(null); }}
        aria-invalid={error?.field === "text" || undefined} aria-describedby="essay-hint"
        readOnly={phase === "working"}
      />
      <div className="pt-field-foot">
        <span id="essay-hint" className="pt-hint">{error?.field === "text" ? error.message : t.toolEssayHint}</span>
        <output className={words > MAX_WORDS ? "pt-count pt-over" : "pt-count"}>{formatMessage(t.toolWordCount, { count: words })}</output>
      </div>
      <div className="pt-row">
        <select id="tone" data-tool-input="tone" className="pt-tone" value={tone} onChange={(event) => setTone(event.target.value as Tone)} disabled={phase === "working"} aria-label={t.toolToneLabel}>
          {TONES.map((option) => <option key={option} value={option}>{t[`toolTone${option[0].toUpperCase()}${option.slice(1)}`]}</option>)}
        </select>
        {phase === "working" ? (
          <button type="button" className="ss-btn ss-btn-primary" onClick={() => { stopRef.current = true; setLine(t.toolStopBusy); }}>{t.toolStop}</button>
        ) : (
          <button type="button" className="ss-btn ss-btn-primary" data-tool-run="paraphrase-essay-paragraph" data-jtbd-action="paraphrase-essay-paragraph" aria-disabled={!ready || undefined} onClick={ready ? run : () => textRef.current?.focus()}>{ready ? t.toolStart : t.toolStartNotReady}</button>
        )}
      </div>
      <p className="pt-download-line">{t.toolDownloadLine}</p>
      {phase === "working" ? (
        <div className="pt-progress" role="status" aria-live="polite">
          <span>{line}</span>
          <div className="pt-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress?.value ?? 0} aria-label={line}><i style={{ inlineSize: `${progress?.value ?? 4}%` }} /></div>
        </div>
      ) : null}
      {result ? (
        <div className="pt-result" ref={resultRef} data-tool-output="paraphrase-result" data-state={phase}>
          <p className="pt-result-label">{t.toolResultLabel}</p>
          <ol className="pt-pairs">
            {pairs.map((pair, index) => (
              <li key={index} data-state={pair.rewrite ? "done" : "pending"}>
                <p className="pt-original">{pair.original}</p>
                {pair.rewrite ? <p className="pt-rewrite"><Marked original={pair.original} rewrite={pair.rewrite} /></p> : <p className="pt-rewrite pt-waiting">…</p>}
              </li>
            ))}
          </ol>
          {phase === "success" ? (
            <>
              <p className="pt-legend">{t.toolChangedLegend}</p>
              <div className="pt-actions">
                <button type="button" className="pt-link" onClick={async () => { try { await navigator.clipboard.writeText(pairs.map((pair) => pair.rewrite).join(" ")); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setCopied(false); setError({ code: "copy", message: t.toolCopyFailed, field: "run" }); } }}>{copied ? t.toolCopied : t.toolCopy}</button>
                <a className="pt-link" href={URL.createObjectURL(new Blob([pairs.map((pair) => pair.rewrite).join("\n")], { type: "text/plain" }))} download="paraphrased.txt">{t.toolDownload}</a>
              </div>
            </>
          ) : null}
        </div>
      ) : (
        <div className="pt-result pt-empty" data-tool-output="paraphrase-result" data-state={phase} />
      )}
      {error?.field === "run" && phase !== "success" ? <p className="pt-error" role="alert" data-error={error.code}>{error.message}</p> : null}
      <div className="pt-sample" data-shipsite-sample>
        {sampleUsed ? (
          <button type="button" className="pt-link" onClick={clearSample}>{t.sampleUndo}</button>
        ) : (
          <button type="button" className="pt-link" onClick={useSample}>{t.sampleTry}</button>
        )}
      </div>
    </>
  );
}

export function SampleExample({ t, sample, result }: { t: UiStrings; sample: string; result: string[] }) {
  return (
    <div className="pt-example" data-shipsite-sample>
      <p className="pt-example-title">{t.sampleLabel}</p>
      <div className="pt-pairs-wrap"><ol className="pt-pairs">{splitSentences(sample).map((sentence, index) => (
        <li key={index}><p className="pt-original">{sentence}</p><p className="pt-rewrite">{result[index]}</p></li>
      ))}</ol></div>
    </div>
  );
}

export function SampleCaption({ children }: { children: ReactNode }) { return <p className="pt-legend">{children}</p>; }
