import { moreProducts } from './more-products.mjs';
import { firstBatch } from './first-batch.mjs';
import { secondBatch } from './second-batch.mjs';

export const categories = ['Rods & reels', 'Starter kits', 'Line & tackle', 'Lures', 'Storage', 'Tools'];

export const products = [
  {
    sku: 'LC-BASS-01', types: ['outfit'], slug: 'bank-bass-spinning-kit', name: 'Bank Bass Spinning Kit',
    category: 'Rods & reels', price: 6400, stock: 14, image: 0, badge: 'Best seller',
    summary: 'A balanced freshwater setup for pond edges and bank fishing.',
    description: 'A compact two-piece graphite rod and smooth spinning reel make this an easy first bass setup. It casts light plastics around pond edges and packs down for the walk in.',
    specs: [['Rod', '6 ft 6 in, medium power, fast action, two-piece graphite'], ['Reel', 'Size 2500 spinning reel, 5.2:1 gear ratio'], ['Line rating', '6–12 lb monofilament'], ['Lure rating', '1/8–5/8 oz'], ['Use', 'Ponds, lakes and freshwater bank fishing']],
    includes: 'Rod, spinning reel and 100 yd of 8 lb monofilament.',
    tip: 'Pair it with a light soft-plastic lure and start with a slow retrieve near the edge of the cover.',
  },
  {
    sku: 'LC-PIER-02', types: ['outfit'], slug: 'pier-saltwater-combo', name: 'Pier Saltwater Spinning Combo',
    category: 'Rods & reels', price: 11900, stock: 8, image: 1, badge: 'Saltwater',
    summary: 'An 8-foot setup for casting past pier rails and surf foam.',
    description: 'A long, medium-heavy blank gives you leverage around pier rails. The sealed reel is sized for saltwater pier and jetty fishing for whiting, flounder and small drum.',
    specs: [['Rod', '8 ft, medium-heavy power, moderate-fast action, two-piece'], ['Reel', 'Size 4000 sealed spinning reel, stainless bearings'], ['Line', '150 yd of 20 lb braid with a 3 ft, 30 lb fluorocarbon leader'], ['Sinker rating', '1–3 oz'], ['Use', 'Saltwater piers, jetties and inshore banks']],
    includes: 'Rod, sealed reel, braided line and fluorocarbon leader.',
    tip: 'Rinse the reel and guides with fresh water after every saltwater trip and let them dry before storage.',
  },
  {
    sku: 'LC-PAN-01', types: ['outfit'], slug: 'panfish-starter-kit', name: 'Panfish Starter Kit',
    category: 'Starter kits', price: 4500, stock: 17, image: 2, badge: 'Beginner friendly',
    summary: 'An easy first kit for bluegill, crappie and slow afternoons.',
    description: 'A light-action rod with simple float tackle for bluegill and crappie. The travel-friendly setup is quick to rig and suited to calm freshwater ponds.',
    specs: [['Rod', '5 ft 6 in, light power, two-piece'], ['Reel', 'Size 1000 spinning reel'], ['Line', '4 lb monofilament'], ['Terminal tackle', 'Size 8 hooks and split shot'], ['Use', 'Bluegill and crappie in ponds and protected lakes']],
    includes: 'Rod, spinning reel, line, two floats, hooks, split shot and a pocket tackle box.',
    tip: 'Fish the float near shallow structure and use a small piece of bait on the size 8 hook.',
  },
  {
    sku: 'LC-LINE-20', types: ['line', 'braid'], slug: 'harbor-braid-20lb', name: 'Harbor Braid 20 lb',
    category: 'Line & tackle', price: 1850, stock: 24, image: 3, badge: '',
    summary: 'Low-stretch braid for better feel around deeper structure.',
    description: 'Round four-strand braid that packs tightly onto a spinning spool. Its low stretch helps you feel a sinker on the bottom while fishing from a pier.',
    specs: [['Strength', '20 lb test'], ['Length', '150 yd'], ['Construction', 'Four-strand braided polyethylene'], ['Color', 'Sea green'], ['Use', 'Pier fishing and freshwater cover where abrasion is limited']],
    includes: 'One 150 yd spool.',
    tip: 'Use a fluorocarbon leader around abrasive pier structure. Tie backing onto a smooth spool before adding braid.',
  },
  {
    sku: 'LC-RIG-02', slug: 'pier-terminal-tackle-set', name: 'Pier Terminal Tackle Set',
    types: ['rig', 'hook'],
    category: 'Line & tackle', price: 1250, stock: 20, image: 4, badge: '',
    summary: 'Circle hooks, swivels and sinkers for a simple bottom rig.',
    description: 'A small selection of saltwater terminal tackle for a straightforward bottom rig. Pair the circle hooks with cut bait and adjust sinker weight to the current.',
    specs: [['Hooks', 'Six inline circle hooks, size 2/0'], ['Sinkers', 'Two 1 oz and two 2 oz pyramid sinkers'], ['Swivels', 'Four size 6 barrel swivels'], ['Finish', 'Corrosion-resistant steel hooks'], ['Use', 'Saltwater pier bottom rigs']],
    includes: 'Fourteen pieces in a reusable storage bag.',
    tip: 'Start with 1 oz in mild current and switch to 2 oz if the sinker will not hold the bottom.',
  },
  {
    sku: 'LC-BOX-06', slug: 'cove-pocket-organizer', name: 'Cove Pocket Organizer',
    category: 'Storage', price: 2200, stock: 11, image: 5, badge: '',
    summary: 'A low-profile tackle tray with adjustable compartments.',
    description: 'A rigid, pocket-size organizer for soft plastics, jig heads and spare terminal tackle. Move the dividers around your preferred rigs before heading out.',
    specs: [['Dimensions', '7 × 4 × 1.5 in'], ['Compartments', 'Six adjustable sections'], ['Material', 'Impact-resistant polypropylene'], ['Closure', 'Two snap latches'], ['Use', 'Day-trip tackle storage']],
    includes: 'One tray and four removable dividers. Tackle sold separately.',
    tip: 'Keep soft plastics in their original bags when storing them alongside other materials.',
  },
  ...moreProducts,
  ...firstBatch,
  ...secondBatch,
].map(product => {
  const route = (product.path ?? '').replace(/^\/+|\/+$/g, '') || 'products/' + product.slug;
  return Object.freeze({ ...product, path: '/' + route + '/' });
});

export const productBySku = new Map(products.map(product => [product.sku, product]));
export const priceText = cents => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);

export function productMarkdown(product) {
  return [
    '# ' + product.name,
    '## Overview',
    product.name + ' costs ' + priceText(product.price) + '.',
    product.description,
    product.stock ? 'Availability: In stock.' : 'Availability: Out of stock.',
    '## Specifications',
    ...product.specs.map(([name, value]) => '- ' + name + ': ' + value),
    '## In the package',
    product.includes,
    '## On the water',
    product.tip,
  ].join('\n');
}
