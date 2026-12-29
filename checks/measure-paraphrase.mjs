// The engine's deterministic parts, recomputed independently: sentence splitting, word limit, changed-word marking.
import { splitSentences, changedWords } from "../lib/paraphrase/annotations.ts";
import fs from "node:fs";

const rows = [];
const measure = (name, ok, value, unit, detail) => { rows.push({ name, ok, value, unit, detail }); console.log(`MEASURE ${JSON.stringify({ name, ok, value, unit, detail })}`); };

const text = fs.readFileSync(new URL("../.cache/fixtures/gift-of-the-magi.txt", import.meta.url), "utf8");
const sentences = splitSentences(text);
const fullStops = (text.match(/[.!?](\s|$)/g) ?? []).length;
measure("story split into sentences", sentences.length > fullStops * 0.7 && sentences.length < fullStops * 1.3 && sentences.join(" ").length > text.length * 0.95, sentences.length, "sentences", `story has ${fullStops} end marks; no text lost (${sentences.join(" ").length}/${text.length} chars)`);

const dialogue = splitSentences('"One dollar and eighty-seven cents." Della counted it three times.');
measure("quoted sentence stays whole", dialogue.length === 2 && dialogue[0].startsWith('"One dollar') && dialogue[1].startsWith("Della"), dialogue.length, "sentences", dialogue.map((s) => s.slice(0, 25)).join(" | "));

const marked = changedWords("The industrial revolution caused big changes.", "The industrial revolution brought major changes.");
measure("changed words marked", marked.has("brought") && marked.has("major") && !marked.has("industrial") && !marked.has("revolution"), marked.size, "words", [...marked].join(","));

const perSentence = sentences.slice(0, 40).map((s) => s.split(/\s+/).length);
measure("sentences a model can rewrite", Math.max(...perSentence) <= 120, Math.max(...perSentence), "words in longest of 40", "limit 120");
process.exit(rows.every((r) => r.ok) ? 0 : 1);
