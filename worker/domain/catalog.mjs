// Approved knowledge sources. Each key must equal the AI Search item key (the uploaded
// file name) and the file under worker/public/catalog/. Only these keys can be cited,
// and citations always link to the same-origin path listed here.
export const catalog = Object.freeze([
  { key: 'pond-bass-spinning-kit.md', title: 'Bank Bass Spinning Kit', path: '/catalog/pond-bass-spinning-kit.md' },
  { key: 'pier-saltwater-combo.md', title: 'Pier Saltwater Spinning Combo', path: '/catalog/pier-saltwater-combo.md' },
  { key: 'fishing-line-guide.md', title: 'Fishing Line Guide', path: '/catalog/fishing-line-guide.md' },
  { key: 'hooks-and-terminal-tackle.md', title: 'Hooks and Terminal Tackle', path: '/catalog/hooks-and-terminal-tackle.md' },
  { key: 'budget-panfish-kit.md', title: 'Budget Panfish Starter Kit', path: '/catalog/budget-panfish-kit.md' },
  { key: 'setups-by-price.md', title: 'Setups by Price Range', path: '/catalog/setups-by-price.md' },
].map(entry => Object.freeze(entry)));
