import { productBySku } from '../public/store/catalog.mjs';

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
const componentRequest = /\b(?:recommend|pick|choose|buy|need|looking for) (?:a |an |some |the )?(?:lures?|lines?|hooks?|reels?|rods?|pliers|leaders?)\b/i;
const targetStatement = /\b(?:i(?:['’]m| am) targeting|i fish for|i want to catch)\b/i;
const rating = /\b(\d+(?:\.\d+)?)\s*(?:[-–]|to)\s*(\d+(?:\.\d+)?)\s*(?:oz|ounces?)\b/i;
const rigTotal = /\b(?:total(?:s| is| weight is)?|rig weighs)\s+(\d+(?:\.\d+)?)\s*(?:oz|ounces?)\b/i;
const weightQuestion = 'What casting-weight range is marked on your rod, and what does the entire rig weigh with bait and sinker?';
const noMatch = 'I couldn’t match a setup for those conditions within your budget. If you have a rod and reel already, reusing them is worth considering.';

function wantedBudget(text, awaitingDetails) {
  const amounts = Array.from(text.matchAll(/\b(?:budget(?:\s+(?:of|is|to))?(?:\s+now)?|under|up to|spend|at most|no more than)\s*\$?\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)(?=\s*(?:dollars?\b|[.,](?!\d)|[!?;]|$))/gi));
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
    setting: /\b(?:bank fishing|(?:from|on) (?:a |the )?(?:freshwater )?bank|freshwater shore|(?:pond|lake|creek) bank)\b/i,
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
  const shortSetting = awaitingDetails ? /^(bank|pier|surf)[?.!]*$/i.exec(text)?.[1].toLowerCase() : undefined;
  const settings = shortSetting ? [shortSetting] : Object.keys(profiles).filter(key => profiles[key].setting.test(text));
  const setting = settings[0];
  const budget = wantedBudget(text, awaitingDetails);
  const statedSetting = setting && (intent.test(text) || fishSetting.test(text) || awaitingDetails);
  const switched = statedSetting && previous.setting !== undefined && setting !== previous.setting;
  const useSetting = statedSetting && settings.length === 1;
  const facts = fresh ? {} : switched && useSetting ? { budget: previous.budget } : { ...previous };
  if (useSetting) facts.setting = setting;
  if (budget !== undefined) facts.budget = budget;

  const targets = freshTargets.filter(([, pattern]) => pattern.test(text)).map(([target]) => target);
  if (bottomSpecies.test(text)) targets.push('bottom fish');
  if (targets.length) facts.target = targets.length === 1 ? targets[0] : null;
  const outfit = needsOutfit.test(text) ? 'new' : ownsOutfit.test(text) ? 'owned' : undefined;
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
  const bankWater = /\baround grass\b/i.test(text) ? 'grass' : /\btight creek\b/i.test(text) ? 'creek' : /\bopen water\b/i.test(text) ? 'open' : undefined;
  const water = facts.setting === 'bank' ? bankWater : open && sheltered ? null : open ? 'open' : sheltered ? 'sheltered' : undefined;
  if (water !== undefined) facts.water = water;

  const range = rating.exec(text);
  const weight = rigTotal.exec(text);
  if (range && [range[1], range[2]].map(Number).every(Number.isFinite)) {
    facts.minimum = Number(range[1]);
    facts.maximum = Number(range[2]);
  }
  if (weight && Number.isFinite(Number(weight[1]))) facts.total = Number(weight[1]);

  const asksRecommendation = recommendation.test(text);
  const statedTarget = targets.length > 0 && targetStatement.test(text);
  const consultation = fresh || Boolean(statedSetting)
    || (awaitingDetails && (targets.length > 0 || outfit || range || weight || water !== undefined || budget !== undefined))
    || asksRecommendation && Boolean(facts.setting) && !componentRequest.test(text);
  const factsOnly = !consultation && !asksRecommendation && !text.includes('?')
    && Boolean(budget !== undefined || outfit || statedTarget);
  const applies = consultation || factsOnly || budget !== undefined;
  const ambiguous = settings.length > 1 || targets.length > 1;
  if (settings.length > 1) {
    const confirmed = fresh ? {} : { ...previous };
    if (budget !== undefined) confirmed.budget = budget;
    return { facts: confirmed, consultation, asksRecommendation, applies, factsOnly, ambiguous, reset: fresh };
  }
  return { facts: applies ? facts : previous, consultation, asksRecommendation, applies, factsOnly, ambiguous,
    reset: fresh || Boolean(switched && useSetting) };
}

export function purchaseContext(facts) {
  const { budget, setting, target, outfit, water } = facts;
  const terms = [
    setting && setting + ' fishing',
    target && 'target ' + target,
    outfit === 'owned' ? 'already owns a rod and reel' : outfit === 'new' ? 'needs a full outfit' : null,
    water && 'water conditions ' + water,
    budget !== undefined && 'budget $' + (budget / 100).toFixed(2),
  ].filter(Boolean);
  return terms.length ? 'Shopper facts: ' + terms.join('; ') + '.' : '';
}

export function planPurchase(facts, steps = 0) {
  const id = facts.setting;
  const profile = profiles[id];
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
  if (purchase.ambiguous) {
    return {
      reply: 'Which fishing setting and target should I use for this purchase?',
      pending: { id: facts.setting, steps, facts },
    };
  }
  return planPurchase(facts, steps);
}
