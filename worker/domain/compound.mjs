import {
  catalogDetailProduct, discoverCatalogQuestion, productFollowUp, sentences, shopPageForQuestion,
} from './store.mjs';

const clauseBreak = /\s*[?;\n]+\s*(?:and\s+)?|,\s+and\s+|\s+and\s+(?=(?:what|how|when|where|which|who|why|is|are|do|does|can|could|will|would|tell)\b)/i;
const barePolicy = /\s+(?:and|&)\s+(?:(?:your|the|our)\s+)?((?:shipping|returns?|privacy)(?:\s+polic(?:y|ies))?)[?.!]*$/i;

function shopPart(text, skus) {
  const attribute = productFollowUp(text, skus);
  if (attribute?.product || attribute?.ambiguity) {
    return { text, product: attribute.product, ambiguity: attribute.ambiguity, attribute: attribute.attribute };
  }

  const page = shopPageForQuestion(text);
  if (page) return { text, page };

  const product = catalogDetailProduct(text);
  const match = product ? undefined : discoverCatalogQuestion(text);
  if (match?.kind === 'ambiguous') return { text, ambiguity: match };
  const named = product ?? (match?.kind === 'product' ? match.products[0] : undefined);
  if (named) return { text, product: named };
  if (attribute && match?.kind !== 'category') return { text, attribute: attribute.attribute };
}

export function compoundShopQuestion(text, skus) {
  let clauses = text.split(clauseBreak).map(part => part.trim()).filter(Boolean);
  const trailingPolicy = clauses.length === 1 && barePolicy.exec(text);
  if (trailingPolicy) clauses = [text.slice(0, trailingPolicy.index), trailingPolicy[1]];
  if (clauses.length < 2) return;
  const parts = clauses.map(clause => shopPart(clause, skus)).filter(Boolean);
  const pages = parts.filter(part => part.page).map(part => part.page.slug);
  if (!pages.length || new Set(pages).size !== pages.length) return;
  if (parts.length > 2 && parts.length === clauses.length) return { clarify: true };
  if (parts.length === 2 && clauses.length === 2) return { parts };
}

const namedDestinations = /\b(?:alaska|hawaii|territor(?:y|ies)|international|contiguous)\b/i;
const destinationFollowUp = /^(?:(?:what|how) about|and)\b/i;

export function compoundShippingFollowUp(text, sources) {
  if (sources?.length > 1 && destinationFollowUp.test(text) && namedDestinations.test(text)) {
    return sources.find(source => source.key === 'store-shipping.md')?.key;
  }
}

export function compoundProductDetail(product, text) {
  if (/\b(?:specs|specifications)\b/i.test(text)) {
    return {
      hint: 'Specifications',
      specification(quote, excerpt) {
        const lines = excerpt.split('\n').map(line => line.trim().replace(/^[-*:]\s+/, '')).filter(Boolean);
        for (const [name, value] of product.specs) {
          const formatted = name + ': ' + value;
          if (quote === formatted || quote === name + ' ' + value
              || (quote === value || quote === ': ' + value) && lines.some((line, i) =>
                (line === name || line === name + ':') && lines[i + 1] === value)) return formatted;
        }
      },
    };
  }
  const description = new Set(sentences(product.description));
  return { supports: quote => description.has(quote) };
}

// Match the requested policy detail to an actual sentence, not an overview,
// page title, or a price example from elsewhere on that page.
export function compoundPolicyDetail({ slug }, text) {
  if (slug === 'shipping') {
    const destination = namedDestinations.exec(text)?.[0];
    if (destination || /\b(?:ship(?:ping)?|deliver(?:y)?) (?:to|outside)\b/i.test(text)) {
      return {
        hint: 'Destinations and shipping coverage',
        supports: quote => Boolean(destination) && quote.toLowerCase().includes(destination.toLowerCase())
          && /\b(?:ship\w*|coverage|address\w*)\b/i.test(quote),
      };
    }
    if (/\b(?:orders? placed|order(?:ed|ing)? (?:on|over)|process(?:ed|ing|es)?|weekend orders?)\b/i.test(text)
        && /\b(?:weekends?|saturdays?|sundays?|holidays?)\b/i.test(text)
        && !/\b(?:deliver\w*|arriv\w*|track\w*|express|expedited|overnight)\b/i.test(text)) {
      return {
        hint: 'Processing for orders placed on weekends or holidays',
        supports: quote => /\bprocessing\b.*\bnext business day\b.*\bweekends?\b/i.test(quote),
      };
    }
    if (/\b(?:tracking|track|expedited|overnight|express|international|weekends?|saturdays?|sundays?|holidays?)\b/i.test(text)) {
      return { supports: () => false };
    }
    if (/\b(?:how long|when|delivery times?|processing|days|arrive)\b/i.test(text)) {
      return { hint: 'Delivery times, processing and transit', supports: quote => /\bbusiness days?\b.*\btransit\b/i.test(quote) };
    }
    return { hint: 'Rates, standard shipping costs and free shipping threshold', supports: quote => /\bstandard shipping\b.*\$\d/i.test(quote) };
  }
  if (slug === 'privacy') {
    if (/\bcookies?\b/i.test(text)) return { supports: () => false };
    if (/\b(?:chat|messages?)\b/i.test(text)) {
      return {
        hint: 'Chat conversation expiration and deletion',
        supports: quote => /\bconversation expires \d+ hours?\b/i.test(quote),
      };
    }
    return {
      hint: 'Collected information, payment and shipping details',
      supports: quote => /\bdoes not collect payment or shipping details\b/i.test(quote),
    };
  }
  if (slug === 'contact') {
    return /\b(?:bug|feedback)\b/i.test(text)
      ? { hint: 'Project feedback on GitHub', supports: quote => /\bfeedback\b.*\bGitHub repository\b/i.test(quote) }
      : { hint: 'Getting help, contact options', supports: quote => /\bno customer service team, phone line, email inbox\b/i.test(quote) };
  }
  if (slug === 'about') {
    return /\b(?:hours|based|located|runs|owns)\b/i.test(text)
      ? { supports: () => false }
      : { hint: 'Who we are, shop overview', supports: quote => /\bfictional coastal tackle shop\b/i.test(quote) };
  }
  if (/\bdamaged\b/i.test(text)) return { supports: () => false };
  if (/\b(?:free|fees?|costs?|shipping|exchanges?|warranty)\b/i.test(text)) {
    return {
      hint: 'Return shipping costs, exchanges and warranty claims',
      supports: quote => /\bdoes not cover return shipping costs, exchanges or warranty claims\b/i.test(quote),
    };
  }
  if (/\brefunds?\b|\bhow (?:do i|to) return\b/i.test(text)) {
    return { hint: 'How a return works, request and refund', supports: quote => /\brefund\b.*\boriginal payment method\b/i.test(quote) };
  }
  return { hint: 'Return window, eligible merchandise and packaging', supports: quote => /\breturn\w*\b.*\bwithin \d+ days\b/i.test(quote) };
}
