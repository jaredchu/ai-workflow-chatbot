const amount = '([0-9]+(?: +[0-9]+/[0-9]+|/[0-9]+|\\.[0-9]+)?)';
const unit = '\\s*(?:oz|ounces?)\\b';
const rangePattern = '(?<![\\d/.])\\b' + amount + '\\s*(?:[-–—]|to)\\s*' + amount + unit;
const rangeLabel = /\b(sinker|lure|casting|cast|loaded[- ]rig)(?:[- ]weight)?(?:\s+(?:rating|range|cap|limit|of|is|from|to|up|only|max|at|rated|capped|maximum))*\s*[:=]?\s*$/i;
const limitCue = /\b(?:capped at|up to|no more than|max(?:imum)?(?: of| is)?|(?:rating|limit|cap)(?: is| of)?|rated (?:for|at|to))\s*[:=]?\s*$/i;
const weightPattern = '\\b(sinker|lure|(?:loaded |whole |baited |entire )?rig|total(?: casting| rig)?)(?: weight)?(?: weighs| totals?| is|\\s*:)\\s*' + amount + unit;

export function ounces(value) {
  const total = value.trim().split(/\s+/).reduce((sum, part) => {
    const [number, denominator = 1] = part.split('/').map(Number);
    return sum + number / denominator;
  }, 0);
  return Number.isFinite(total) && total >= 0 ? total : undefined;
}

export function ounceRange(text) {
  const match = new RegExp(rangePattern, 'i').exec(text);
  if (!match) return;
  const [min, max] = match.slice(1).map(ounces);
  if (min !== undefined && max > 0 && max >= min) return { min, max };
}

export function publishedOunces(text) {
  const match = new RegExp('^' + amount + unit, 'i').exec(text);
  return match ? ounces(match[1]) : undefined;
}

function rangeField(prefix, fallback) {
  const label = rangeLabel.exec(prefix)?.[1].toLowerCase();
  if (label === 'sinker') return 'sinkerRange';
  if (label === 'lure') return 'lureRange';
  if (label) return 'castingRange';
  return fallback === 'lure' ? 'lureRange' : 'castingRange';
}

export function readWeights(text, { mode, shortAnswer }) {
  const result = {};
  for (const match of text.matchAll(new RegExp(rangePattern, 'gi'))) {
    const range = ounceRange(match[0]);
    if (range) result[rangeField(text.slice(0, match.index), mode)] = range;
  }
  for (const match of text.matchAll(new RegExp('(?<![\\d/.$])\\b' + amount + unit, 'gi'))) {
    const prefix = text.slice(0, match.index);
    const label = rangeLabel.exec(prefix);
    const max = ounces(match[1]);
    if (max > 0 && limitCue.test(prefix)
        && (label || /\brod\b[^.!?;]*$/i.test(prefix))) {
      result[rangeField(prefix, mode)] = { max };
    }
  }

  for (const match of text.matchAll(new RegExp(weightPattern, 'gi'))) {
    const value = ounces(match[2]);
    if (!(value > 0)) continue;
    const type = match[1].toLowerCase();
    const field = type === 'sinker' ? 'sinkerWeight'
      : type === 'lure' || type.startsWith('total') && !/\b(?:casting|rig)\b/.test(type) && mode === 'lure'
        ? 'lureWeight' : 'loadedWeight';
    const after = text.slice(match.index + match[0].length);
    const incomplete = /^\s+(?:before|without|excluding|not including)\s+(?:the |any )?(?:bait|sinker|hook|hardware|leader)\b/i.test(after);
    result[field] = field !== 'sinkerWeight' && incomplete ? undefined : value;
  }
  for (const match of text.matchAll(new RegExp('(?<![\\d/.–—-])\\b' + amount + unit + '\\s+sinkers?\\b', 'gi'))) {
    const value = ounces(match[1]);
    if (value > 0) result.sinkerWeight = value;
  }
  if (shortAnswer) {
    const match = new RegExp('^' + amount + unit + '[.!?]*$', 'i').exec(text.trim());
    const value = match && ounces(match[1]);
    if (value > 0) result[mode === 'lure' ? 'lureWeight' : 'loadedWeight'] = value;
  }
  return result;
}

export function withinWeightRange(weight, range) {
  return weight >= (range.min ?? 0) && weight <= range.max;
}

export function clearFitWeights(facts) {
  // Older conversations used ambiguous generic fields. Ask for labelled
  // measurements again when fit matters instead of inferring their meaning.
  for (const field of ['minimum', 'maximum', 'total', 'castingRange', 'lureRange', 'sinkerRange',
    'loadedWeight', 'lureWeight', 'sinkerWeight']) delete facts[field];
}
