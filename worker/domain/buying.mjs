import { productBySku } from '../public/store/catalog.mjs';
import { verifiedProductPrice } from './store.mjs';
import { clearFitWeights, ounceRange, publishedOunces, readWeights, withinWeightRange } from './shopping-weights.mjs';

const freshTargets = [
  ['bass', /\b(?:largemouth|smallmouth|bass)\b/i, 'LC-BASS-01'],
  ['panfish', /\b(?:panfish|bluegill|crappie)\b/i, 'LC-PAN-01'],
  ['trout', /\btrout\b/i, 'LC-TROUT-08'],
];
const needsOutfit = /\b(?:start(?:ing)? from scratch|(?:full|whole|complete) (?:saltwater )?(?:setup|outfit|combo)|(?:no |don['’]t have (?:a |any )?)(?:saltwater )?(?:rod|gear|setup|outfit))\b/i;
const ownsOutfit = /\b(?:already (?:own|have)|i (?:own|have|bought)|my existing)\b[^.!?]{0,60}\b(?:rod|reel|outfit|combo)\b/i;
const bottomSpecies = /\b(?:bottom (?:fish(?:ing)?|rig)|whiting|flounder|small drum)\b/i;
const openSurf = /\b(?:open[- ](?:sandy )?beach|sandy (?:beach|surf)|beach with waves|long(?:er)? casts?|surf zone)\b/i;
const shelteredSurf = /\b(?:sheltered|protected)\b/i;
const shortSurf = /\b(?:calm|close in|short casts?|light current)\b/i;
const intent = /\b(?:start(?:er|ing)?|new to|setup|outfit|gear|kit|combo|buy|recommend|what should i get|help me (?:pick|choose))\b/i;
const fishSetting = /\b(?:i (?:usually |will |plan to )?fish|i(?:['’]m| am) fishing|i(?:['’]ll| will) be fishing|instead|switch(?:ing)? to)\b/i;
const purchaseResets = [
  /(?:^|[.!?]\s+)(?:(?:now|actually|please)[, ]+)?(?:start over|(?:for )?(?:a )?(?:new|separate|another|different) (?:purchase|shopping (?:trip|request)))\b/i,
  /\b(?:this is|i(?:['’]m| am) (?:starting|making)|i want to (?:start|make)|let['’]s (?:start|make)) (?:a |my )?(?:new|separate|another|different) purchase\b/i,
  /\bhelp me (?:pick|choose|buy) (?:a gift|something (?:else|for someone else))\b|\b(?:buying|shopping) for someone else\b/i,
];
const recommendation = /\b(?:recommend(?:ation)?|what should i (?:buy|get|use)|which (?:one|setup|outfit|gear|kit|combo) should i (?:buy|get|choose)|help me (?:pick|choose|buy))\b/i;
const componentNames = '(?:jig heads?|rod sleeves?|lures?|spinners?|lines?|mono|monofilament|hooks?|reels?|rods?|pliers|leaders?|sinkers?|nets?|rigs?)';
const componentQualifiers = '(?:(?:a|an|some|the|freshwater|saltwater|surf|bait|spinning|fishing|soft plastic|circle|pyramid|shock|standalone|replacement|pre[- ]tied|single[- ]drop|landing|drop|\\d{1,2}(?:-? ?lb|-pound)|\\d+(?:/\\d+|\\.\\d+)? ?oz|(?:size )?#?\\d{1,2}(?:/0)?) )*';
const componentTerm = componentQualifiers + componentNames;
const componentList = '(' + componentTerm + '(?: (?:or|and) ' + componentTerm + ')*)';
const componentNoun = new RegExp('\\b' + componentNames + '\\b', 'gi');
const componentRequest = new RegExp(
  '\\b(?:(?:recommend|pick|choose|buy|need|want|looking for) ' + componentList
  + '|(?:which|what) ' + componentList + ' (?:should|would|will|can|do|fits?|for)\\b'
  + "|what(?:['’]s| is) (?:a )?good " + componentList
  + '|(?:just|only) ' + componentList
  + '|^(?:(?:what|how) about )?' + componentList + ' for\\b)\\b', 'gi',
);
const componentFollowUp = new RegExp('^(?:(?:what|how) about |and )?' + componentList + '[.!?]*$', 'i');
const fullOutfitRequest = /\b(?:(?:recommend|pick|choose|buy|need|want|looking for|get) (?:an? |the |some )?|(?:what|which) )(?:(?:starter|full|whole|complete|saltwater|entry[- ]level|premium|bank|pier|surf|bait|lure) )*(?:setup|outfit|kit|combo)\b|^(?:actually,? )?(?:a |the )?(?:full|whole|complete) (?:saltwater )?(?:setup|outfit)(?: instead)?[.?!]*$/i;
const fitQuestion = /\b(?:compatib\w*|fit(?:s|ting)?|(?:work|use) with (?:my|this|that|the) (?:rod|reel)|(?:can|could) (?:my|this|that|the) rod cast)\b/i;
const targetStatement = /\b(?:i(?:['’]m| am) targeting|i fish for|i want to catch)\b/i;
const hookSize = /(?:\b(?:hook size|size)\s+#?|(?:^|\s)#)(\d{1,2}(?:\/0)?)(?![\d/])/i;
const shortHookSize = /^#?(\d{1,2}(?:\/0)?)(?: (?:(?:inline )?circle )?hooks?)?[.!?]*$/i;
const entryTier = /\b(?:entry[- ]level|budget[- ]friendly|most affordable|cheaper|cheapest)\b/i;
const premiumTier = /\b(?:premium|higher[- ]end|upgrade|top[- ]end)\b/i;
const lureMethod = /\b(?:lure (?:fishing|casting|outfit|setup)|(?:casting|with|using|for) (?:artificial )?lures|(?:cast|fish) (?:a |the )?(?:spoon|lures?))\b/i;
const baitMethod = /\b(?:bottom (?:rig|fishing)|bait (?:outfit|setup|fishing)|(?:with|using|for) (?:(?:cut|natural|synthetic) )?bait)\b/i;
const strongFlow = /\b(?:strong(?:er)?|heavy|fast) (?:current|flow|wash)|\bouter bar\b/i;
const mildFlow = /\b(?:mild|light|gentle|slow) (?:current|flow|wash)|\bcalm water\b/i;
const smallBait = /\b(?:small|tiny) (?:pieces(?: of [\w-]+)?|(?:cut )?(?:bait|shrimp))\b/i;
const largeBait = /\b(?:large|big) (?:pieces(?: of [\w-]+)?|(?:cut )?(?:bait|shrimp))\b/i;
const weightQuestion = 'What casting-weight range is marked on your rod, and what does the entire rig weigh with bait and sinker?';
const noMatch = 'I couldn’t match a setup for those conditions within your budget. If you have a rod and reel already, reusing them is worth considering.';

const itemAliases = { spinner: 'lure', mono: 'line', monofilament: 'line' };

function requestedComponents(text, hasContext) {
  const matches = [...text.matchAll(componentRequest)].map(match => match.slice(1).find(Boolean));
  const followUp = hasContext && componentFollowUp.exec(text)?.[1];
  if (followUp) matches.push(followUp);
  const nouns = matches.flatMap(phrase => phrase.toLowerCase().match(componentNoun));
  const items = nouns.map(word => word === 'pliers' ? word : word.replace(/s$/, ''));
  return [...new Set(items.map(item => itemAliases[item] ?? item))];
}

function wantedBudget(text, awaitingDetails) {
  const amounts = Array.from(text.matchAll(/\b(?:budget(?:\s+(?:of|is|to))?(?:\s+now)?|under|up to|spend|at most|no more than)\s*\$?\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)(?=\s*(?:dollars?\b|(?:for|on|with)\b|[.,](?!\d)|[!?;]|$))/gi));
  const raw = amounts.at(-1)?.[1] ?? (awaitingDetails ? /^\s*\$\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)\s*[.!?]?\s*$/.exec(text)?.[1] : undefined);
  if (raw === undefined) return;
  const cents = Math.round(Number(raw.replaceAll(',', '')) * 100);
  if (Number.isSafeInteger(cents)) return cents;
}

function ownedRig({ castingRange, loadedWeight }, pier) {
  if (!castingRange || loadedWeight === undefined) return { question: weightQuestion };
  if (!withinWeightRange(loadedWeight, castingRange)) {
    return { reply: 'That total casting weight is outside your rod’s range. Adjust the rig weight or use a rod rated for the full setup.' };
  }
  if (pier && loadedWeight >= 1) return { sku: 'LC-RIG-02' };
  return { reply: 'That rig is within your rod’s casting-weight range. If it can reach your spot and hold bottom, your current outfit is a reasonable place to start.' };
}

const profiles = {
  surf: {
    setting: /\b(?:surf(?: fishing| casting)?|(?:from|on) (?:a |the )?beach)\b/i,
    title: 'Surf Fishing Buying Playbook',
    question: 'Are you fishing an open beach where you need longer casts, or protected water close in? What’s your budget?',
    choose(facts) {
      if (facts.outfit === 'owned') return ownedRig(facts, false);
      if (facts.water === 'open') return { outfits: outfitOffers.surf };
      if (facts.water === 'sheltered') return { sku: 'LC-PIER-02' };
    },
  },
  pier: {
    setting: /\b(?:pier fishing|saltwater pier|(?:from|on|off) (?:a |the )?(?:ocean )?pier)\b/i,
    title: 'Pier Fishing Buying Playbook',
    question: 'What are you targeting from the pier, and do you already have a saltwater rod and reel or need a full setup?',
    choose(facts) {
      if (facts.target !== 'bottom fish') return;
      if (facts.outfit === 'new') return { outfits: outfitOffers.pier };
      if (facts.outfit === 'owned') return ownedRig(facts, true);
      return { question: 'Do you need the whole saltwater outfit, or do you already have a rod and reel?' };
    },
  },
  bank: {
    setting: /\b(?:bank fishing|(?:from|on) (?:a |the )?(?:freshwater )?bank|freshwater (?:shore|pond)|(?:pond|lake|creek) bank|pond (?:bass )?fishing|creek trout|panfish starter kit)\b/i,
    title: 'Bank Fishing Buying Playbook',
    question: 'What are you targeting from the bank, and are you fishing open water, around grass, or along a tight creek?',
    choose(facts) {
      const row = freshTargets.find(([target]) => target === facts.target);
      if (!row) return;
      if (facts.outfit === 'owned') return { reply: 'Start with the outfit you own and match the line and lure to the ratings printed on your rod.' };
      return facts.target === 'bass' ? { outfits: outfitOffers.bank } : { sku: row[2] };
    },
  },
};

export function purchaseBoundary(text) {
  return {
    fresh: purchaseResets.some(pattern => pattern.test(text)),
    question: text.replace(/^start over[.!?,]+\s+/i, ''),
  };
}

// Apply only to shopping turns. Facts hold enums and numbers, never transcript text.
export function updatePurchase(text, previous = {}, awaitingDetails = false) {
  const { fresh } = purchaseBoundary(text);
  const fullOutfit = fullOutfitRequest.test(text);
  const components = fullOutfit ? [] : requestedComponents(text, !fresh && (awaitingDetails || Boolean(previous.setting)));
  const item = components.length === 1 ? components[0] : undefined;
  const shortSetting = awaitingDetails || previous.item
    ? /^(?:(?:what|how) about |actually,? )?(bank|pier|surf)(?: instead)?[?.!]*$/i.exec(text)?.[1].toLowerCase() : undefined;
  const settings = shortSetting ? [shortSetting] : Object.keys(profiles).filter(key => profiles[key].setting.test(text));
  const setting = settings[0];
  const budget = wantedBudget(text, awaitingDetails || Boolean(!fresh && previous.item));
  const statedSetting = setting && (shortSetting || item || fullOutfit || intent.test(text) || fishSetting.test(text) || awaitingDetails);
  const switched = statedSetting && previous.setting !== undefined && setting !== previous.setting;
  const useSetting = statedSetting && settings.length === 1;
  const facts = fresh ? {} : switched && useSetting ? { budget: previous.budget, ...(previous.item && { item: previous.item }) } : { ...previous };
  const changedItem = Boolean(!fresh && (item && item !== previous.item || fullOutfit && previous.item));
  if (changedItem) {
    clearFitWeights(facts);
    delete facts.hookSize;
    delete facts.hookOnly;
    delete facts.baitSize;
    delete facts.fit;
    delete facts.species;
    delete facts.lineStrength;
    delete facts.dropHeight;
    delete facts.fishWeight;
    delete facts.reelSize;
  }
  if (fullOutfit) delete facts.item;
  if (item) facts.item = item;
  if (useSetting) facts.setting = setting;
  if (budget !== undefined) facts.budget = budget;

  const targets = freshTargets.filter(([, pattern]) => pattern.test(text)).map(([target]) => target);
  if (bottomSpecies.test(text)) targets.push('bottom fish');
  if (targets.length) facts.target = targets.length === 1 ? targets[0] : null;
  if (facts.item === 'hook' && targets.length) {
    const species = new Set([...text.matchAll(/\b(whiting|flounder|small drum)\b/gi)].map(match => match[1].toLowerCase()));
    if (species.size === 1) [facts.species] = species;
    else if (species.size > 1 || facts.target !== 'bottom fish') delete facts.species;
  }
  const owned = ownsOutfit.test(text);
  const outfit = fullOutfit && (previous.item || /\b(?:full|whole|complete|entry[- ]level|premium)\b/i.test(text))
    || needsOutfit.test(text) && !(item && owned)
    ? 'new' : owned ? 'owned' : undefined;
  if (outfit) {
    if (facts.outfit === 'owned' && outfit === 'new') {
      clearFitWeights(facts);
    }
    facts.outfit = outfit;
  }

  const open = openSurf.test(text);
  const sheltered = shelteredSurf.test(text) || !open && shortSurf.test(text);
  const bankWater = /\b(?:rocky|rocks|gravel)\b/i.test(text) ? 'rocky'
    : /\baround grass\b/i.test(text) ? 'grass' : /\bcreek\b/i.test(text) ? 'creek' : /\bopen water\b/i.test(text) ? 'open' : undefined;
  const water = facts.setting === 'bank' ? bankWater : open && sheltered ? null : open ? 'open' : sheltered ? 'sheltered' : undefined;
  if (water !== undefined) {
    if (facts.item && facts.water !== undefined && water !== facts.water) {
      delete facts.loadedWeight;
      delete facts.lureWeight;
      delete facts.sinkerWeight;
    }
    facts.water = water;
  }
  const tier = premiumTier.test(text) ? 'premium' : entryTier.test(text) ? 'entry' : undefined;
  if (tier && !facts.item) facts.tier = tier;
  const method = lureMethod.test(text) ? 'lure' : baitMethod.test(text) ? 'bait' : undefined;
  if (method && !facts.item && facts.setting === 'surf') facts.method = method;
  const flow = strongFlow.test(text) ? 'strong' : mildFlow.test(text) ? 'mild' : undefined;
  if (flow && (facts.setting === 'pier' || facts.setting === 'surf')) facts.flow = flow;
  const portable = facts.setting === 'bank' && /\b(?:backpack|packable|walk[- ]in|hik(?:e|ing) in|packed length)\b/i.test(text);
  if (portable && !facts.item) facts.portable = true;

  const mode = facts.item === 'lure' || !facts.item && (facts.method === 'lure' || facts.setting === 'bank') ? 'lure' : 'casting';
  const measurements = readWeights(text, { mode, shortAnswer: Boolean(facts.item && awaitingDetails) });
  if (measurements.sinkerWeight !== undefined && facts.sinkerWeight !== undefined
      && measurements.sinkerWeight !== facts.sinkerWeight && !Object.hasOwn(measurements, 'loadedWeight')) {
    delete facts.loadedWeight;
  }
  Object.assign(facts, measurements);
  const hasMeasurement = Object.keys(measurements).length > 0;
  const strength = facts.item === 'line' && /\b(\d{1,2})\s*-?\s*(?:lb|pounds?)\b/i.exec(text)?.[1];
  if (strength) facts.lineStrength = Number(strength);
  const height = facts.item === 'net' && /\b(\d+(?:\.\d+)?)\s*[- ]?\s*(?:ft|feet)\s+(?:of )?(?:drop|above (?:the )?water)\b/i.exec(text)?.[1];
  const fish = facts.item === 'net' && /\bfish (?:weighs|is)\s+(\d+(?:\.\d+)?)\s*(?:lb|pounds?)\b|\b(\d+(?:\.\d+)?)\s*-?\s*(?:lb|pounds?)\s+fish\b/i.exec(text)?.slice(1).find(Boolean);
  if (height) facts.dropHeight = Number(height);
  if (fish) facts.fishWeight = Number(fish);
  const reel = facts.item === 'rod' && /\b(?:size\s+)?([1-9]\d{3})(?:[- ]size)?\s+(?:spinning )?reel\b/i.exec(text)?.[1];
  if (reel) facts.reelSize = Number(reel);
  const hasHooks = facts.item === 'hook' || facts.item === 'rig';
  const size = hasHooks && (hookSize.exec(text)?.[1] ?? (awaitingDetails ? shortHookSize.exec(text)?.[1] : undefined));
  if (size) facts.hookSize = size;
  if (facts.item === 'hook' && /\b(?:standalone hooks?|hooks? only|only hooks?|just hooks?)\b/i.test(text)) facts.hookOnly = true;
  const baitSize = hasHooks && (smallBait.test(text) ? 'small' : largeBait.test(text) ? 'large' : undefined);
  if (baitSize) facts.baitSize = baitSize;
  const checkingFit = facts.item && fitQuestion.test(text);
  if (checkingFit && (facts.item === 'lure' || /\b(?:rod|rig|cast)\b/i.test(text))) facts.fit = true;
  const componentDetails = facts.item && (size || baitSize || checkingFit || hasMeasurement || strength || height || fish || reel || flow || budget !== undefined);

  const asksRecommendation = Boolean(item || fullOutfit || recommendation.test(text) || !facts.item && (tier || method || portable));
  const statedTarget = targets.length > 0 && targetStatement.test(text);
  const consultation = fresh || Boolean(statedSetting || item || fullOutfit && previous.item || componentDetails || components.length > 1)
    || (awaitingDetails && (targets.length > 0 || outfit || hasMeasurement || water !== undefined || budget !== undefined || flow))
    || asksRecommendation && Boolean(facts.setting);
  const factsOnly = !consultation && !asksRecommendation && !text.includes('?')
    && Boolean(budget !== undefined || outfit || statedTarget);
  const applies = consultation || factsOnly || budget !== undefined;
  const ambiguous = settings.length > 1 || targets.length > 1;
  const reset = fresh || Boolean(switched && useSetting) || changedItem;
  if (settings.length > 1) {
    const confirmed = fresh ? {} : { ...previous };
    if (budget !== undefined) confirmed.budget = budget;
    if (fullOutfit) delete confirmed.item;
    if (item) confirmed.item = item;
    return { facts: confirmed, consultation, asksRecommendation, applies, factsOnly, ambiguous, fullOutfit,
      ambiguousItem: components.length > 1, component: Boolean(confirmed.item || components.length), reset: fresh || changedItem };
  }
  return { facts: applies ? facts : previous, consultation, asksRecommendation, applies, factsOnly, ambiguous, fullOutfit,
    ambiguousItem: components.length > 1, component: Boolean(facts.item || components.length), reset };
}

export function purchaseContext(facts) {
  const { budget, setting, target, species, outfit, water, item, castingRange, lureRange, sinkerRange,
    loadedWeight, lureWeight, sinkerWeight, tier, method, flow, portable } = facts;
  const weightRange = (name, range) => range && name + ' ' + (range.min === undefined ? 'up to ' : range.min + '–') + range.max + ' oz';
  const terms = [
    setting && setting + ' fishing',
    target && 'target ' + (species ?? target),
    outfit === 'owned' ? 'already owns a rod and reel' : outfit === 'new' && !item ? 'needs a full outfit' : null,
    water && 'water conditions ' + water,
    item && 'shopping for ' + item,
    budget !== undefined && 'budget $' + (budget / 100).toFixed(2),
    tier && tier + ' preference',
    method && method + ' fishing',
    flow && flow + ' current or wash',
    portable && 'needs a packable outfit',
    weightRange('loaded casting range', castingRange),
    weightRange('lure range', lureRange),
    weightRange('sinker range', sinkerRange),
    loadedWeight !== undefined && 'loaded rig weight ' + loadedWeight + ' oz',
    lureWeight !== undefined && 'assembled lure weight ' + lureWeight + ' oz',
    sinkerWeight !== undefined && 'sinker weight ' + sinkerWeight + ' oz',
  ].filter(Boolean);
  return terms.length ? 'Shopper facts: ' + terms.join('; ') + '.' : '';
}

// Existing midrange kits stay the default when they fit. A lower cap, a
// requested tier, or a more specific fishing method can select another outfit.
const outfitOffers = {
  bank: [
    { sku: 'LC-BASS-01', rating: 'Lure rating', fits: facts => !facts.portable },
    { sku: 'LC-BANK-20', tier: 'entry', rating: 'Lure rating',
      fits: facts => !facts.portable, specs: ['Lure rating', 'Use'] },
    { sku: 'LC-BANK-21', tier: 'premium', rating: 'Lure rating', specs: ['Packed length', 'Lure rating', 'Use'] },
  ],
  pier: [
    { sku: 'LC-PIER-02', fits: facts => facts.flow !== 'strong' },
    { sku: 'LC-PIER-23', tier: 'entry', rating: 'Casting rating',
      fits: facts => facts.flow !== 'strong', specs: ['Casting rating', 'Use'] },
    { sku: 'LC-PIER-24', tier: 'premium', rating: 'Casting rating',
      fits: facts => facts.flow !== 'mild', specs: ['Casting rating', 'Use'] },
  ],
  surf: [
    { sku: 'LC-SURF-09', fits: facts => facts.method !== 'lure' && facts.flow !== 'strong' },
    { sku: 'LC-SURF-26', tier: 'entry', rating: 'Lure rating',
      fits: facts => facts.method !== 'bait' && facts.flow !== 'strong', specs: ['Lure rating', 'Use'] },
    { sku: 'LC-SURF-27', tier: 'premium', rating: 'Casting rating',
      fits: facts => facts.method !== 'lure' && facts.flow !== 'mild', specs: ['Casting rating', 'Use'] },
  ],
};

function bestOutfit(offers, facts) {
  const fitting = offers.flatMap(offer => {
    if (offer.fits && !offer.fits(facts)) return [];
    const product = productBySku.get(offer.sku);
    if (!product.stock) return [];
    if (facts.loadedWeight !== undefined || facts.lureWeight !== undefined) {
      const lureOutfit = offer.rating === 'Lure rating';
      const weight = lureOutfit ? facts.lureWeight : facts.loadedWeight;
      const spec = product.specs.find(([name]) => name === offer.rating)?.[1];
      const range = spec && ounceRange(spec);
      if (weight === undefined || !range || !withinWeightRange(weight, range)) return [];
    }
    return [{ offer, product }];
  });
  const affordable = fitting.filter(({ product }) => facts.budget === undefined || product.price <= facts.budget);
  if (!affordable.length) {
    return { reply: fitting.length ? noMatch : 'I couldn’t find an outfit in the sample catalog that fits those conditions.' };
  }
  return affordable.find(({ offer }) => offer.tier && offer.tier === facts.tier) ?? affordable[0];
}

const componentOffers = {
  pondBass: { sku: 'LC-PLAS-15', specs: ['Use', 'Rig'], package: true },
  rockyBass: { sku: 'LC-JIG-13', specs: ['Use', 'Weight'] },
  openBass: { sku: 'LC-LURE-14', specs: ['Use', 'Weight'] },
  jigHead: { sku: 'LC-HEAD-19', specs: ['Head weight', 'Hook size', 'Fit'], package: true },
  pierHooks: { sku: 'LC-RIG-02', specs: ['Use', 'Hooks', 'Sinkers', 'Swivels'], hookSize: '2/0', bundle: true, playbook: true },
  singleHooks: { sku: 'LC-HOOK-22', specs: ['Use', 'Hooks'], hookSize: '4', package: true, playbook: true },
  surfSpoon: { sku: 'LC-SPOON-25', specs: ['Use', 'Weight', 'Hook'], package: true, playbook: true, needsLureRange: true },
  creekSpinner: { sku: 'LC-SPIN-32', specs: ['Use', 'Weight', 'Hook', 'Fit'], package: true, playbook: true },
  shockLeader: { sku: 'LC-LEAD-28', specs: ['Use', 'Strength', 'Length'], package: true },
  sinkers: { sku: 'LC-SINK-29', specs: ['Use', 'Sinkers'], package: true },
  lightSinkers: { sku: 'LC-SINK-33', specs: ['Use', 'Sinkers'], package: true, playbook: true },
  landingNet: { sku: 'LC-NET-34', specs: ['Use', 'Hoop', 'Working drop', 'Fish limit'], package: true, playbook: true },
  surfRig: { sku: 'LC-RIG-35', specs: ['Use', 'Hooks', 'Length'], hookSize: '2/0', package: true, playbook: true },
  surfRod: { sku: 'LC-ROD-36', specs: ['Casting rating', 'Line rating', 'Reel fit', 'Use'], package: true, playbook: true },
  longSleeve: { sku: 'LC-SLEEVE-30', specs: ['Use', 'Fit'], package: true },
  bankLine: { sku: 'LC-MONO-10', specs: ['Use', 'Strength'] },
  lightMono: { sku: 'LC-MONO-31', specs: ['Use', 'Strength', 'Length', 'Diameter'], package: true, playbook: true },
  pierLine: { sku: 'LC-LINE-20', specs: ['Use', 'Strength'] },
  bankRod: { sku: 'LC-ROD-70', specs: ['Line rating', 'Lure rating'] },
};

function componentOffer({ item, setting, target, water, species, hookSize, hookOnly, baitSize, lineStrength }) {
  if (item === 'lure' && setting === 'bank' && target === 'trout') return componentOffers.creekSpinner;
  if (item === 'lure' && setting === 'bank' && target === 'bass') {
    if (water === 'rocky') return componentOffers.rockyBass;
    if (water === 'open') return componentOffers.openBass;
    if (water !== 'creek') return componentOffers.pondBass;
  }
  if (item === 'jig head' && setting === 'bank') return componentOffers.jigHead;
  if (item === 'hook' && setting === 'pier' && (target === 'bottom fish' || hookSize || hookOnly)) {
    if (hookOnly || hookSize === '4' || !hookSize && (baitSize === 'small' || !baitSize && species === 'whiting')) {
      return componentOffers.singleHooks;
    }
    return componentOffers.pierHooks;
  }
  if (item === 'lure' && setting === 'surf' && water === 'open') return componentOffers.surfSpoon;
  if (item === 'line' && setting === 'bank') {
    if (lineStrength === 4 || lineStrength === undefined && ['panfish', 'trout'].includes(target)) return componentOffers.lightMono;
    if (lineStrength === 10 || lineStrength === undefined && (!target || target === 'bass') && water !== 'creek') return componentOffers.bankLine;
  }
  if (item === 'line' && setting === 'pier') return componentOffers.pierLine;
  if (item === 'rod' && setting === 'bank' && (!target || target === 'bass') && water !== 'creek') return componentOffers.bankRod;
  if (item === 'net' && setting === 'pier') return componentOffers.landingNet;
  if (item === 'rig' && setting === 'surf' && water !== 'sheltered') return componentOffers.surfRig;
  if (item === 'rod' && setting === 'surf' && water !== 'sheltered') return componentOffers.surfRod;
  if (setting === 'pier' || setting === 'surf') {
    if (item === 'leader') return componentOffers.shockLeader;
    if (item === 'rod sleeve') return componentOffers.longSleeve;
  }
}

function fittingSinkers(facts) {
  const { setting, flow, sinkerWeight, sinkerRange, castingRange, loadedWeight } = facts;
  const offers = flow === 'strong' || setting === 'surf' ? [componentOffers.sinkers]
    : flow === 'mild' ? [componentOffers.lightSinkers] : [componentOffers.sinkers, componentOffers.lightSinkers];
  const restWeight = loadedWeight !== undefined && sinkerWeight !== undefined ? loadedWeight - sinkerWeight : undefined;
  return offers.flatMap(offer => {
    const product = productBySku.get(offer.sku);
    if (!product.stock) return [];
    const sizes = product.sinkerWeights.filter(weight => {
      if (sinkerWeight !== undefined && weight !== sinkerWeight) return false;
      if (sinkerRange && !withinWeightRange(weight, sinkerRange)) return false;
      if (!castingRange) return true;
      // A sinker by itself needs headroom for the other parts of the rig.
      if (restWeight === undefined) return weight < castingRange.max;
      return withinWeightRange(weight + restWeight, castingRange);
    });
    return sizes.length ? [{ offer, product, sizes }] : [];
  });
}

function planSinkers(facts, clarify, budgetReply, noComponent) {
  const { castingRange, loadedWeight, sinkerWeight } = facts;
  if (facts.fit && !castingRange) return clarify('What total casting-weight range is marked on your rod?');
  if (loadedWeight !== undefined && sinkerWeight !== undefined && loadedWeight <= sinkerWeight) {
    return clarify('What does the whole rig weigh, including the sinker, hook, leader and bait?');
  }
  if (castingRange && loadedWeight !== undefined && !withinWeightRange(loadedWeight, castingRange)) {
    return { reply: 'That total casting weight is outside your rod’s stated range.' };
  }
  const fitting = fittingSinkers(facts);
  if (!fitting.length) return { reply: noComponent };
  const selected = fitting.find(({ product }) => facts.budget === undefined || product.price <= facts.budget);
  if (!selected) return { reply: budgetReply };
  const sizes = selected.sizes.join(', ');
  const fitNote = 'Candidate sinker weights from this pack: ' + sizes
    + ' oz. Weigh the whole rig with bait and hardware before casting.';
  return { product: selected.product, details: { offer: selected.offer, fitNote },
    document: selected.offer.playbook ? { key: 'pier-fishing.md', title: profiles.pier.title } : undefined };
}

function planComponent(facts, steps) {
  const { item, setting, target, budget, castingRange, lureRange, sinkerRange, loadedWeight, lureWeight } = facts;
  const componentName = item === 'pliers' ? 'pair of pliers' : item;
  const noComponent = 'I couldn’t verify a ' + componentName + ' for those conditions in the sample catalog.';
  const budgetReply = 'I couldn’t match a ' + componentName + ' for those conditions within your budget.';
  const clarify = question => steps >= 2
    ? { reply: 'I don’t have enough detail to verify a ' + componentName + ' for that setup.' }
    : { reply: question, pending: { id: setting, steps: steps + 1, facts } };
  if (!setting) return clarify('Where will you fish: from the bank, a pier, or the surf?');
  if (!target && (setting === 'bank' && item === 'lure' || setting === 'pier' && item === 'hook' && !facts.hookSize && !facts.hookOnly)) {
    return clarify('What fish are you targeting from the ' + setting + '?');
  }
  if (item === 'sinker' && (setting === 'pier' || setting === 'surf')) {
    return planSinkers(facts, clarify, budgetReply, noComponent);
  }
  const offer = componentOffer(facts);
  if (!offer || !productBySku.get(offer.sku).stock
      || offer.hookSize && facts.hookSize && facts.hookSize !== offer.hookSize
      || offer === componentOffers.singleHooks && facts.baitSize === 'large') return { reply: noComponent };
  const product = productBySku.get(offer.sku);
  if (budget !== undefined && product.price > budget) {
    return { reply: budgetReply };
  }
  let fitNote;
  if (item === 'lure' && (offer.needsLureRange || facts.fit || lureRange || lureWeight !== undefined || sinkerRange || castingRange)) {
    if (!lureRange) return clarify('What lure-weight range is marked on your rod?');
    const weightSpec = product.specs.find(([name]) => name === 'Weight')?.[1];
    const published = weightSpec && publishedOunces(weightSpec);
    const measured = lureWeight !== undefined && (published === undefined || lureWeight > published);
    const weight = measured ? lureWeight : published;
    if (weight === undefined) return clarify('What does the assembled lure weigh with its hook or jig head?');
    if (!withinWeightRange(weight, lureRange)) return { reply: 'That lure weight is outside your rod’s stated range.' };
    fitNote = measured ? 'At the assembled weight you gave, it falls within your rod’s stated range.'
      : 'The published lure weight falls within your rod’s stated range.';
  }
  if (offer.hookSize && (facts.fit || castingRange || sinkerRange || lureRange || loadedWeight !== undefined || facts.sinkerWeight !== undefined)) {
    if (!castingRange && loadedWeight === undefined) return clarify(weightQuestion);
    if (!castingRange) return clarify('What total casting-weight range is marked on your rod?');
    if (facts.sinkerWeight >= castingRange.max) {
      return { reply: 'That sinker leaves no room for bait or hardware within your rod’s casting limit.' };
    }
    if (loadedWeight !== undefined && loadedWeight <= facts.sinkerWeight) return clarify(weightQuestion);
    if (loadedWeight === undefined) return clarify('What does the whole rig weigh with the bait and sinker you plan to cast?');
    if (!withinWeightRange(loadedWeight, castingRange)) return { reply: 'That total casting weight is outside your rod’s stated range.' };
    fitNote = 'The weight you gave is within your rod’s stated range. Check the total again with the bait and sinker you’ll actually cast.';
  }
  if (offer === componentOffers.landingNet) {
    if (facts.dropHeight > 20 || facts.fishWeight > 10) return { reply: 'The drop or fish weight is outside this net’s working limits.' };
    if (facts.dropHeight === undefined || facts.fishWeight === undefined) {
      return clarify('How far is the rail above the water at low tide, and about how much does the fish weigh?');
    }
    fitNote = 'The drop and fish weight you gave are within the net’s working limits for a clear vertical lift.';
  }
  if (offer === componentOffers.surfRod) {
    const range = ounceRange(product.specs.find(([name]) => name === 'Casting rating')[1]);
    if (facts.sinkerWeight >= range.max) return { reply: 'That sinker leaves no room for bait or hardware within this surf rod’s casting limit.' };
    if (loadedWeight !== undefined && !withinWeightRange(loadedWeight, range)) {
      return { reply: 'That total casting weight is outside this surf rod’s range.' };
    }
    if (facts.reelSize !== undefined && ![5000, 6000].includes(facts.reelSize)) {
      return { reply: 'I couldn’t verify that reel size for this surf rod in the sample catalog.' };
    }
    if (loadedWeight === undefined || loadedWeight <= facts.sinkerWeight) {
      return clarify('What does your complete bait rig weigh with the sinker and hardware?');
    }
    fitNote = 'The whole rig weight you gave is within this rod’s range. Check the reel foot against the seat before buying.';
  }
  const document = offer.playbook ? { key: setting + '-fishing.md', title: profiles[setting].title } : undefined;
  const askFit = offer.hookSize && !facts.hookSize && offer !== componentOffers.surfRig
    ? offer.bundle ? 'What hook size do you use with your bait?' : !facts.baitSize ? 'What size bait are you using?' : undefined
    : undefined;
  const pending = askFit ? { steps: Math.min(2, steps + 1) } : undefined;
  return { product, details: { offer, fitNote, askFit }, document, pending };
}

const normalizeEvidence = text => text.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();

export function buyingDetailsReply({ product, details, document: playbook }, evidence, manifest) {
  const verified = verifiedProductPrice(product, evidence, manifest);
  if (!verified) return;
  const { price, document } = verified;
  const excerpts = evidence.filter(entry => entry.key === document.key).map(entry => normalizeEvidence(entry.text));
  const specs = product.specs.filter(([name]) => details.offer.specs.includes(name));
  if (specs.length !== details.offer.specs.length) return;
  if (details.offer.package) specs.push(['In the pack', product.includes]);
  if (!specs.every(([, value]) => excerpts.some(text => text.includes(normalizeEvidence(value))))) return;

  const sources = [{ key: document.key, title: document.title, url: document.path }];
  const lines = [product.name + ' costs ' + price + '.', ...specs.map(([name, value]) => name + ': ' + value)];
  if (playbook && evidence.some(entry => entry.key === playbook.key && entry.text.includes('(' + product.sku + ')'))) {
    sources.push({ key: playbook.key, title: playbook.title });
  }
  if (details.offer.hookSize) {
    const size = details.offer.hookSize.includes('/') ? details.offer.hookSize : '#' + details.offer.hookSize;
    lines.push((details.offer.bundle ? 'This is a bundle. ' : '') + 'Check that size ' + size + ' suits your bait and target.');
  }
  if (details.askFit) lines.push(details.askFit);
  if (details.fitNote) lines.push(details.fitNote);
  return { status: 'answered', reply: lines.join('\n'), sources };
}

export function planPurchase(facts, steps = 0) {
  const id = facts.setting;
  const profile = profiles[id];
  if (facts.item) return planComponent(facts, steps);
  if (!profile) return { reply: 'Where will you fish: from the bank, a pier, or the surf?', pending: { id, steps, facts } };
  const choice = profile.choose(facts);
  if (choice?.reply) return choice;
  const document = { key: id + '-fishing.md', title: profile.title };
  if (choice?.outfits) {
    const selection = bestOutfit(choice.outfits, facts);
    if (selection.reply) return selection;
    const { offer, product } = selection;
    return { product, document, ...(offer.specs && { details: { offer: { ...offer, package: true } } }) };
  }
  if (choice?.sku) {
    const product = productBySku.get(choice.sku);
    if (facts.budget !== undefined && product.price > facts.budget) return { reply: noMatch };
    return { product, document };
  }
  if (steps >= 2) return { reply: 'I don’t have enough detail to match a setup from this sample catalog.' };
  return { reply: choice?.question ?? profile.question, pending: { id, steps: steps + 1, facts } };
}

export function buyingAdvice(text, pending, purchase = updatePurchase(text, pending?.facts, Boolean(pending))) {
  if (!purchase.consultation) return;
  const { facts } = purchase;
  const steps = purchase.reset ? 0 : pending?.steps ?? 0;
  if (purchase.ambiguousItem) {
    return {
      reply: 'Which component would you like to start with?',
      pending: { id: facts.setting, steps, facts },
    };
  }
  if (purchase.ambiguous) {
    return {
      reply: 'Which fishing setting and target should I use for this purchase?',
      pending: { id: facts.setting, steps, facts },
    };
  }
  return planPurchase(facts, steps);
}
