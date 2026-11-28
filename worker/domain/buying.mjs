import { productBySku } from '../public/store/catalog.mjs';

const freshTargets = [
  [/\b(?:largemouth|smallmouth|bass)\b/i, 'LC-BASS-01'],
  [/\b(?:panfish|bluegill|crappie)\b/i, 'LC-PAN-01'],
  [/\btrout\b/i, 'LC-TROUT-08'],
];
const needsOutfit = /\b(?:start(?:ing)? from scratch|(?:full|whole|complete) (?:saltwater )?(?:setup|outfit|combo)|(?:no |don['’]t have (?:a |any )?)(?:saltwater )?(?:rod|gear|setup|outfit))\b/i;
const ownsOutfit = /\b(?:already (?:own|have)|i (?:own|have|bought)|my existing)\b[^.!?]{0,60}\b(?:rod|reel|outfit|combo)\b/i;
const bottomSpecies = /\b(?:bottom (?:fish(?:ing)?|rig)|whiting|flounder|small drum)\b/i;
const openSurf = /\b(?:open beach|sandy (?:beach|surf)|beach with waves|long(?:er)? casts?|surf zone)\b/i;
const shelteredSurf = /\b(?:sheltered|protected|calm|close in|short casts?|light current)\b/i;
const intent = /\b(?:start(?:er|ing)?|new to|setup|outfit|gear|kit|combo|buy|recommend|what should i get|help me (?:pick|choose))\b/i;
const rating = /\b(\d+(?:\.\d+)?)\s*(?:[-–]|to)\s*(\d+(?:\.\d+)?)\s*(?:oz|ounces?)\b/i;
const rigTotal = /\b(?:total(?:s| is| weight is)?|rig weighs)\s+(\d+(?:\.\d+)?)\s*(?:oz|ounces?)\b/i;
const weightQuestion = 'What casting-weight range is marked on your rod, and what does the entire rig weigh with bait and sinker?';

function wantedBudget(text) {
  const amounts = Array.from(text.matchAll(/\$\s*(\d+(?:\.\d{1,2})?)|\b(?:budget|under|up to|spend|around)\s+(?:is\s+)?(\d+(?:\.\d{1,2})?)(?=\s*(?:dollars?\b|[.,!?;]|$))/gi));
  const latest = amounts.at(-1);
  return latest ? Math.round(Number(latest[1] ?? latest[2]) * 100) : undefined;
}

function outfit(text) {
  if (needsOutfit.test(text)) return 'new';
  if (ownsOutfit.test(text)) return 'owned';
}

function latest(inputs, read) {
  for (const input of inputs.toReversed()) {
    const answer = read(input);
    if (answer !== undefined) return answer;
  }
}

function ownedRig(inputs, pier) {
  const range = latest(inputs, text => rating.exec(text) ?? undefined);
  const weight = latest(inputs, text => rigTotal.exec(text) ?? undefined);
  if (!range || !weight) return { question: weightQuestion };
  const [, minimum, maximum] = range.map(Number);
  const total = Number(weight[1]);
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
    details: /\b(?:open|beach|waves|wind|current|long|sheltered|protected|calm|close)\b/i,
    choose(inputs, gear) {
      if (gear === 'owned') return ownedRig(inputs, false);
      const water = latest(inputs, text => {
        const open = openSurf.test(text);
        const sheltered = shelteredSurf.test(text);
        if (open || sheltered) return open && sheltered ? 'mixed' : open ? 'open' : 'sheltered';
      });
      if (water === 'open') return { sku: 'LC-SURF-09' };
      if (water === 'sheltered') return { sku: 'LC-PIER-02' };
    },
  },
  pier: {
    setting: /\b(?:pier fishing|saltwater pier|(?:from|on|off) (?:a |the )?(?:ocean )?pier)\b/i,
    title: 'Pier Fishing Buying Playbook',
    question: 'What are you targeting from the pier, and do you already have a saltwater rod and reel or need a full setup?',
    details: bottomSpecies,
    choose(inputs, gear) {
      if (!inputs.some(text => bottomSpecies.test(text))) return;
      if (gear === 'new') return { sku: 'LC-PIER-02' };
      if (gear === 'owned') return ownedRig(inputs, true);
      return { question: 'Do you need the whole saltwater outfit, or do you already have a rod and reel?' };
    },
  },
  bank: {
    setting: /\b(?:bank fishing|(?:from|on) (?:a |the )?(?:freshwater )?bank|freshwater shore|(?:pond|lake|creek) bank)\b/i,
    title: 'Bank Fishing Buying Playbook',
    question: 'What are you targeting from the bank, and are you fishing open water, around grass, or along a tight creek?',
    details: /\b(?:bass|panfish|bluegill|crappie|trout|open|grass|creek|water)\b/i,
    choose(inputs, gear) {
      const choices = latest(inputs, text => {
        const matches = freshTargets.filter(([pattern]) => pattern.test(text));
        return matches.length ? matches : undefined;
      });
      if (choices?.length !== 1) return;
      if (gear === 'owned') return { reply: 'Start with the outfit you own and match the line and lure to the ratings printed on your rod.' };
      return { sku: choices[0][1] };
    },
  },
};

// A new setting starts fresh. Unrelated questions go through the normal route.
// Keep at most two intake questions, and apply the latest reply for each detail.
export function buyingAdvice(text, pending) {
  const settings = Object.entries(profiles).filter(([, profile]) => profile.setting.test(text));
  if (settings.length > 1) return;
  const id = settings[0]?.[0] ?? pending?.id;
  if (!id) return;
  const profile = profiles[id];
  const prior = pending?.id === id ? pending.inputs : [];
  const gearAnswer = outfit(text);
  const detail = profile.details.test(text) || gearAnswer || rating.test(text) || rigTotal.test(text) || wantedBudget(text) !== undefined;
  if (prior.length ? !detail : !intent.test(text)) return;
  const inputs = [...prior, text.slice(0, 800)];
  const choice = profile.choose(inputs, latest(inputs, outfit));
  if (choice?.reply) return choice;
  if (choice?.sku) {
    const product = productBySku.get(choice.sku);
    const budget = latest(inputs, wantedBudget);
    if (budget !== undefined && product.price > budget) {
      return { reply: 'I couldn’t match a setup for those conditions within your budget. If you have a rod and reel already, reusing them is worth considering.' };
    }
    return { product, document: { key: id + '-fishing.md', title: profile.title }, context: inputs.join('\n') };
  }
  if (prior.length >= 2) return { reply: 'I don’t have enough detail to match a setup from this sample catalog.' };
  return { reply: choice?.question ?? profile.question, pending: { id, inputs } };
}
