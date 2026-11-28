const STOPWORDS = `a about above after again all also am an and any are as at be been being but by can
could did do does doing don for from get got had has have having he her here how i if in into is it
its just like may me more most much my need no not now of off ok okay on once only or other our out
over please s same see she should show so some something such t tell than that the their them then
there these they this those through to too up use very want was we were what when where which while
who why will with would yes you your give`.split(/\s+/);

export function normalize(text) {
  return String(text).normalize('NFKC').toLowerCase().replace(/[‘’ʼ]/g, "'");
}

// Deliberately tiny: drop a plural "s" so "hooks" matches "hook". Applied to queries,
// documents, and word lists alike, so matching stays consistent.
export function stem(word) {
  return word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word;
}

export function tokenize(text) {
  return (normalize(text).match(/[a-z0-9]+(?:\/[0-9]+)?/g) ?? []).map(stem);
}

export function stemSet(words) {
  return new Set(words.map(word => stem(normalize(word))));
}

const stopwords = stemSet(STOPWORDS);

export function isStopword(word) {
  return stopwords.has(word);
}
