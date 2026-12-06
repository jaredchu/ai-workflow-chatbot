import { productBySku } from '../public/store/catalog.mjs';
import { verifiedProductPrice } from './store.mjs';
import { clearFitWeights, ounceRange, ounces as decimalMeasure, publishedOunces, readWeights, withinWeightRange } from './shopping-weights.mjs';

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
const lineMaterial = 'braid(?:ed)?|nylon|fluorocarbon|mono(?:filament)?';
const componentNames = '(?:jig heads?|rod sleeves?|lures?|spinners?|lines?|' + lineMaterial
  + '|hooks?|reels?|rods?|pliers|leaders?|sinkers?|nets?|rigs?)';
const lineProperties = lineMaterial + '|clear';
const lineProperty = new RegExp('^(?:' + lineProperties + ')$');
const joinedLineProperties = String.raw`(?:${lineProperties})(?:(?:\s+and\s+|,\s*(?:and\s+)?)(?:${lineProperties}))+`;
const lineModifiers = joinedLineProperties + '|fishing|freshwater|saltwater|pier|surf|spinning|' + lineProperties;
const ratingNumber = String.raw`\d+(?:\.\d+)?`;
const poundRating = String.raw`${ratingNumber}(?:\s*(?:or|to|[-–—])\s*${ratingNumber})?(?:[- ]?lbs?|[- ]pounds?)(?:[- ]test)?`;
const linePrefix = String.raw`(?:(?:${lineModifiers}|${poundRating})\s+)*`;
const lineColorSuffix = String.raw`(?:\s+in\s+clear)?`;
const lineDescription = new RegExp(String.raw`\b(${linePrefix}lines?${lineColorSuffix})\b`, 'gi');
const lineMaterialPhrase = String.raw`${linePrefix}(?:${joinedLineProperties}|${lineProperties})${lineColorSuffix}`;
const lineMaterialDescription = new RegExp(String.raw`\b(${lineMaterialPhrase})\b`, 'gi');
const materialOnly = new RegExp('^' + lineMaterialPhrase + '$', 'i');
const politeEnding = String.raw`(?:,?\s+(?:please|thanks|thank you|instead))?`;
const lineMaterialSupplement = new RegExp(
  String.raw`(?:^|[,;]\s*|[.!?]\s+)(?:actually[,\s]+)?(?:i (?:want|need|prefer)\s+)?(${lineMaterialPhrase})\b(?=${politeEnding}\s*(?:[,;.!?]|$))`, 'gi',
);
const lineRequirement = new RegExp(String.raw`\b(?:it|(?:the )?(?:line|leader)) (?:must|should|needs to|has to) be (?:${poundRating}\s+)?((?:${lineProperties})(?:(?:\s+|,\s*)(?:and\s+)?(?:${lineProperties}))*)\b`, 'gi');
const relaxedLineRequirements = /\bany (?:line )?(material|colou?r)(?: and (?:any )?(material|colou?r))? (?:is|are) (?:fine|okay|ok)\b/i;
const componentQualifiers = '(?:(?:a|an|some|the|bait|' + lineModifiers
  + '|soft plastic|circle|pyramid|shock|standalone|replacement|pre[- ]tied|single[- ]drop|landing|drop|' + poundRating
  + '|\\d+(?:/\\d+|\\.\\d+)? ?oz|(?:size )?#?\\d{1,2}(?:/0)?) )*';
const componentTerm = componentQualifiers + componentNames + lineColorSuffix;
const componentList = '(' + componentTerm + '(?: (?:or|and) ' + componentTerm + ')*)';
const componentNoun = new RegExp('\\b' + componentQualifiers + '(' + componentNames + ')' + lineColorSuffix + '\\b', 'gi');
const componentRequest = new RegExp(
  '\\b(?:(?:recommend|pick|choose|buy|need|want|looking for) ' + componentList
  + '|(?:which|what) ' + componentList + ' (?:should|would|will|can|do|fits?|for)\\b'
  + "|what(?:['’]s| is) (?:a )?good " + componentList
  + '|(?:just|only) ' + componentList
  + '|^(?:(?:what|how) about )?' + componentList + ' for\\b)\\b', 'gi',
);
const componentFollowUp = new RegExp('^(?:(?:actually|instead),?\\s+)?(?:(?:what|how) about |and )?' + componentList
  + politeEnding + '[.!?]*$', 'i');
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

const itemAliases = { spinner: 'lure', mono: 'line', monofilament: 'line', braid: 'line', braided: 'line', fluorocarbon: 'line', nylon: 'line' };

function componentRequests(text, hasContext) {
  const phrases = [...text.matchAll(componentRequest)].map(match => match.slice(1).find(Boolean));
  const followUp = hasContext && componentFollowUp.exec(text)?.[1];
  if (followUp) phrases.push(followUp);
  const nouns = phrases.flatMap(phrase => [...phrase.toLowerCase().matchAll(componentNoun)].map(match => match[1]));
  const items = nouns.map(word => word === 'pliers' ? word : word.replace(/s$/, ''));
  return { phrases, components: [...new Set(items.map(item => itemAliases[item] ?? item))] };
}

function wantedBudget(text, awaitingDetails) {
  const number = String.raw`(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?(?!\w|[.,]\d)`;
  const sharedDollar = String.raw`(?<=\bbetween\s+\$\s*${number}\s*)`;
  const connector = String.raw`[-–—]|\b(?:up\s+to|to|through)\b|\band(?=\s*(?:\$|${number}\s+dollars?\b))|${sharedDollar}\band\b`;
  const amounts = new RegExp(String.raw`(?:(\$)\s*|(?<![\w.,$]))(${number})(?:\s*(?:${connector})\s*(\$)?\s*(${number}))?`, 'gi');
  const limitBefore = /\b(?:(?:budget|limit|cap|(?:max|maximum)(?: budget| price)?|top price)(?: range)?(?:\s+(?:of|is|to))?(?:\s+now)?|under|below|less than|up to|spend|at most|no more than)(?:\s+(?:between|from|around|about))?\s*[:=]?\s*$/i;
  const limitAfter = /^\s*(?:dollars?\s+)?(?:(?:is|would be)\s+(?:(?:my|our|the)\s+)?(?:budget|limit|cap|max(?:imum)?)|max(?:imum)?|budget|limit|or less|to spend)\b/i;
  const floorBefore = /\b(?:(?:no|not) (?:less than|under|below)|at least|min(?:imum)?(?: budget)? (?:is|of|to)(?:\s+now)?)\s*$/i;
  const exclusiveFloorBefore = /\b(?:more than|over|above)\s*$/i;
  const upperComparison = '(?:more than|over|above)';
  const currencyModifier = '(?:\\s+(?:a|one)\\s+(?:penny|cent|dollar))?';
  const spendingVerb = '(?:spend|pay|afford|have(?:\\s+a\\s+budget)?|go|cost)';
  const negatedSpending = String.raw`(?:don['’]t|do not|can['’]t|cannot|won['’]t|will not|wouldn['’]t|would not|(?:would|i['’]d|we['’]d) rather not|prefer not to)\b[^.!?;,$]{0,64}\b(?:${spendingVerb}${currencyModifier}\s+${upperComparison}|exceed)`;
  const noSpending = String.raw`not\s+(?:(?:spending|paying|going)${currencyModifier}\s+${upperComparison}|(?:going|willing|planning)\s+to\s+${spendingVerb}${currencyModifier}\s+${upperComparison})`;
  const negatedCapBefore = new RegExp(String.raw`\b(?:(?:no|not|nothing)${currencyModifier}\s+${upperComparison}|${negatedSpending}|${noSpending})\s*$`, 'i');
  const floorAfter = /^\s*(?:dollars?\s+)?(?:or (?:more|higher|above)\b|and up\b|minimum\b|\+(?=\s|[,;.!?]|$))/i;
  const removeMinimum = /(?:^|[.!?;]\s*)(?:actually,?\s+)?(?:no minimum|i (?:don['’]t|do not) have a minimum)(?=\s*(?:[.!?;,]|$))/i.test(text);
  let budget;
  let floor;
  for (const match of text.matchAll(amounts)) {
    const [, dollar, first, upperDollar, last] = match;
    const before = text.slice(0, match.index);
    const after = text.slice(match.index + match[0].length);
    const hasCurrency = dollar || upperDollar || /^\s*dollars?\b/i.test(after);
    const endpoints = [first, last ?? first].map(value => Math.round(Number(value.replaceAll(',', '')) * 100));
    const cents = Math.max(...endpoints);
    if (!Number.isSafeInteger(cents)) continue;
    const negatedCap = negatedCapBefore.test(before);
    const exclusiveMinimum = !negatedCap && exclusiveFloorBefore.test(before);
    if (hasCurrency && (floorBefore.test(before) || floorAfter.test(after) || exclusiveMinimum)) {
      floor = { minimum: cents, minimumExclusive: exclusiveMinimum };
      continue;
    }
    const clauseStart = !before.trim() || /[.!?;,\n]\s*$/.test(before);
    const currencyCue = hasCurrency && (/\b(?:about|around)\s*$/i.test(before)
      || last !== undefined && (clauseStart || /\b(?:between|from|for|(?:i|we) have)\s*$/i.test(before)));
    const labeled = limitAfter.test(after) || (negatedCap || limitBefore.test(before))
      && (hasCurrency || /^\s*(?:(?:for|on|with)\b|[.,!?;]|$)/i.test(after));
    const shortAnswer = awaitingDetails && hasCurrency && (!before.trim()
      || clauseStart && /^\s*(?:[.!?;,\n]|$|please\b|if possible\b)/i.test(after));
    if (!labeled && !currencyCue && !shortAnswer) continue;
    budget = { cents,
      replaceMinimum: /\b(?:my|our|the) budget (?:is now|will now be)\s*$/i.test(before),
      adjustCap: /\b(?:raise|lower|increase|decrease|change|set)\s+(?:(?:my|our|the)\s+)?(?:max(?:imum)?|cap|limit)\s+to\s*$/i.test(before),
      exclusive: /\b(?:under|below|less than)\s*(?:(?:about|around)\s+)?[:=]?\s*$/i.test(before) };
    if (last !== undefined) floor = { minimum: Math.min(...endpoints), minimumExclusive: false };
  }
  return floor || removeMinimum ? { ...budget, ...floor, removeMinimum } : budget;
}

const spendingLimitQuestion = 'What’s the most you want to spend?';

function purchasePriceLimit({ budget, budgetExclusive }) {
  return Number.isFinite(budget) ? budget - (budgetExclusive ? 1 : 0) : undefined;
}

function purchasePriceFloor({ budgetMinimum, budgetMinimumExclusive }) {
  return Number.isFinite(budgetMinimum) ? budgetMinimum + (budgetMinimumExclusive ? 1 : 0) : undefined;
}

export function withinPurchaseBudget(price, facts) {
  const limit = purchasePriceLimit(facts);
  const floor = purchasePriceFloor(facts);
  return (limit === undefined || price <= limit) && (floor === undefined || price >= floor);
}

export function purchaseBudgetQuestion(facts) {
  if (facts.budget === null) return spendingLimitQuestion;
  const limit = purchasePriceLimit(facts);
  if (limit !== undefined && purchasePriceFloor(facts) > limit) {
    return 'Your minimum is above your spending cap. What budget range should I use?';
  }
}

function rememberBudget(facts, budget) {
  if (!budget) return;
  const floor = purchasePriceFloor(facts);
  const incomingCap = budget.cents === undefined ? undefined : budget.cents - (budget.exclusive ? 1 : 0);
  const replacesConflictingRange = !budget.adjustCap && floor > purchasePriceLimit(facts) && floor > incomingCap;
  if (budget.minimum !== undefined) {
    facts.budgetMinimum = budget.minimum;
    if (budget.minimumExclusive) facts.budgetMinimumExclusive = true;
    else delete facts.budgetMinimumExclusive;
    if (facts.budget === undefined) facts.budget = null;
  } else if (budget.removeMinimum || budget.replaceMinimum || replacesConflictingRange) {
    delete facts.budgetMinimum;
    delete facts.budgetMinimumExclusive;
    if (facts.budget === null) delete facts.budget;
  }
  if (budget.cents !== undefined) {
    facts.budget = budget.cents;
    if (budget.exclusive) facts.budgetExclusive = true;
    else delete facts.budgetExclusive;
  }
}

const poundUnit = String.raw`\s*-?\s*(?:lbs?|pounds?)\b`;
const weightConnector = String.raw`\s*(?:or|and|to|[-–—])\s*`;
const poundMeasurements = new RegExp(
  String.raw`\b(?<first>${ratingNumber})(?:${poundUnit}${weightConnector}(?<last>${ratingNumber})(?:${poundUnit})?(?!\w|\.\d|\s*(?:ft|feet|oz|ounces?)\b)|${weightConnector}(?<shared>${ratingNumber})${poundUnit}|${poundUnit})`, 'gi');
const fishSubject = 'fish|(?:large|small)mouth(?: bass)?|bass|panfish|bluegill|crappie|trout|whiting|flounder|(?:small )?drum';
const fishWeightSubject = String.raw`(?:${fishSubject})(?:['’]s)?`;
const openEndedLimit = 'over|more than|heavier than|higher than|greater than|longer than|deeper than|at least|above';
const measurementModifier = 'about|around|roughly|approximately|up to|at most|under|less than|no more than|between|from|' + openEndedLimit;
const lowerBoundSymbol = '>=?|≥';
const measurementQualifier = String.raw`(?:(?:${measurementModifier})\s+|(?:${lowerBoundSymbol})\s*)?`;
const weightModal = '(?:can|could|may|might)';
const weighVerb = 'weighs?|weighing|(?:will|would|' + weightModal + ') weigh';
const fishBeforeWeight = new RegExp(String.raw`\b${fishWeightSubject}(?:\s+(?:that )?(?:${weighVerb}|weight(?: is| of)?|is|are|${weightModal} be))?\s+${measurementQualifier}$`, 'i');
const openEndedTail = String.raw`(?:or|and|but)\s+(?:(?:it|they)\s+)?(?:(?:possibly|potentially|maybe|perhaps)\s+)?(?:${weightModal}\s+be\s+)?(?:even\s+)?(?:more|over|above|heavier|higher|greater|longer|deeper|up)\b`;
const fishAfterWeight = new RegExp(String.raw`^\s*-?\s*(?:${openEndedTail}\s+)?(?:${fishSubject})\b`, 'i');
const ratingSubjects = { line: 'lines?|' + lineMaterial, leader: '(?:shock\\s+)?leaders?' };
const ratingPatterns = Object.fromEntries(Object.entries(ratingSubjects).map(([item, subject]) => [item, {
  before: new RegExp(String.raw`\b(?:(?:${subject})\s+(?:rated(?:\s+(?:at|for))?|(?:strength|rating|test)(?:\s+(?:of|is))?)|(?:breaking strength|pound test)(?:\s+(?:of|is))?)\s*[:=]?\s*$`, 'i'),
  after: new RegExp(String.raw`^\s*-?\s*(?:(?:${lineModifiers})\s+)*(?:${subject}|test|breaking strength)\b`, 'i'),
}]));
const pronounBeforeWeight = new RegExp(String.raw`\b(?:it['’]s|they['’]re|(?:it|they)\s+(?:${weighVerb}|is|are|${weightModal} be)|(?:its|their) weight is)\s+${measurementQualifier}$`, 'i');
const shortFishBeforeWeight = new RegExp(String.raw`^\s*(?:actually[,\s]+)?${measurementQualifier}$`, 'i');
const fishWeightMention = new RegExp(String.raw`\b${fishWeightSubject}(?:\s+that)?\s+(?:(?:${weighVerb}|weight)\b|(?:is|are)\s+(?:(?:${measurementModifier})\b|${lowerBoundSymbol}))`, 'i');
const referencedFishWeight = new RegExp(String.raw`\b(?:(?:it|they)\s+(?:${weighVerb})|(?:its|their) weight\s+is)\b`, 'i');
const unknownFishWeight = new RegExp(
  String.raw`\b(?:(?:${fishSubject}|it|they)\s+(?:${weighVerb})\s+(?:(?:an?|some)\s+)?|(?:${fishWeightSubject}|its|their)\s+(?:whose\s+)?weight\s+is\s+)(?:unknown|unclear)\b`, 'i',
);
const uncertain = String.raw`(?:don['’]t know|do not know|not sure(?:\s+(?:of|about))?)`;
const fishReference = String.raw`(?:(?:the\s+)?(?:(?:other|first|second|larger|smaller)\s+)?(?:${fishSubject})|it|they)`;
const fishWithoutWeight = new RegExp(String.raw`\b${fishReference}\s+(?:of|with|has|have)\s+(?:(?:an?|some)\s+)?(?:unknown|unclear)\s+weight\b`, 'i');
const uncertainFishWeight = new RegExp(
  String.raw`\b${uncertain}\s+(?:(?:what|how much)\s+${fishReference}\s+(?:${weighVerb})|how heavy\s+${fishReference}\s+(?:is|are|${weightModal} be)|${fishReference}['’]s\s+weight)\b`, 'i',
);
const uncertainWeight = new RegExp(String.raw`\b${uncertain}\s+(?:(?:the|its|their)\s+)?weight\b(?:\s+of\s+${fishReference}\b|(?!\s+of\b))`, 'i');
const trailingModifier = new RegExp(String.raw`\b(${measurementModifier})\s*$`, 'i');
const unboundedModifier = new RegExp('^(?:' + openEndedLimit + ')$', 'i');
const unboundedSuffix = new RegExp(String.raw`^\s*,?\s*${openEndedTail}`, 'i');
const unboundedSymbol = new RegExp(String.raw`(?:${lowerBoundSymbol})\s*$`);
const feetUnit = String.raw`\s*-?\s*(?:ft|feet|foot)\b`;
const netWeightUnits = 'lbs?|pounds?|kilograms?|kgs?|grams?|g|ounces?|oz';
const netHeightUnits = 'ft|feet|foot|meters?|metres?|m|centimeters?|centimetres?|cm|yards?|yds?|inch(?:es)?';
const anyNetUnit = netWeightUnits + '|' + netHeightUnits;
const netNumber = String.raw`(?:\d+(?:\.\d+|(?:\s+\d+)?\/\d+)?|\.\d+)`;
const vulgarFractions = { '¼': '1/4', '½': '1/2', '¾': '3/4', '⅐': '1/7', '⅑': '1/9', '⅒': '1/10', '⅓': '1/3',
  '⅔': '2/3', '⅕': '1/5', '⅖': '2/5', '⅗': '3/5', '⅘': '4/5', '⅙': '1/6', '⅚': '5/6', '⅛': '1/8',
  '⅜': '3/8', '⅝': '5/8', '⅞': '7/8' };
const netWeightMeasurements = netMeasurementPattern(netWeightUnits, 'ounces?|oz');
const dropMeasurements = netMeasurementPattern(netHeightUnits, 'inch(?:es)?|in');
const poundReading = new RegExp('^' + poundUnit + '$', 'i');
const footReading = new RegExp('^' + feetUnit + '$', 'i');
const dropSubject = '(?:drop|rail)(?: height)?';
const dropPredicate = 'is|was|will be|measures|of|' + weightModal + ' be';
const dropBeforeHeight = new RegExp(String.raw`\b${dropSubject}\s+(?:${dropPredicate})\s+(?:(?:now|actually)\s+)?${measurementQualifier}$`, 'i');
const currentHeightCue = 'now|instead|actually';
const tideQualifier = String.raw`at\s+(?:low|high)\s+(?:tide|water)`;
const namedTide = String.raw`at\s+(low|high)\s+(?:tide|water)`;
const dropPronoun = String.raw`it(?:\s+is|['’]s)`;
const tideReading = String.raw`(?:(?:(?:the\s+)?${dropSubject}\s+)?(?:${dropPredicate})\s+|${dropPronoun}\s+|there\s+(?:is|was)\s+(?:an?\s+)?)`;
const tideBeforeHeight = new RegExp(String.raw`\b${namedTide},?\s+${tideReading}?(?:(?:${currentHeightCue})\s+)?${measurementQualifier}$`, 'i');
const tideAfterHeight = new RegExp(String.raw`^\s+${namedTide}\b`, 'i');
const referencedDropHeight = new RegExp(String.raw`\b${dropPronoun}\s+(?:(?:${currentHeightCue})\s+)?${measurementQualifier}$`, 'i');
const shortNetSeparator = new RegExp(String.raw`^(?:\s*[,;]\s*|\s+)(?:and\s+)?${measurementQualifier}$`, 'i');
const dropCorrection = new RegExp(String.raw`^\s*(?:${tideQualifier}\s*)?[,;.]?\s*(?:(?:but|and)\s+)?(?:${tideQualifier},?\s+)?(?:(?:${currentHeightCue})\s+)?(?:(?:(?:(?:it|(?:the\s+)?${dropSubject})\s+)?(?:${dropPredicate})|it['’]s)\s+)?(?:(?:${currentHeightCue})\s+)?${measurementQualifier}$`, 'i');
const dropAfterHeight = new RegExp(String.raw`^\s+(?:${openEndedTail}\s+)?(?:of )?(?:drop|above (?:the )?water)\b`, 'i');
const unknownDrop = new RegExp(
  String.raw`\b(?:${dropSubject}\s+is\s+(?:unknown|unclear)|${uncertain}\s+(?:how\s+(?:high|far|deep)\s+)?(?:the\s+)?${dropSubject})\b`, 'i',
);
const dropMention = new RegExp(String.raw`\b${dropSubject}\s+(?:${dropPredicate}|changed)\b`, 'i');

function hasOpenUpperBound(before, after) {
  return unboundedModifier.test(trailingModifier.exec(before)?.[1] ?? '') || unboundedSymbol.test(before) || unboundedSuffix.test(after);
}

function netMeasurementPattern(units, subunits) {
  const unit = String.raw`\s*-?\s*(?:${units})\b`;
  const subunit = name => String.raw`(?:\s*(?:[,+]\s*|and\s+)?(?<${name}>${netNumber})\s*-?\s*(?:${subunits})\b)?`;
  const lastValue = String.raw`${weightConnector}(?<last>${netNumber})(?:(?<lastUnit>${unit})${subunit('lastSub')})?(?!\w|[./]\d|\s*(?:${anyNetUnit})\b)`;
  return new RegExp(
    String.raw`(?<![\w/.])(?<first>${netNumber})(?:(?<firstUnit>${unit})${subunit('firstSub')}(?:${lastValue})?|${weightConnector}(?<shared>${netNumber})(?<sharedUnit>${unit})${subunit('sharedSub')})`, 'gi',
  );
}

function netUpperBound(match, acceptedUnit, subunitsPerUnit) {
  const { first, last, shared, firstUnit, lastUnit, sharedUnit, firstSub, lastSub, sharedSub } = match.groups;
  const allUnits = [firstUnit, lastUnit, sharedUnit].filter(Boolean);
  if (allUnits.some(unit => !acceptedUnit.test(unit))) return null;
  const initial = decimalMeasure(first) + decimalMeasure(firstSub ?? '0') / subunitsPerUnit;
  const end = decimalMeasure(last ?? shared ?? first) + decimalMeasure(lastSub ?? sharedSub ?? '0') / subunitsPerUnit;
  const upper = Math.max(initial, end);
  return Number.isFinite(upper) ? upper : null;
}

function shortNetReadings(text) {
  const readings = [
    ...[...text.matchAll(dropMeasurements)].map(match => ({ match, key: 'dropHeight', unit: footReading, ratio: 12 })),
    ...[...text.matchAll(netWeightMeasurements)].map(match => ({ match, key: 'fishWeight', unit: poundReading, ratio: 16 })),
  ].sort((a, b) => a.match.index - b.match.index);
  if (!readings.length || readings.length > 2 || readings[0].key === readings[1]?.key) return {};
  let end = 0;
  const result = {};
  for (const { match, key, unit, ratio } of readings) {
    const prefix = text.slice(end, match.index);
    const prefixPattern = end ? shortNetSeparator : shortFishBeforeWeight;
    if (!prefixPattern.test(prefix)) return {};
    end = match.index + match[0].length;
    const after = text.slice(end);
    result[key] = hasOpenUpperBound(prefix, after) ? null : netUpperBound(match, unit, ratio);
    end += unboundedSuffix.exec(after)?.[0].length ?? 0;
  }
  return shortWeightAnswer('', text.slice(end)) ? result : {};
}

function poundMentions(text) {
  return [...text.matchAll(poundMeasurements)].map(match => {
    const { first, last, shared } = match.groups;
    const second = last ?? shared;
    return {
      values: second === undefined ? [Number(first)] : [Number(first), Number(second)],
      before: text.slice(0, match.index),
      after: text.slice(match.index + match[0].length),
    };
  });
}

function shortWeightAnswer(before, after) {
  return /^(?:(?:i (?:want|need|prefer)|please|go with)\s+)?$/i.test(before)
    && /^(?:\s*,?\s*(?:please|thanks|thank you))?[.\s!?]*$/i.test(after);
}

function wantedPoundTest(text, item) {
  const ratings = new Set();
  let unassigned = false;
  const pattern = ratingPatterns[item];
  for (const { before, after, values } of poundMentions(text)) {
    if (fishBeforeWeight.test(before) || fishAfterWeight.test(after)) continue;
    if (pattern.before.test(before) || pattern.after.test(after) || shortWeightAnswer(before, after)) {
      for (const value of values) ratings.add(value);
    } else unassigned = true;
  }
  // Ambiguous measurements require a confirmed rating before a recommendation.
  if (!ratings.size && !unassigned) return;
  return ratings.size === 1 && !unassigned ? ratings.values().next().value : null;
}

function wantedFishWeight(text, netAlreadyDiscussed) {
  if (unknownFishWeight.test(text) || uncertainFishWeight.test(text) || uncertainWeight.test(text)
      || fishWithoutWeight.test(text)) return null;
  let weight;
  for (const match of text.matchAll(netWeightMeasurements)) {
    const before = text.slice(0, match.index);
    const after = text.slice(match.index + match[0].length);
    const shortAnswer = netAlreadyDiscussed && shortWeightAnswer('', after.replace(unboundedSuffix, ''))
      && shortFishBeforeWeight.test(before);
    const namedFish = fishBeforeWeight.test(before) || fishAfterWeight.test(after);
    const referencedFish = netAlreadyDiscussed && pronounBeforeWeight.test(before);
    if (!namedFish && !referencedFish && !shortAnswer) continue;
    const upper = netUpperBound(match, poundReading, 16);
    if (hasOpenUpperBound(before, after) || upper === null) return null;
    weight = Math.max(weight ?? 0, upper);
  }
  if (weight !== undefined) return weight;
  // An unresolved correction must not leave an earlier weight in effect.
  if (fishWeightMention.test(text) || netAlreadyDiscussed && referencedFishWeight.test(text)) return null;
}

function wantedDropHeights(text, activeNet) {
  if (unknownDrop.test(text)) return { unspecified: null };
  const heights = {};
  let previousEnd;
  let previousTide;
  for (const match of text.matchAll(dropMeasurements)) {
    const before = text.slice(0, match.index);
    const end = match.index + match[0].length;
    const after = text.slice(end);
    const gap = previousEnd === undefined ? '' : text.slice(previousEnd, match.index);
    const adjacent = previousEnd !== undefined && dropCorrection.test(gap);
    const beforeTide = tideBeforeHeight.exec(before)?.[1];
    const tide = (tideAfterHeight.exec(after)?.[1] ?? beforeTide)?.toLowerCase() ?? 'unspecified';
    const correction = adjacent && tide === previousTide
      && (/\b(?:but|now|instead|actually)\b/i.test(gap) || /^\s+(?:now|instead)\b/i.test(after));
    const suffix = dropAfterHeight.exec(after)?.[0];
    const referenced = activeNet && referencedDropHeight.test(before);
    if (!correction && !beforeTide && !(adjacent && tide !== 'unspecified') && !dropBeforeHeight.test(before)
        && !referenced && !suffix) continue;
    const upper = hasOpenUpperBound(before, after) ? null : netUpperBound(match, footReading, 12);
    const height = heights[tide];
    heights[tide] = correction || height === undefined ? upper
      : height === null || upper === null ? null : Math.max(height, upper);
    previousEnd = end + (suffix?.length ?? 0);
    previousTide = tide;
  }
  if (previousEnd !== undefined) return heights;
  if (dropMention.test(text)) return { unspecified: null };
}

function rememberDropHeights(facts, heights) {
  const applicable = heights.unspecified === null ? heights : { ...facts.dropTides, ...heights };
  if ('low' in applicable || 'high' in applicable) facts.dropTides = applicable;
  else delete facts.dropTides;
  const values = Object.values(applicable);
  facts.dropHeight = values.includes(null) ? null : Math.max(...values);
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
    setting: /\b(?:pier fishing|saltwater pier|(?:for|from|on|off|at) (?:a |the )?(?:ocean )?pier)\b/i,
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
  const { phrases, components } = fullOutfit ? { phrases: [], components: [] }
    : componentRequests(text, !fresh && (awaitingDetails || Boolean(previous.setting)));
  let item = components.length === 1 ? components[0] : undefined;
  if (!fresh && item === 'line' && previous.item === 'leader' && phrases.every(phrase => materialOnly.test(phrase))) {
    item = 'leader';
  }
  const shortSetting = awaitingDetails || previous.item
    ? /^(?:(?:what|how) about |actually,? )?(bank|pier|surf)(?: instead)?[?.!]*$/i.exec(text)?.[1].toLowerCase() : undefined;
  const settings = shortSetting ? [shortSetting] : Object.keys(profiles).filter(key => profiles[key].setting.test(text));
  const setting = settings[0];
  const budget = wantedBudget(text, awaitingDetails || Boolean(!fresh && previous.item));
  const statedSetting = setting && (shortSetting || item || fullOutfit || intent.test(text) || fishSetting.test(text) || awaitingDetails);
  const switched = statedSetting && previous.setting !== undefined && setting !== previous.setting;
  const useSetting = statedSetting && settings.length === 1;
  const facts = fresh ? {} : switched && useSetting ? { budget: previous.budget,
    ...(previous.budgetExclusive && { budgetExclusive: true }),
    ...(previous.budgetMinimum !== undefined && { budgetMinimum: previous.budgetMinimum }),
    ...(previous.budgetMinimumExclusive && { budgetMinimumExclusive: true }),
    ...(previous.item && { item: previous.item }) } : { ...previous };
  const changedItem = Boolean(!fresh && (item && item !== previous.item || fullOutfit && previous.item));
  if (changedItem) {
    clearFitWeights(facts);
    delete facts.hookSize;
    delete facts.hookOnly;
    delete facts.baitSize;
    delete facts.fit;
    delete facts.species;
    delete facts.lineStrength;
    delete facts.lineDescriptors;
    delete facts.lightInshoreLeader;
    delete facts.dropHeight;
    delete facts.dropTides;
    delete facts.fishWeight;
    delete facts.reelSize;
  }
  if (fullOutfit) delete facts.item;
  if (item) facts.item = item;
  if (useSetting) facts.setting = setting;
  rememberBudget(facts, budget);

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
  const isLineOrLeader = facts.item === 'line' || facts.item === 'leader';
  const lightInshoreLeader = facts.item === 'leader' && /\blight[- ]inshore\b/i.test(text);
  if (lightInshoreLeader) facts.lightInshoreLeader = true;
  const strength = isLineOrLeader ? wantedPoundTest(text, facts.item) : undefined;
  if (strength !== undefined) facts.lineStrength = strength;
  let materialChanged = false;
  if (isLineOrLeader) {
    const requirements = [...text.matchAll(lineRequirement)].map(match => match[1]);
    const descriptions = facts.item === 'line' ? [...text.matchAll(lineDescription)].map(match => match[1]) : [];
    const supplements = [...text.matchAll(lineMaterialSupplement)].map(match => match[1]);
    const materials = [...phrases, ...supplements].flatMap(phrase =>
      [...phrase.matchAll(lineMaterialDescription)].map(match => match[1]));
    const descriptors = [...descriptions, ...materials, ...requirements].join(' ').toLowerCase().split(/[\s,]+/)
      .filter(word => lineProperty.test(word))
      .map(word => ({ mono: 'monofilament', braid: 'braided' })[word] ?? word);
    const relaxed = relaxedLineRequirements.exec(text.toLowerCase())?.slice(1).filter(Boolean);
    materialChanged = descriptors.length > 0 || Boolean(relaxed);
    if (materialChanged) {
      const keepMaterial = !relaxed?.includes('material') && !descriptors.some(word => word !== 'clear');
      const keepColor = !relaxed?.some(type => type !== 'material') && !descriptors.includes('clear');
      const retained = (facts.lineDescriptors ?? []).filter(word => word === 'clear' ? keepColor : keepMaterial);
      facts.lineDescriptors = [...new Set([...retained, ...descriptors])];
    } else if (item) delete facts.lineDescriptors;
  }
  let heights;
  let fish;
  if (facts.item === 'net') {
    const netText = text.replace(/[¼½¾⅐-⅞]/g, fraction => ' ' + vulgarFractions[fraction])
      .replace(/(\d)\s*\/\s*(?=\d)/g, '$1/')
      .replace(/\b(?:a\s+)?half(?:\s+(?:of\s+)?an?)?(?=\s+(?:inch(?:es)?|in|ounces?|oz)\b)/gi, '1/2');
    const activeNet = !fresh && (previous.item === 'net' || awaitingDetails);
    const shortNet = activeNet ? shortNetReadings(netText) : {};
    heights = wantedDropHeights(netText, activeNet);
    if (!heights && shortNet.dropHeight !== undefined) heights = { unspecified: shortNet.dropHeight };
    fish = shortNet.fishWeight === undefined ? wantedFishWeight(netText, activeNet) : shortNet.fishWeight;
    if (heights) rememberDropHeights(facts, heights);
    if (fish !== undefined) facts.fishWeight = fish;
  }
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
  const componentDetails = facts.item && (size || baitSize || checkingFit || hasMeasurement || strength !== undefined
    || materialChanged || lightInshoreLeader || heights || fish !== undefined || reel || flow || budget !== undefined);

  const asksRecommendation = Boolean(item || fullOutfit || recommendation.test(text) || !facts.item && (tier || method || portable));
  const statedTarget = targets.length > 0 && targetStatement.test(text);
  const consultation = fresh || budget?.minimum !== undefined || budget?.removeMinimum || budget?.replaceMinimum
    || budget?.cents !== undefined && Boolean(previous.setting)
    || Boolean(statedSetting || item || fullOutfit && previous.item || componentDetails || components.length > 1)
    || (awaitingDetails && (targets.length > 0 || outfit || hasMeasurement || water !== undefined || budget !== undefined || flow))
    || asksRecommendation && Boolean(facts.setting);
  const factsOnly = !consultation && !asksRecommendation && !text.includes('?')
    && Boolean(budget !== undefined || outfit || statedTarget);
  const applies = consultation || factsOnly || budget !== undefined;
  const ambiguous = settings.length > 1 || targets.length > 1;
  const reset = fresh || Boolean(switched && useSetting) || changedItem;
  if (settings.length > 1) {
    const confirmed = fresh ? {} : { ...previous };
    rememberBudget(confirmed, budget);
    if (fullOutfit) delete confirmed.item;
    if (item) confirmed.item = item;
    return { facts: confirmed, consultation, asksRecommendation, applies, factsOnly, ambiguous, fullOutfit,
      ambiguousItem: components.length > 1, component: Boolean(confirmed.item || components.length), reset: fresh || changedItem };
  }
  return { facts: applies ? facts : previous, consultation, asksRecommendation, applies, factsOnly, ambiguous, fullOutfit,
    ambiguousItem: components.length > 1, component: Boolean(facts.item || components.length), reset };
}

export function purchaseContext(facts) {
  const { budget, budgetExclusive, budgetMinimum, budgetMinimumExclusive, setting, target, species, outfit, water, item, castingRange, lureRange, sinkerRange,
    loadedWeight, lureWeight, sinkerWeight, tier, method, flow, portable } = facts;
  const weightRange = (name, range) => range && name + ' ' + (range.min === undefined ? 'up to ' : range.min + '–') + range.max + ' oz';
  const terms = [
    setting && setting + ' fishing',
    target && 'target ' + (species ?? target),
    outfit === 'owned' ? 'already owns a rod and reel' : outfit === 'new' && !item ? 'needs a full outfit' : null,
    water && 'water conditions ' + water,
    item && 'shopping for ' + item,
    Number.isFinite(budget) && (budgetExclusive ? 'budget below $' : 'budget $') + (budget / 100).toFixed(2),
    Number.isFinite(budgetMinimum) && (budgetMinimumExclusive ? 'minimum spending above $' : 'minimum spending $') + (budgetMinimum / 100).toFixed(2),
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

function lowestFitOffer(fitting) {
  return fitting.reduce((lowest, fit) => !lowest || fit.product.price < lowest.product.price ? fit : lowest, undefined);
}

function bestOutfit(offers, facts, cheapestSkus) {
  const fitting = offers.flatMap(offer => {
    if (offer.fits && !offer.fits(facts)) return [];
    const product = productBySku.get(offer.sku);
    if (!product?.stock || cheapestSkus && !cheapestSkus.has(product.sku)) return [];
    if (facts.loadedWeight !== undefined || facts.lureWeight !== undefined) {
      const lureOutfit = offer.rating === 'Lure rating';
      const weight = lureOutfit ? facts.lureWeight : facts.loadedWeight;
      const spec = product.specs.find(([name]) => name === offer.rating)?.[1];
      const range = spec && ounceRange(spec);
      if (weight === undefined || !range || !withinWeightRange(weight, range)) return [];
    }
    return [{ offer, product }];
  });
  const affordable = fitting.filter(({ product }) => withinPurchaseBudget(product.price, facts));
  if (!affordable.length) {
    return { reply: fitting.length ? noMatch : 'I couldn’t find an outfit in the sample catalog that fits those conditions.' };
  }
  if (cheapestSkus) return lowestFitOffer(affordable);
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
  shockLeader: { sku: 'LC-LEAD-28', specs: ['Use', 'Strength', 'Length', 'Material'], package: true },
  inshoreLeader: { sku: 'LC-LEAD-15', specs: ['Use', 'Strength', 'Length', 'Material'], package: true },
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

function lineOffers({ setting, target, water, lineStrength }, allFits = false) {
  const { bankLine, lightMono, pierLine } = componentOffers;
  if (setting === 'pier') return [pierLine];
  if (setting !== 'bank') return [];
  if (lineStrength !== undefined) {
    if (lineStrength === 4) return [lightMono];
    return lineStrength === 10 ? [bankLine] : [];
  }
  if (target === 'panfish' || target === 'trout') return [lightMono];
  if (target === 'bass') return water === 'creek' ? [] : [bankLine];
  if (target !== undefined) return [];
  if (water === 'creek') return allFits ? [lightMono] : [];
  return allFits ? [bankLine, lightMono] : [bankLine];
}

function componentOffer(facts) {
  const { item, setting, target, water, species, hookSize, hookOnly, baitSize } = facts;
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
  if (item === 'line') return lineOffers(facts)[0];
  if (item === 'rod' && setting === 'bank' && (!target || target === 'bass') && water !== 'creek') return componentOffers.bankRod;
  if (item === 'net' && setting === 'pier') return componentOffers.landingNet;
  if (item === 'rig' && setting === 'surf' && water !== 'sheltered') return componentOffers.surfRig;
  if (item === 'rod' && setting === 'surf' && water !== 'sheltered') return componentOffers.surfRod;
  if (setting === 'pier' || setting === 'surf') {
    if (item === 'leader') {
      return setting === 'pier' && facts.lightInshoreLeader ? componentOffers.inshoreLeader : componentOffers.shockLeader;
    }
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
    if (!product?.stock || !product.sinkerWeights) return [];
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

function planSinkers(facts, clarify, budgetReply, noComponent, cheapestSkus) {
  const { castingRange, loadedWeight, sinkerWeight } = facts;
  if (facts.fit && !castingRange) return clarify('What total casting-weight range is marked on your rod?');
  if (loadedWeight !== undefined && sinkerWeight !== undefined && loadedWeight <= sinkerWeight) {
    return clarify('What does the whole rig weigh, including the sinker, hook, leader and bait?');
  }
  if (castingRange && loadedWeight !== undefined && !withinWeightRange(loadedWeight, castingRange)) {
    return { reply: 'That total casting weight is outside your rod’s stated range.' };
  }
  const fitting = fittingSinkers(facts).filter(({ product }) => !cheapestSkus || cheapestSkus.has(product.sku));
  if (!fitting.length) return { reply: noComponent };
  const affordable = fitting.filter(({ product }) => withinPurchaseBudget(product.price, facts));
  const selected = cheapestSkus ? lowestFitOffer(affordable) : affordable[0];
  if (!selected) return { reply: budgetReply };
  const sizes = selected.sizes.join(', ');
  const fitNote = 'Candidate sinker weights from this pack: ' + sizes
    + ' oz. Weigh the whole rig with bait and hardware before casting.';
  return { product: selected.product, details: { offer: selected.offer, fitNote },
    document: selected.offer.playbook ? { key: 'pier-fishing.md', title: profiles.pier.title } : undefined };
}

function matchesMaterial(product, descriptors = []) {
  const details = [product.includes, ...product.specs.filter(([name]) =>
    ['Color', 'Material', 'Construction'].includes(name)).map(([, value]) => value)].join(' ').toLowerCase().split(/\W+/);
  return descriptors.every(word => details.includes(word));
}

function matchesPoundTest(product, strength) {
  if (strength === undefined) return true;
  const rating = product.specs.find(([name]) => name === 'Strength')?.[1];
  return Number(rating?.match(/^\d+(?:\.\d+)?/)?.[0]) === strength;
}

function fittingLines(facts, cheapestSkus) {
  return lineOffers(facts, true).flatMap(offer => {
    const product = productBySku.get(offer.sku);
    if (!product?.stock || !cheapestSkus.has(product.sku) || !matchesMaterial(product, facts.lineDescriptors)
        || !matchesPoundTest(product, facts.lineStrength)) return [];
    return [{ offer, product }];
  });
}

function planComponent(facts, steps, cheapestSkus) {
  const { item, setting, target, castingRange, lureRange, sinkerRange, loadedWeight, lureWeight } = facts;
  const componentName = item === 'pliers' ? 'pair of pliers' : item;
  const noComponent = 'I couldn’t verify a ' + componentName + ' for those conditions in the sample catalog.';
  const budgetReply = 'I couldn’t match a ' + componentName + ' for those conditions within your budget.';
  const clarify = question => steps >= 2
    ? { reply: 'I don’t have enough detail to verify a ' + componentName + ' for that setup.' }
    : { reply: question, pending: { id: setting, steps: steps + 1, facts } };
  if (!setting) return clarify('Where will you fish: from the bank, a pier, or the surf?');
  const isLineOrLeader = item === 'line' || item === 'leader';
  if (isLineOrLeader && facts.lineStrength === null) return clarify('What pound-test strength do you want for the ' + item + '?');
  if (item === 'line' && setting === 'bank' && target === null) return clarify('What fish are you targeting from the bank?');
  if (!target && (setting === 'bank' && item === 'lure' || setting === 'pier' && item === 'hook' && !facts.hookSize && !facts.hookOnly)) {
    return clarify('What fish are you targeting from the ' + setting + '?');
  }
  if (item === 'sinker' && (setting === 'pier' || setting === 'surf')) {
    return planSinkers(facts, clarify, budgetReply, noComponent, cheapestSkus);
  }
  if (item === 'line' && cheapestSkus) {
    const fitting = fittingLines(facts, cheapestSkus);
    const selected = lowestFitOffer(fitting.filter(({ product }) => withinPurchaseBudget(product.price, facts)));
    return selected ? { product: selected.product } : { reply: fitting.length ? budgetReply : noComponent };
  }
  const offer = componentOffer(facts);
  const product = productBySku.get(offer?.sku);
  if (!product?.stock || cheapestSkus && !cheapestSkus.has(product.sku)
      || offer.hookSize && facts.hookSize && facts.hookSize !== offer.hookSize
      || offer === componentOffers.singleHooks && facts.baitSize === 'large') return { reply: noComponent };
  if (isLineOrLeader && (!matchesMaterial(product, facts.lineDescriptors) || !matchesPoundTest(product, facts.lineStrength))) return { reply: noComponent };
  if (!withinPurchaseBudget(product.price, facts)) {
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
    if (!Number.isFinite(facts.dropHeight) || !Number.isFinite(facts.fishWeight)) {
      return clarify('What’s the drop from the rail to the water at low tide, in feet, and how much could the heaviest fish weigh, in pounds?');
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

export function planPurchase(facts, steps = 0, cheapestSkus) {
  const id = facts.setting;
  const budgetQuestion = purchaseBudgetQuestion(facts);
  if (budgetQuestion) return { reply: budgetQuestion, pending: { id, steps, facts } };
  const profile = profiles[id];
  if (facts.item) return planComponent(facts, steps, cheapestSkus);
  if (!profile) return { reply: 'Where will you fish: from the bank, a pier, or the surf?', pending: { id, steps, facts } };
  const choice = profile.choose(facts);
  if (choice?.reply) return choice;
  const document = { key: id + '-fishing.md', title: profile.title };
  if (choice?.outfits) {
    const selection = bestOutfit(choice.outfits, facts, cheapestSkus);
    if (selection.reply) return selection;
    const { offer, product } = selection;
    return { product, document, ...(offer.specs && { details: { offer: { ...offer, package: true } } }) };
  }
  if (choice?.sku) {
    const product = productBySku.get(choice.sku);
    if (!product?.stock || cheapestSkus && !cheapestSkus.has(product.sku)) {
      return { reply: 'I couldn’t find a matching item in the sample catalog.' };
    }
    if (!withinPurchaseBudget(product.price, facts)) return { reply: noMatch };
    return { product, document };
  }
  if (steps >= 2) return { reply: 'I don’t have enough detail to match a setup from this sample catalog.' };
  return { reply: choice?.question ?? profile.question, pending: { id, steps: steps + 1, facts } };
}

export function cheapestInCurrentSetup(facts, candidates, steps) {
  const type = facts.item ?? (facts.setting && facts.outfit !== 'owned' ? 'outfit' : undefined);
  if (type && candidates.every(product => product.types?.includes(type))) {
    return planPurchase(facts, steps, new Set(candidates.map(product => product.sku)));
  }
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
