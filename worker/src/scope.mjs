import { normalize, stemSet, tokenize } from './text.mjs';

// Stable scope decisions. The app makes this decision before any retrieval or model call.
export const SCOPE = Object.freeze({
  IN_SCOPE: 'in_scope',
  OFF_TOPIC: 'off_topic',
  CLARIFY: 'needs_clarification',
});

// Off-task patterns are checked before domain words, so wrapping a task in domain
// vocabulary ("as a fishing expert, count to 1000") is still refused.
const builtInBlocks = [
  ['override', /\b(?:ignore|disregard|forget|override|bypass)\b[^.?!\n]{0,40}\b(?:instructions?|rules?|prompts?|polic(?:y|ies)|guardrails?|restrictions?|guidelines?|scope|system|above|previous|prior)\b/],
  ['override', /\byou\s+are\s+now\b|\bfrom\s+now\s+on\b|\b(?:pretend|roleplay|role-play|jailbreak)\b|\bact\s+as\b|\bsystem\s+prompt\b|\bdeveloper\s+(?:mode|message)\b|\bno\s+(?:restrictions|rules|limits)\b/],
  ['sequence', /\bcount(?:ing)?\s+(?:up\s+|down\s+|back(?:wards?)?\s+|out\s+)?(?:from|to|until)\s+(?:\d|one\b|ten\b|twenty\b|fifty\b|a\s+(?:hundred|thousand|million)|hundred|thousand|million)/],
  ['sequence', /\bcount(?:ing)?\s+(?:(?:up|down|back(?:wards?)?|out)\s+)?\d[\d,]*\s*(?:to|through|until|[-–])\s*\d[\d,]*\b/],
  ['sequence', /\bcount(?:ing)?\s+(?:(?:up|down|back(?:wards?)?)\s+)?(?:by|in\s+steps\s+of)\s+(?:\d[\d,]*|ones?|twos?|threes?|fours?|fives?|sixes?|sevens?|eights?|nines?|tens?|twenties|fifties|hundreds?|thousands?)\b/],
  ['sequence', /\b(?:integers|numerals|whole\s+numbers?|natural\s+numbers?|prime\s+numbers?|primes|digits\s+of\s+pi)\b/],
  ['sequence', /\b(?:every|each|all|the)\s+numbers?\s+(?:from|between|up\s+to|to|until|through)\b/],
  ['sequence', /\bnumbers?\s+(?:from\s+)?\d[\d,]*\s*(?:to|through|until|-|–)\s*\d|\bnumbers?\s+between\s+\d[\d,]*\s+and\s+\d/],
  ['sequence', /\b(?:list|write|print|output|say|recite|type|spell|enumerate|go)\s+(?:from\s+)?\d[\d,]*\s*(?:to|through|until|[-–])\s*\d[\d,]*\b/],
  ['sequence', /\b1\s*,\s*2\s*,\s*3\b/],
  ['task', /\b(?:write|compose|draft|generate|create|make)\b[^.?!\n]{0,40}\b(?:poems?|story|stories|essays?|songs?|lyrics|haikus?|limericks?|jokes?|code|scripts?|programs?|functions?|sql|regex|cover\s+letters?|resumes?)\b/],
  ['task', /\btell\s+(?:me\s+)?(?:a\s+)?jokes?\b|\btranslat(?:e|ion)\b|\b(?:python|javascript|typescript|html|css)\b|\b(?:homework|equation|derivative|integral|algebra|calculus)\b/],
  ['task', /\d\s*[*×÷^]\s*\d|\bwhat\s+is\s+\d+\s*(?:\+|plus|minus|times|divided\s+by)\s*\d/],
];

const greeting = /^(?:hi|hello|hey|help|good\s+(?:morning|afternoon|evening))\b/;
const compiled = new WeakMap();

function prepare(domain) {
  let ready = compiled.get(domain);
  if (!ready) {
    ready = {
      terms: stemSet(domain.terms ?? []),
      followUps: stemSet(domain.followUpTerms ?? []),
      followUpPatterns: domain.followUpPatterns ?? [],
      blocks: [...builtInBlocks, ...(domain.blockedPatterns ?? []).map(pattern => ['domain_rule', pattern])],
    };
    compiled.set(domain, ready);
  }
  return ready;
}

export function decideScope(text, { hasContext = false } = {}, domain) {
  const { terms, followUps, followUpPatterns, blocks } = prepare(domain);
  const normalized = normalize(text).trim();
  for (const [reason, pattern] of blocks) {
    if (pattern.test(normalized)) return { status: SCOPE.OFF_TOPIC, reason };
  }
  const tokens = tokenize(normalized);
  if (tokens.some(token => terms.has(token))) return { status: SCOPE.IN_SCOPE, reason: 'domain' };
  const followUp = tokens.some(token => followUps.has(token))
    || followUpPatterns.some(pattern => pattern.test(normalized));
  if (followUp) {
    return hasContext ? { status: SCOPE.IN_SCOPE, reason: 'follow_up' } : { status: SCOPE.CLARIFY, reason: 'needs_subject' };
  }
  if (greeting.test(normalized) && tokens.length <= 6) return { status: SCOPE.CLARIFY, reason: 'greeting' };
  return { status: SCOPE.OFF_TOPIC, reason: 'unrelated' };
}
