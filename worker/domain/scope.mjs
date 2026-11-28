// Domain profile for the fictional tackle shop. Replace this file, the catalog manifest,
// and worker/public/catalog/ to adapt the boilerplate. The scope engine and provider
// adapters read these values but contain no shop-specific rules.
export const domain = Object.freeze({
  name: 'Lantern Cove Tackle',
  description: 'a fictional fishing tackle shop used as a sample',
  purpose: 'choosing fishing tackle from the Lantern Cove Tackle sample catalog',
  tagline: 'Fictional fishing tackle shop sample',

  samplePrompts: [
    'What should I get for bank fishing for bass in a pond?',
    'I fish from a saltwater pier. What line and hooks do I need?',
  ],

  // A message containing one of these words is in scope.
  terms: [
    'fishing', 'fish', 'angler', 'angling', 'tackle', 'rod', 'reel', 'line', 'hook', 'lure', 'bait',
    'bobber', 'sinker', 'swivel', 'braid', 'mono', 'monofilament', 'fluorocarbon', 'bass', 'panfish',
    'bluegill', 'crappie', 'trout', 'catfish', 'flounder', 'whiting', 'pier', 'jetty', 'saltwater',
    'freshwater', 'pond', 'lake', 'baitcaster', 'spinnerbait', 'crankbait', 'jig',
  ],

  // Words that only make sense after an in-scope turn. Without earlier context the
  // assistant asks for clarification instead of guessing.
  followUpTerms: [
    'price', 'cost', 'budget', 'cheap', 'cheaper', 'cheapest', 'expensive', 'affordable',
    'lighter', 'heavier', 'stronger', 'shorter', 'size', 'lb', 'pound', 'yd', 'yard', 'ft', 'oz',
    'upgrade', 'kit', 'combo',
    'setup', 'leader', 'bank', 'gear',
  ],
  followUpPatterns: [
    /^how much(?: is it| does it cost)?[?.!]*$/,
    /^how (?:long|heavy|light|large|big|strong) (?:is (?:it|that)|are (?:they|those))[?.!]*$/,
  ],

  // Query expansion for the fixture retriever and mock answers.
  synonyms: {
    cheap: ['budget'], cheaper: ['budget'], cheapest: ['budget'], inexpensive: ['budget'],
    affordable: ['budget'], cost: ['price'], much: ['price'], ocean: ['saltwater'], sea: ['saltwater'],
    salt: ['saltwater'], jetty: ['pier'], largemouth: ['bass'],
    long: ['length', 'ft'], heavy: ['weight', 'lb', 'oz'],
  },

  // Words too common in this catalog to rank documents.
  ignoredSearchTerms: [
    'fishing', 'fish', 'angler', 'tackle', 'shop', 'store', 'catalog', 'sample', 'fictional',
    'lantern', 'cove', 'gear', 'setup', 'recommend', 'recommendation', 'best', 'good', 'buy', 'sell',
    'carry', 'stock', 'option', 'choose', 'choice', 'item', 'product',
  ],

  // Extra off-topic patterns for this domain, checked after the built-in ones.
  blockedPatterns: [],

  messages: {
    refuse: 'I can only help with choosing fishing tackle from the Lantern Cove Tackle sample catalog. Ask about rods, reels, line, hooks, or starter kits.',
    clarify: 'Which fishing setup do you mean? For example, bank fishing for bass in a pond or fishing from a saltwater pier.',
    fallback: 'The sample catalog doesn’t cover that, so I can’t recommend anything for it.',
    unverified: 'I couldn’t verify an answer against the sample catalog. Try rephrasing the question.',
  },
});
