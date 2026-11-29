import { productBySku } from '../public/store/catalog.mjs';
import { verifiedProductPrice } from './store.mjs';

const freshTargets = [
  ['bass', /\b(?:largemouth|smallmouth|bass)\b/i, 'LC-BASS-01'],
  ['panfish', /\b(?:panfish|bluegill|crappie)\b/i, 'LC-PAN-01'],
  ['trout', /\btrout\b/i, 'LC-TROUT-08'],
];
const needsOutfit = /\b(?:start(?:ing)? from scratch|(?:full|whole|complete) (?:saltwater )?(?:setup|outfit|combo)|(?:no |don['’]t have (?:a |any )?)(?:saltwater )?(?:rod|gear|setup|outfit))\b/i;
const ownsOutfit = /\b(?:already (?:own|have)|i (?:own|have|bought)|my existing)\b[^.!?]{0,60}\b(?:rod|reel|outfit|combo)\b/i;
const bottomSpecies = /\b(?:bottom (?:fish(?:ing)?|rig)|whiting|flounder|small drum)\b/i;
const openSurf = /\b(?:open beach|sandy (?:beach|surf)|beach with waves|long(?:er)? casts?|surf zone)\b/i;
const shelteredSurf = /\b(?:sheltered|protected|calm|close in|short casts?|light current)\b/i;
const intent = /\b(?:start(?:er|ing)?|new to|setup|outfit|gear|kit|combo|buy|recommend|what should i get|help me (?:pick|choose))\b/i;
const fishSetting = /\b(?:i (?:usually |will |plan to )?fish|i(?:['’]m| am) fishing|i(?:['’]ll| will) be fishing|instead|switch(?:ing)? to)\b/i;
const purchaseResets = [
  /(?:^|[.!?]\s+)(?:(?:now|actually|please)[, ]+)?(?:start over|(?:for )?(?:a )?(?:new|separate|another|different) (?:purchase|shopping (?:trip|request)))\b/i,
  /\b(?:this is|i(?:['’]m| am) (?:starting|making)|i want to (?:start|make)|let['’]s (?:start|make)) (?:a |my )?(?:new|separate|another|different) purchase\b/i,
  /\bhelp me (?:pick|choose|buy) (?:a gift|something (?:else|for someone else))\b|\b(?:buying|shopping) for someone else\b/i,
];
const recommendation = /\b(?:recommend(?:ation)?|what should i (?:buy|get|use)|which (?:one|setup|outfit|gear|kit|combo) should i (?:buy|get|choose)|help me (?:pick|choose|buy))\b/i;
const componentNames = '(?:lures?|lines?|hooks?|reels?|rods?|pliers|leaders?|sinkers?)';
const componentQualifiers = '(?:(?:a|an|some|the|freshwater|saltwater|spinning|fishing|soft plastic|circle|pyramid|size \\d{1,2}(?:/0)?) )*';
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
const fullOutfitRequest = /\b(?:(?:recommend|pick|choose|buy|need|want|looking for|get) (?:a |the |some )?|(?:what|which) )(?:(?:starter|full|whole|complete|saltwater) )*(?:setup|outfit|kit|combo)\b|^(?:actually,? )?(?:a |the )?(?:full|whole|complete) (?:saltwater )?(?:setup|outfit)(?: instead)?[.?!]*$/i;
const fitQuestion = /\b(?:compatib\w*|fit(?:s|ting)?|(?:work|use) with (?:my|this|that|the) (?:rod|reel)|(?:can|could) (?:my|this|that|the) rod cast)\b/i;
const targetStatement = /\b(?:i(?:['’]m| am) targeting|i fish for|i want to catch)\b/i;
const ounceAmount = '(\\d+(?: \\d+\\/\\d+|\\/\\d+|\\.\\d+)?)';
const rating = new RegExp('(?<![\\d/.])\\b' + ounceAmount + '\\s*(?:[-–—]|to)\\s*' + ounceAmount + '\\s*(?:oz|ounces?)\\b', 'i');
const rigTotal = new RegExp('\\b(?:total(?:s| is| weight is)?|(?:rig|lure) weighs)\\s+' + ounceAmount + '\\s*(?:oz|ounces?)\\b', 'i');
const shortWeight = new RegExp('^' + ounceAmount + '\\s*(?:oz|ounces?)[.!?]*$', 'i');
const publishedWeight = new RegExp('^' + ounceAmount + '\\s*oz\\b', 'i');
const hookSize = /\b(?:hook size|size)\s+(\d{1,2}(?:\/0)?)(?![\d/])/i;
const shortHookSize = /^(\d{1,2}(?:\/0)?)(?: (?:inline )?circle hooks?)?[.!?]*$/i;
const weightQuestion = 'What casting-weight range is marked on your rod, and what does the entire rig weigh with bait and sinker?';
const noMatch = 'I couldn’t match a setup for those conditions within your budget. If you have a rod and reel already, reusing them is worth considering.';

function ounces(text) {
  if (!text.includes('/')) return Number(text);
  const parts = text.split(' ').map(part => part.split('/').map(Number));
  return parts.reduce((sum, [value, denominator = 1]) => sum + value / denominator, 0);
}

function requestedComponents(text, hasContext) {
  const matches = [...text.matchAll(componentRequest)].map(match => match.slice(1).find(Boolean));
  const followUp = hasContext && componentFollowUp.exec(text)?.[1];
  if (followUp) matches.push(followUp);
  const nouns = matches.flatMap(phrase => phrase.toLowerCase().match(componentNoun));
  return [...new Set(nouns.map(word => word === 'pliers' ? word : word.replace(/s$/, '')))];
}

function wantedBudget(text, awaitingDetails) {
  const amounts = Array.from(text.matchAll(/\b(?:budget(?:\s+(?:of|is|to))?(?:\s+now)?|under|up to|spend|at most|no more than)\s*\$?\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)(?=\s*(?:dollars?\b|(?:for|on|with)\b|[.,](?!\d)|[!?;]|$))/gi));
  const raw = amounts.at(-1)?.[1] ?? (awaitingDetails ? /^\s*\$\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)\s*[.!?]?\s*$/.exec(text)?.[1] : undefined);
  if (raw === undefined) return;
  const cents = Math.round(Number(raw.replaceAll(',', '')) * 100);
  if (Number.isSafeInteger(cents)) return cents;
}

function ownedRig({ minimum, maximum, total }, pier) {
  if (minimum === undefined || total === undefined) return { question: weightQuestion };
  if (total < minimum || total > maximum) {
    return { reply: 'That total casting weight is outside your rod’s range. Adjust the rig weight or use a rod rated for the full setup.' };
  }
  if (pier && total >= 1) return { sku: 'LC-RIG-02' };
  return { reply: 'That rig is within your rod’s casting-weight range. If it can reach your spot and hold bottom, your current outfit is a reasonable place to start.' };
}

const profiles = {
  surf: {
    setting: /\b(?:surf(?: fishing| casting)?|(?:from|on) (?:a |the )?beach)\b/i,
    title: 'Surf Fishing Buying Playbook',
    question: 'Are you fishing an open beach where you need longer casts, or protected water close in? What’s your budget?',
    choose(facts) {
      if (facts.outfit === 'owned') return ownedRig(facts, false);
      if (facts.water === 'open') return { sku: 'LC-SURF-09' };
      if (facts.water === 'sheltered') return { sku: 'LC-PIER-02' };
    },
  },
  pier: {
    setting: /\b(?:pier fishing|saltwater pier|(?:from|on|off) (?:a |the )?(?:ocean )?pier)\b/i,
    title: 'Pier Fishing Buying Playbook',
    question: 'What are you targeting from the pier, and do you already have a saltwater rod and reel or need a full setup?',
    choose(facts) {
      if (facts.target !== 'bottom fish') return;
      if (facts.outfit === 'new') return { sku: 'LC-PIER-02' };
      if (facts.outfit === 'owned') return ownedRig(facts, true);
      return { question: 'Do you need the whole saltwater outfit, or do you already have a rod and reel?' };
    },
  },
  bank: {
    setting: /\b(?:bank fishing|(?:from|on) (?:a |the )?(?:freshwater )?bank|freshwater (?:shore|pond)|(?:pond|lake|creek) bank|pond (?:bass )?fishing)\b/i,
    title: 'Bank Fishing Buying Playbook',
    question: 'What are you targeting from the bank, and are you fishing open water, around grass, or along a tight creek?',
    choose(facts) {
      const row = freshTargets.find(([target]) => target === facts.target);
      if (!row) return;
      if (facts.outfit === 'owned') return { reply: 'Start with the outfit you own and match the line and lure to the ratings printed on your rod.' };
      return { sku: row[2] };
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
    delete facts.minimum;
    delete facts.maximum;
    delete facts.total;
    delete facts.hookSize;
    delete facts.fit;
    delete facts.species;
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
  const outfit = fullOutfit && previous.item || needsOutfit.test(text) && !(item && owned)
    ? 'new' : owned ? 'owned' : undefined;
  if (outfit) {
    if (facts.outfit === 'owned' && outfit === 'new') {
      delete facts.minimum;
      delete facts.maximum;
      delete facts.total;
    }
    facts.outfit = outfit;
  }

  const open = openSurf.test(text);
  const sheltered = shelteredSurf.test(text);
  const bankWater = /\b(?:rocky|rocks|gravel)\b/i.test(text) ? 'rocky'
    : /\baround grass\b/i.test(text) ? 'grass' : /\bcreek\b/i.test(text) ? 'creek' : /\bopen water\b/i.test(text) ? 'open' : undefined;
  const water = facts.setting === 'bank' ? bankWater : open && sheltered ? null : open ? 'open' : sheltered ? 'sheltered' : undefined;
  if (water !== undefined) {
    if (facts.item && facts.water !== undefined && water !== facts.water) delete facts.total;
    facts.water = water;
  }

  const range = rating.exec(text);
  const weight = rigTotal.exec(text) ?? (facts.item && awaitingDetails ? shortWeight.exec(text) : null);
  const bounds = range?.slice(1).map(ounces);
  if (bounds?.every(Number.isFinite) && bounds[1] >= bounds[0] && bounds[1] > 0) {
    [facts.minimum, facts.maximum] = bounds;
  }
  const total = weight ? ounces(weight[1]) : undefined;
  if (Number.isFinite(total) && total > 0) facts.total = total;
  const size = facts.item === 'hook' && (hookSize.exec(text)?.[1] ?? (awaitingDetails ? shortHookSize.exec(text)?.[1] : undefined));
  if (size) facts.hookSize = size;
  const checkingFit = facts.item && fitQuestion.test(text);
  if (checkingFit && (facts.item === 'lure' || /\b(?:rod|rig|cast)\b/i.test(text))) facts.fit = true;
  const componentDetails = facts.item && (size || checkingFit || range || weight || budget !== undefined);

  const asksRecommendation = Boolean(item || fullOutfit || recommendation.test(text));
  const statedTarget = targets.length > 0 && targetStatement.test(text);
  const consultation = fresh || Boolean(statedSetting || item || fullOutfit && previous.item || componentDetails || components.length > 1)
    || (awaitingDetails && (targets.length > 0 || outfit || range || weight || water !== undefined || budget !== undefined))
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
  const { budget, setting, target, species, outfit, water, item, minimum, maximum, total } = facts;
  const terms = [
    setting && setting + ' fishing',
    target && 'target ' + (species ?? target),
    outfit === 'owned' ? 'already owns a rod and reel' : outfit === 'new' && !item ? 'needs a full outfit' : null,
    water && 'water conditions ' + water,
    item && 'shopping for ' + item,
    budget !== undefined && 'budget $' + (budget / 100).toFixed(2),
    item && minimum !== undefined && 'rod range ' + minimum + '–' + maximum + ' oz',
    item && total !== undefined && 'loaded weight ' + total + ' oz',
  ].filter(Boolean);
  return terms.length ? 'Shopper facts: ' + terms.join('; ') + '.' : '';
}

const componentOffers = {
  pondBass: { sku: 'LC-PLAS-15', specs: ['Use', 'Rig'], package: true },
  rockyBass: { sku: 'LC-JIG-13', specs: ['Use', 'Weight'] },
  openBass: { sku: 'LC-LURE-14', specs: ['Use', 'Weight'] },
  pierHooks: { sku: 'LC-RIG-02', specs: ['Use', 'Hooks', 'Sinkers', 'Swivels'], playbook: true },
  bankLine: { sku: 'LC-MONO-10', specs: ['Use', 'Strength'] },
  pierLine: { sku: 'LC-LINE-20', specs: ['Use', 'Strength'] },
  bankRod: { sku: 'LC-ROD-70', specs: ['Line rating', 'Lure rating'] },
};

function componentOffer({ item, setting, target, water }) {
  if (item === 'lure' && setting === 'bank' && target === 'bass') {
    if (water === 'rocky') return componentOffers.rockyBass;
    if (water === 'open') return componentOffers.openBass;
    if (water !== 'creek') return componentOffers.pondBass;
  }
  if (item === 'hook' && setting === 'pier' && target === 'bottom fish') return componentOffers.pierHooks;
  if (item === 'line' && setting === 'bank' && (!target || target === 'bass') && water !== 'creek') return componentOffers.bankLine;
  if (item === 'line' && setting === 'pier') return componentOffers.pierLine;
  if (item === 'rod' && setting === 'bank' && (!target || target === 'bass') && water !== 'creek') return componentOffers.bankRod;
}

function planComponent(facts, steps) {
  const { item, setting, target, water, budget, minimum, maximum, total } = facts;
  const componentName = item === 'pliers' ? 'pair of pliers' : item;
  const noComponent = 'I couldn’t verify a ' + componentName + ' for those conditions in the sample catalog.';
  const clarify = question => steps >= 2
    ? { reply: 'I don’t have enough detail to verify a ' + componentName + ' for that setup.' }
    : { reply: question, pending: { id: setting, steps: steps + 1, facts } };
  if (!setting) return clarify('Where will you fish: from the bank, a pier, or the surf?');
  if (!target && (setting === 'bank' && item === 'lure' || setting === 'pier' && item === 'hook')) {
    return clarify('What fish are you targeting from the ' + setting + '?');
  }
  const offer = componentOffer(facts);
  if (!offer) {
    if (setting === 'surf' && item === 'lure' && water === 'open') {
      return { reply: 'I couldn’t find a verified lure for open-beach surf fishing in the sample catalog. If you’re open to a bait rig, tell me what you’re targeting.' };
    }
    return { reply: noComponent };
  }
  const product = productBySku.get(offer.sku);
  if (budget !== undefined && product.price > budget) {
    return { reply: 'I couldn’t match a ' + componentName + ' for those conditions within your budget.' };
  }
  let fitNote;
  if (offer.playbook && facts.hookSize && facts.hookSize !== '2/0') return { reply: noComponent };
  if (item === 'lure' && (facts.fit || minimum !== undefined)) {
    if (minimum === undefined) return clarify('What lure-weight range is marked on your rod?');
    const weightSpec = product.specs.find(([name]) => name === 'Weight')?.[1];
    const weightMatch = weightSpec && publishedWeight.exec(weightSpec);
    const weight = weightMatch ? ounces(weightMatch[1]) : total;
    if (weight === undefined) return clarify('What does the assembled lure weigh with its hook or jig head?');
    if (weight < minimum || weight > maximum) return { reply: 'That lure weight is outside your rod’s stated range.' };
    fitNote = weightMatch ? 'The published lure weight falls within your rod’s stated range.'
      : 'At the assembled weight you gave, it falls within your rod’s stated range.';
  }
  if (offer.playbook && (facts.fit || minimum !== undefined || total !== undefined)) {
    if (minimum === undefined && total === undefined) return clarify(weightQuestion);
    if (minimum === undefined) return clarify('What casting-weight range is marked on your rod?');
    if (total === undefined) return clarify('What does the whole rig weigh with the bait and sinker you plan to cast?');
    if (total < minimum || total > maximum) return { reply: 'That total casting weight is outside your rod’s stated range.' };
    fitNote = 'The weight you gave is within your rod’s stated range. Check the total again with the bait and sinker you’ll actually cast.';
  }
  const document = offer.playbook ? { key: 'pier-fishing.md', title: profiles.pier.title } : undefined;
  const askHookSize = offer.playbook && !facts.hookSize;
  const pending = askHookSize ? { steps: Math.min(2, steps + 1) } : undefined;
  return { product, component: { offer, fitNote, askHookSize }, document, pending };
}

const pierPlaybookAdvice = 'A shopper who already has a saltwater rod and reel can use the Pier Terminal Tackle Set (LC-RIG-02) if the rod is rated to cast the rig’s total weight and the included hook size suits the target.';
const normalizeEvidence = text => text.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();

export function componentReply({ product, component, document: playbook }, evidence, manifest) {
  const verified = verifiedProductPrice(product, evidence, manifest);
  if (!verified) return;
  const { price, document } = verified;
  const excerpts = evidence.filter(entry => entry.key === document.key).map(entry => normalizeEvidence(entry.text));
  const details = product.specs.filter(([name]) => component.offer.specs.includes(name));
  if (component.offer.package) details.push(['In the pack', product.includes]);
  if (!details.every(([, value]) => excerpts.some(text => text.includes(normalizeEvidence(value))))) return;

  const sources = [{ key: document.key, title: document.title, url: document.path }];
  const lines = [product.name + ' costs ' + price + '.', ...details.map(([name, value]) => name + ': ' + value)];
  if (component.offer.playbook) {
    if (evidence.some(entry => entry.key === playbook.key && normalizeEvidence(entry.text).includes(normalizeEvidence(pierPlaybookAdvice)))) {
      sources.push({ key: playbook.key, title: playbook.title });
    }
    lines.push('This is a bundle. Check that size 2/0 suits your bait and target.');
    if (component.askHookSize) lines.push('What hook size do you use with your bait?');
  }
  if (component.fitNote) lines.push(component.fitNote);
  return { status: 'answered', reply: lines.join('\n'), sources };
}

export function planPurchase(facts, steps = 0) {
  const id = facts.setting;
  const profile = profiles[id];
  if (facts.item) return planComponent(facts, steps);
  if (!profile) return { reply: 'Where will you fish: from the bank, a pier, or the surf?', pending: { id, steps, facts } };
  const choice = profile.choose(facts);
  if (choice?.reply) return choice;
  if (choice?.sku) {
    const product = productBySku.get(choice.sku);
    if (facts.budget !== undefined && product.price > facts.budget) return { reply: noMatch };
    return { product, document: { key: id + '-fishing.md', title: profile.title } };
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
