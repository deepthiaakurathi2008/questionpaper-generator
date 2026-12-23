/* Similarity Checker & Hybrid AI Helper (Offline + Optional OpenAI-compatible API) */

const STOP_WORDS = new Set([
  "the", "a", "an", "is", "are", "was", "were", "be", "been", "being",
  "of", "in", "to", "for", "on", "with", "at", "by", "from", "as", "into",
  "and", "or", "but", "if", "then", "else", "that", "this", "these", "those",
  "it", "its", "their", "your", "how", "what", "why", "when", "where", "which",
  "who", "give", "state", "list", "write", "explain", "describe", "define",
  "using", "used", "two", "one", "any", "show", "each", "all", "can", "also",
  "between", "about", "terms", "suitable", "example", "examples"
]);

function normalizeText(text) {
  return (text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function getTokens(text) {
  const norm = normalizeText(text);
  if (!norm) return [];
  const raw = norm.split(" ");
  const filtered = raw.filter(t => t.length > 1 && !STOP_WORDS.has(t));
  return filtered.length ? filtered : raw;
}

function getBigrams(tokens) {
  const set = new Set();
  for (let i = 0; i < tokens.length - 1; i++) {
    set.add(`${tokens[i]}_${tokens[i + 1]}`);
  }
  return set;
}

/**
 * Returns similarity score between 0 and 1 using blended Jaccard (unigrams) + Bigram overlap + Dice coefficient.
 */
function computeSimilarity(textA, textB) {
  const tokensA = getTokens(textA);
  const tokensB = getTokens(textB);
  if (!tokensA.length || !tokensB.length) return 0;

  if (normalizeText(textA) === normalizeText(textB)) return 1;

  const setA = new Set(tokensA);
  const setB = new Set(tokensB);

  let intersection = 0;
  for (const t of setA) {
    if (setB.has(t)) intersection++;
  }

  const union = setA.size + setB.size - intersection;
  const jaccard = union ? intersection / union : 0;
  const dice = (2 * intersection) / (setA.size + setB.size);

  const biA = getBigrams(tokensA);
  const biB = getBigrams(tokensB);
  let biInter = 0;
  for (const b of biA) {
    if (biB.has(b)) biInter++;
  }
  const biUnion = biA.size + biB.size - biInter;
  const biJaccard = biUnion ? biInter / biUnion : 0;

  // Blend unigram Jaccard/Dice and bigram overlap
  const score = 0.4 * jaccard + 0.35 * dice + 0.25 * biJaccard;
  return Math.min(1, Math.round(score * 100) / 100);
}

/**
 * Finds the most similar question in bank to the candidate text.
 */
function findMostSimilar(text, bank, excludeId = null) {
  let best = { score: 0, question: null };
  if (!text || text.trim().length < 6) return best;

  for (const q of bank) {
    if (excludeId && q.id === excludeId) continue;
    const score = computeSimilarity(text, q.text);
    if (score > best.score) {
      best = { score, question: q };
    }
  }
  return best;
}

/* Offline Academic Stem Rephraser (Zero-setup Hybrid Mode) */
const REPHRASE_RULES = [
  [/^define\s+/i, ["State the formal definition of ", "Briefly explain what is meant by ", "Clarify the concept of "]],
  [/^explain\s+/i, ["Illustrate and explain ", "Discuss in detail ", "Present a clear explanation of "]],
  [/^describe\s+/i, ["Outline and describe ", "Provide a structured account of ", "Elaborate on "]],
  [/^compare\s+/i, ["Critically compare and contrast ", "Differentiate clearly between ", "Evaluate the trade-offs between "]],
  [/^differentiate between\s+/i, ["Contrast ", "Distinguish between ", "Highlight the major differences between "]],
  [/^write\s+(an\s+)?algorithm\s+/i, ["Design a step-by-step algorithm ", "Formulate pseudocode ", "Develop an efficient procedure "]],
  [/^list\s+/i, ["Enumerate ", "Identify and state ", "Mention "]],
  [/^what is\s+/i, ["Explain the meaning of ", "Briefly describe ", "State the purpose of "]],
  [/^analyze\s+/i, ["Evaluate and analyze ", "Examine the performance of ", "Provide a complexity analysis of "]],
  [/^demonstrate\s+/i, ["Show step by step ", "Illustrate with an example ", "Walk through "]],
  [/^design\s+/i, ["Construct ", "Architect and describe ", "Develop a solution for "]],
];

function offlineRephrase(text) {
  const cleaned = text.trim();
  if (!cleaned) return cleaned;

  for (const [pattern, options] of REPHRASE_RULES) {
    if (pattern.test(cleaned)) {
      const pick = options[Math.floor(Math.random() * options.length)];
      return cleaned.replace(pattern, pick);
    }
  }

  // Fallback academic stem wrap
  const wrappers = [
    t => `Discuss the following carefully: ${t}`,
    t => `With appropriate reasoning, address: ${t}`,
    t => `Explain clearly: ${t.replace(/\.$/, "")}.`,
  ];
  return wrappers[Math.floor(Math.random() * wrappers.length)](cleaned);
}

/* Offline Bloom's Taxonomy Question Drafter */
function offlineDraftQuestion({ topic, unit, marks, difficulty }) {
  const cleanTopic = (topic || UNIT_NAMES[unit] || "the given topic").trim();
  const templates = {
    2: {
      Easy: [
        `Define ${cleanTopic} and mention one primary advantage.`,
        `State the purpose of ${cleanTopic} in practical applications.`,
      ],
      Medium: [
        `Why is ${cleanTopic} preferred over naive approaches? Answer briefly.`,
        `Identify two limitations or edge cases associated with ${cleanTopic}.`,
      ],
      Hard: [
        `Briefly justify the worst-case behavior of ${cleanTopic} with a short example.`,
        `Explain a scenario where ${cleanTopic} would be suboptimal and name an alternative.`,
      ],
    },
    5: {
      Easy: [
        `Explain the working principle of ${cleanTopic} with a neat example.`,
        `Describe the core steps involved in ${cleanTopic} and list its key properties.`,
      ],
      Medium: [
        `Analyze the time and space complexity of ${cleanTopic} and discuss its trade-offs.`,
        `Compare ${cleanTopic} with an alternative method using a concise comparison table.`,
      ],
      Hard: [
        `Trace ${cleanTopic} step by step on a non-trivial input and evaluate its edge cases.`,
        `Design a practical problem scenario solved using ${cleanTopic} and justify your choice.`,
      ],
    },
    10: {
      Easy: [
        `Explain ${cleanTopic} in detail, including its structure, core operations, and real-world applications.`,
        `Provide a comprehensive overview of ${cleanTopic} with diagrams or pseudocode and complexity notes.`,
      ],
      Medium: [
        `Design an efficient implementation of ${cleanTopic}, write clear pseudocode, and analyze best, average, and worst-case complexities.`,
        `Compare ${cleanTopic} with two related techniques across performance, memory usage, and suitability for real-world workloads.`,
      ],
      Hard: [
        `Critically evaluate ${cleanTopic} under strict memory and latency constraints. Trace a complete example, discuss failure modes, and propose an optimization.`,
        `Develop a complete algorithmic solution leveraging ${cleanTopic} for a complex real-world system, justifying correctness and asymptotic bounds.`,
      ],
    },
  };

  const byMarks = templates[marks] || templates[5];
  const byDiff = byMarks[difficulty] || byMarks.Medium;
  return byDiff[Math.floor(Math.random() * byDiff.length)];
}

/**
 * Uses optional OpenAI-compatible API if configured; falls back cleanly to offline helper.
 */
async function aiRephrase(text, settings) {
  if (settings && settings.apiKey && settings.endpoint) {
    try {
      const res = await fetch(settings.endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${settings.apiKey}`,
        },
        body: JSON.stringify({
          model: settings.model || "gpt-4o-mini",
          messages: [
            { role: "system", content: "You are an academic exam editor. Rephrase the given exam question so it tests the same concept with fresh wording. Return only the rephrased question text." },
            { role: "user", content: text },
          ],
          temperature: 0.7,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const out = data.choices?.[0]?.message?.content?.trim();
      if (out) return { text: out, source: "api" };
    } catch (err) {
      return { text: offlineRephrase(text), source: "offline-fallback", error: err.message };
    }
  }
  return { text: offlineRephrase(text), source: "offline" };
}

async function aiDraftNew(params, settings) {
  if (settings && settings.apiKey && settings.endpoint) {
    try {
      const res = await fetch(settings.endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${settings.apiKey}`,
        },
        body: JSON.stringify({
          model: settings.model || "gpt-4o-mini",
          messages: [
            { role: "system", content: "You are a university professor writing original exam questions. Return only a single clear exam question with no preamble or answer." },
            { role: "user", content: `Write a ${params.difficulty} difficulty, ${params.marks}-mark exam question for Unit ${params.unit} on the topic: ${params.topic || UNIT_NAMES[params.unit]}.` },
          ],
          temperature: 0.8,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const out = data.choices?.[0]?.message?.content?.trim();
      if (out) return { text: out, source: "api" };
    } catch (err) {
      return { text: offlineDraftQuestion(params), source: "offline-fallback", error: err.message };
    }
  }
  return { text: offlineDraftQuestion(params), source: "offline" };
}
