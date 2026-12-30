// The only source of prices and order rules. The browser never sets a price.
// Fill in the null IDs from the Lulu and Printful accounts before going live.
const T = 'The Psychological Effects of Music';
const book = (name, extra) => ({ name, cents: 3500, vendor: 'lulu', lulu: { podPackageId: null, interiorUrl: null, coverUrl: null }, ...extra });
const SIZES = ['S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL'];
// printful maps "Color / Size" (or "Size") to a Printful sync_variant_id
const wear = (name, cents, sizes, colors) => ({ name, cents, vendor: 'printful', sizes, colors, printful: {} });

export const STUDENT_MIN = 30;
export const CATALOG = {
  inst: book(`${T} - Instructor's Book for Schools`),
  stud: book(`${T} - Student Book for Schools`, { min: STUDENT_MIN, needs: 'inst' }),
  g14: book(`${T} - 1st-4th Grade - Instructor's Guide`),
  s14: book(`${T} - Student Book 1st-4th Grade`, { min: STUDENT_MIN, needs: 'g14' }),
  iadv: book(`${T} - Instructor's Book Advanced Version`),
  sadv: book(`${T} - Students Advanced`, { min: STUDENT_MIN, needs: 'iadv' }),
  stranger: wear('Stranger SIWM T-Shirt', 2500, SIZES.slice(0, 6), ['Black', 'White']),
  hoodie: wear('SIWM CIRCA Hoodie', 2900, SIZES, ['White', 'Red', 'Royal', 'Heliconia']),
  outta: wear('Straight Outta Theme Classic Tee', 2500, SIZES),
  abra: wear('Abracadabra - As I speak I create', 2900, SIZES, ['Maroon', 'Black', 'Purple', 'Red', 'Orange', 'Irish Green']),
};

export const variant = (l) => [l.color, l.size].filter(Boolean).join(' / ');

export function checkCart(lines) {
  if (!Array.isArray(lines) || !lines.length || lines.length > 100) return 'Your cart is empty.';
  const total = {};
  for (const l of lines) {
    const p = Object.hasOwn(CATALOG, l?.id) ? CATALOG[l.id] : null;
    if (!p) return 'That product is not available.';
    if (!Number.isInteger(l.qty) || l.qty < 1 || l.qty > 999) return 'Please check the quantities.';
    if (p.sizes && !p.sizes.includes(l.size)) return `Choose a size for ${p.name}.`;
    if (p.colors && !p.colors.includes(l.color)) return `Choose a color for ${p.name}.`;
    total[l.id] = (total[l.id] || 0) + l.qty;
  }
  for (const [id, qty] of Object.entries(total)) {
    const p = CATALOG[id];
    if (p.min && qty < p.min) return `${p.name} has a minimum order of ${p.min}.`;
    if (p.needs && !total[p.needs]) return `${p.name} must be ordered with ${CATALOG[p.needs].name}.`;
  }
  return null;
}

// Items that cannot be sent to a printer yet because an ID or file is missing.
export const missingSetup = (lines) => lines.filter((l) => {
  const p = CATALOG[l.id];
  return p.vendor === 'lulu' ? !(p.lulu.podPackageId && p.lulu.interiorUrl && p.lulu.coverUrl) : !p.printful[variant(l)];
}).map((l) => [CATALOG[l.id].name, variant(l)].filter(Boolean).join(', '));
