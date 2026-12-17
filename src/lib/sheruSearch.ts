import { CartItem, Product } from '../types/shop';

export type ChatIntent =
  | 'greeting'
  | 'compare'
  | 'add_to_cart'
  | 'remove_from_cart'
  | 'outfit'
  | 'pairing'
  | 'discount'
  | 'availability'
  | 'more'
  | 'search';

export interface HistoryTurn {
  role: 'user' | 'assistant';
  text: string;
  recommendedProductIds?: string[];
  queryMeta?: {
    intent?: ChatIntent;
    subCategories?: string[];
    colors?: string[];
    budgetMax?: number;
    occasion?: string | null;
    discountOnly?: boolean;
  };
}

export interface CompactCatalogCandidate {
  id: string;
  name: string;
  brand: string;
  category: string;
  subCategory: string;
  price: number;
  originalPrice: number;
  discountPercent: number;
  colors: string[];
  sizes: string[];
  stock: number;
  rating: number;
}

export interface RetrievalResult {
  intent: ChatIntent;
  actionMode:
    | 'default'
    | 'compare'
    | 'outfit'
    | 'cart_confirm'
    | 'cart_remove'
    | 'discount';
  budgetMax?: number;
  outfitComboSummary?: string;
  occasion: string | null;
  subCategories: string[];
  colors: string[];
  requestedSize?: string;
  discountOnly: boolean;
  noExactMatch: boolean;
  targetCartItemId?: string;
  candidates: CompactCatalogCandidate[];
  fallbackSuggestedIds: string[];
}

const SUBCATEGORY_KEYWORDS: Array<{ sub: string; terms: string[] }> = [
  { sub: 'T-shirts', terms: ['t-shirt', 't-shirts', 'tshirt', 'tshirts', 'tee', 'tees', 'crewneck'] },
  { sub: 'Polo shirts', terms: ['polo', 'polos', 'polo t-shirt', 'polo shirt'] },
  { sub: 'Formal shirts', terms: ['formal shirt', 'formal shirts', 'dress shirt', 'office shirt', 'poplin'] },
  { sub: 'Casual shirts', terms: ['casual shirt', 'casual shirts', 'oxford shirt', 'linen shirt', 'flannel', 'shirt', 'shirts', 'kameez'] },
  { sub: 'Hoodies', terms: ['hoodie', 'hoodies', 'pullover'] },
  { sub: 'Sweatshirts', terms: ['sweatshirt', 'sweatshirts', 'crewneck sweatshirt'] },
  { sub: 'Jackets', terms: ['jacket', 'jackets', 'overcoat', 'coat', 'bomber', 'harrington', 'outerwear'] },
  { sub: 'Blazers', terms: ['blazer', 'blazers', 'sport coat'] },
  { sub: 'Suits', terms: ['suit', 'suits', 'tuxedo'] },
  { sub: 'Jeans', terms: ['jeans', 'denim', 'selvedge'] },
  { sub: 'Formal trousers', terms: ['formal trouser', 'formal trousers', 'formal pant', 'dress trouser', 'pleated trouser', 'office trouser'] },
  { sub: 'Casual trousers', terms: ['casual trouser', 'casual trousers', 'chino', 'chinos', 'linen trouser', 'relaxed pant'] },
  { sub: 'Trousers', terms: ['trouser', 'trousers', 'pant', 'pants', 'bottom', 'bottoms'] },
  { sub: 'Shorts', terms: ['short', 'shorts'] },
  { sub: "Traditional men's wear", terms: ['traditional', 'ethnic', 'bandhgala', 'kurta', 'sherwani', 'festive', 'wedding'] },
  { sub: 'Sneakers', terms: ['sneaker', 'sneakers', 'trainer', 'trainers', 'kicks', 'court shoe'] },
  { sub: 'Running shoes', terms: ['running', 'runner', 'jogger', 'joggers', 'marathon'] },
  { sub: 'Formal shoes', terms: ['formal shoe', 'formal shoes', 'oxford', 'oxfords', 'derby', 'brogue', 'monk'] },
  { sub: 'Loafers', terms: ['loafer', 'loafers', 'moccasin', 'slip-on'] },
  { sub: 'Boots', terms: ['boot', 'boots', 'chelsea'] },
  { sub: 'Sandals', terms: ['sandal', 'sandals', 'slide', 'slides', 'slipper', 'chappal'] },
  { sub: 'Watches', terms: ['watch', 'watches', 'chronograph', 'timepiece', 'ghadi'] },
  { sub: 'Sunglasses', terms: ['sunglass', 'sunglasses', 'aviator', 'aviators', 'shades', 'eyewear', 'chashma'] },
  { sub: 'Belts', terms: ['belt', 'belts'] },
  { sub: 'Wallets', terms: ['wallet', 'wallets', 'cardholder', 'batua'] },
  { sub: 'Chains', terms: ['chain', 'chains', 'necklace', 'cuban'] },
  { sub: 'Bracelets', terms: ['bracelet', 'bracelets', 'cuff', 'kada'] },
  { sub: 'Rings', terms: ['ring', 'rings', 'signet'] },
  { sub: 'Caps', terms: ['cap', 'caps', 'hat', 'hats', 'baseball cap'] },
  { sub: 'Backpacks', terms: ['backpack', 'backpacks', 'rucksack'] },
  { sub: 'Laptop bags', terms: ['laptop bag', 'laptop bags', 'briefcase', 'folio'] },
  { sub: 'Sling bags', terms: ['sling', 'sling bag', 'crossbody', 'messenger'] },
  { sub: 'Travel bags', terms: ['travel bag', 'duffle', 'duffel', 'weekender'] },
  { sub: 'Gym bags', terms: ['gym bag', 'gym bags', 'holdall', 'barrel bag'] },
  { sub: 'Perfumes', terms: ['perfume', 'perfumes', 'cologne', 'fragrance', 'oud', 'scent'] },
  { sub: 'Beard care', terms: ['beard', 'beard oil', 'elixir'] },
  { sub: 'Face washes', terms: ['face wash', 'cleanser', 'skincare'] },
];

const BROAD_TERM_MAP: Array<{ subs: string[]; terms: string[] }> = [
  { subs: ['Sneakers', 'Running shoes', 'Formal shoes', 'Loafers', 'Boots', 'Sandals'], terms: ['shoe', 'shoes', 'footwear', 'joota', 'joote', 'jootey'] },
  { subs: ['Formal trousers', 'Casual trousers', 'Trousers', 'Jeans'], terms: ['trousers', 'trouser', 'pants', 'pant', 'bottomwear'] },
  { subs: ['Casual shirts', 'Formal shirts'], terms: ['shirt', 'shirts'] },
  { subs: ['Backpacks', 'Laptop bags', 'Sling bags', 'Travel bags', 'Gym bags'], terms: ['bag', 'bags'] },
  { subs: ['Watches', 'Sunglasses', 'Belts', 'Wallets', 'Chains', 'Bracelets', 'Rings', 'Caps'], terms: ['accessory', 'accessories'] },
  { subs: ['Perfumes', 'Beard care', 'Face washes'], terms: ['grooming'] },
];

const KNOWN_COLORS = [
  'black',
  'charcoal',
  'ivory',
  'cream',
  'sand',
  'olive',
  'navy',
  'espresso',
  'cognac',
  'tan',
  'white',
  'gold',
  'silver',
  'burgundy',
  'slate',
  'brown',
  'grey',
  'gray',
  'blue',
  'green',
  'red',
  'kaala',
  'kala',
  'safed',
  'neela',
];

const COLOR_SYNONYM: Record<string, string[]> = {
  black: ['Black', 'Charcoal'],
  kaala: ['Black', 'Charcoal'],
  kala: ['Black', 'Charcoal'],
  charcoal: ['Charcoal', 'Black'],
  grey: ['Charcoal', 'Slate', 'Silver'],
  gray: ['Charcoal', 'Slate', 'Silver'],
  white: ['White', 'Ivory', 'Cream'],
  safed: ['White', 'Ivory', 'Cream'],
  ivory: ['Ivory', 'Cream', 'White'],
  cream: ['Cream', 'Ivory', 'Sand'],
  brown: ['Espresso', 'Cognac', 'Tan'],
  blue: ['Navy', 'Slate'],
  neela: ['Navy', 'Slate'],
  navy: ['Navy'],
  green: ['Olive'],
  olive: ['Olive'],
  gold: ['Gold'],
  silver: ['Silver'],
  tan: ['Tan', 'Cognac', 'Sand'],
  cognac: ['Cognac', 'Espresso', 'Tan'],
  sand: ['Sand', 'Cream'],
  espresso: ['Espresso', 'Cognac'],
  burgundy: ['Burgundy'],
  slate: ['Slate'],
  red: ['Red', 'Burgundy'],
};

function toCompact(p: Product): CompactCatalogCandidate {
  return {
    id: p.id,
    name: p.name,
    brand: p.brand,
    category: p.category,
    subCategory: p.subCategory,
    price: p.price,
    originalPrice: p.originalPrice,
    discountPercent: p.discountPercent,
    colors: p.colors,
    sizes: p.sizes,
    stock: p.stock,
    rating: p.rating,
  };
}

export function extractBudgetMax(text: string): number | undefined {
  const normalized = text.toLowerCase().replace(/,/g, '');
  const kMatch = normalized.match(
    /(?:under|below|within|less than|upto|up to|max|budget|rs\.?|inr|₹)?\s*(\d+(?:\.\d+)?)\s*k\b/
  );
  if (kMatch) {
    const val = Math.round(parseFloat(kMatch[1]) * 1000);
    if (val >= 200 && val <= 200000) return val;
  }

  const numMatch = normalized.match(
    /(?:under|below|within|less than|upto|up to|max|budget|rs\.?|inr|₹)\s*(\d{3,6})|(\d{3,6})\s*(?:ke andar|tak|mein|under|below|budget|rupees|rs)/
  );
  if (numMatch) {
    const raw = numMatch[1] || numMatch[2];
    const val = parseInt(raw, 10);
    if (val >= 200 && val <= 200000) return val;
  }
  return undefined;
}

function detectRequestedSize(text: string): string | undefined {
  const ukMatch = text.match(/\b(UK\s*(?:6|7|8|9|10|11|12))\b/i);
  if (ukMatch) return ukMatch[1].replace(/\s+/g, ' ').toUpperCase();

  const waistMatch = text.match(/\b(?:size|waist|pant|jeans|trouser)?\s*(28|30|32|34|36|38)\b/i);
  if (waistMatch) return waistMatch[1];

  const letterMatch = text.match(/\b(XS|S|M|L|XL|XXL)\b/i);
  if (letterMatch) {
    const val = letterMatch[1].toUpperCase();
    // Avoid mistaking standalone "s" or "m" in casual English unless preceded by size context
    if (val.length >= 2 || /\bsize\s+(?:S|M|L)\b/i.test(text) || /\bin\s+(?:S|M|L)\b/i.test(text)) {
      return val;
    }
  }
  return undefined;
}

function detectGreeting(text: string): boolean {
  const cleaned = text.toLowerCase().replace(/[^a-z\s]/g, '').trim();
  const greetingPhrases = new Set([
    'hi',
    'hello',
    'hey',
    'hi sheru',
    'hello sheru',
    'hey sheru',
    'hi sheru bhai',
    'hello sheru bhai',
    'hey sheru bhai',
    'namaste',
    'namaste sheru',
    'namaste sheru bhai',
    'good morning',
    'good afternoon',
    'good evening',
    'kya haal hai',
    'kaise ho',
    'who are you',
    'thanks',
    'thank you',
    'shukriya',
  ]);
  if (greetingPhrases.has(cleaned)) return true;
  if (/^(hi|hello|hey|namaste|hii+|helo)\b/.test(cleaned) && cleaned.split(/\s+/).length <= 4) {
    const hasShoppingWord =
      /(shirt|shoe|sneaker|watch|outfit|look|budget|price|under|discount|compare|pant|trouser|bag|jacket|blazer|hoodie|jeans|kurta|offer|sale)/.test(
        cleaned
      );
    return !hasShoppingWord;
  }
  return false;
}

function detectIntent(text: string): ChatIntent {
  const lower = text.toLowerCase();
  if (detectGreeting(text)) return 'greeting';

  if (/\b(remove|delete|drop|hatao|hata|nikal)\b.*\b(cart|bag|basket|item|it|one|this|that)\b|\b(cart|bag)\s+(?:se|from)\s+(?:remove|hatao|nikal)\b/.test(lower)) {
    return 'remove_from_cart';
  }

  if (
    /\b(add|buy|order|put|daal|daalo)\b.*\b(cart|bag|basket)\b|\badd\s+(?:this|that|it|first|second|third|cheaper|cheapest|1st|2nd|3rd|one)\b|\bcart\s+(?:mein|me)\b|\bbag\s+(?:mein|me)\b/.test(
      lower
    )
  ) {
    return 'add_to_cart';
  }

  if (
    /\b(compare|comparison|vs|versus|difference|which is better|better between|cheaper|cheapest|costlier|less expensive|sasta|kaunsa sasta|best value|higher rated)\b/.test(
      lower
    )
  ) {
    return 'compare';
  }

  if (
    /\b(more options|show more|other options|another|different ones|aur dikhao|aur options|else|next options)\b/.test(
      lower
    )
  ) {
    return 'more';
  }

  if (/\b(goes with|pair with|match with|matching|with these|with this|combine|iske saath)\b/.test(lower)) {
    return 'pairing';
  }

  if (/\b(outfit|look|ensemble|complete look|dress me|wear for|pehn|ready for|combo|combination)\b/.test(lower)) {
    return 'outfit';
  }

  if (/\b(available|stock|in stock|sizes?|colours?|colors?|hai kya|milega)\b/.test(lower)) {
    return 'availability';
  }

  if (/\b(discount|discounted|sale|offer|offers|off|deal|deals|clearance|saving)\b/.test(lower)) {
    return 'discount';
  }

  return 'search';
}

function detectOccasion(text: string): string | null {
  const lower = text.toLowerCase();
  if (/\b(office|work|boardroom|corporate|interview|meeting|formal|daftar)\b/.test(lower)) {
    return 'office';
  }
  if (/\b(party|evening|club|date|dinner|night|cocktail)\b/.test(lower)) {
    return 'party';
  }
  if (/\b(wedding|festive|festival|diwali|shaadi|sangeet|traditional|ethnic)\b/.test(lower)) {
    return 'ethnic';
  }
  if (/\b(casual|college|weekend|daily|everyday|chill|street|streetwear)\b/.test(lower)) {
    return 'casual';
  }
  if (/\b(gym|run|running|workout|sport|training|fitness)\b/.test(lower)) {
    return 'gym';
  }
  return null;
}

function detectColors(text: string): string[] {
  const lower = text.toLowerCase();
  const matched = new Set<string>();
  for (const col of KNOWN_COLORS) {
    if (new RegExp(`\\b${col}\\b`).test(lower)) {
      for (const mapped of COLOR_SYNONYM[col] || [col]) {
        matched.add(mapped);
      }
    }
  }
  return Array.from(matched);
}

function detectSubCategories(text: string): string[] {
  const lower = text.toLowerCase();
  const found = new Set<string>();

  for (const entry of SUBCATEGORY_KEYWORDS) {
    for (const term of entry.terms) {
      if (new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(lower)) {
        found.add(entry.sub);
      }
    }
  }

  for (const broad of BROAD_TERM_MAP) {
    for (const term of broad.terms) {
      if (new RegExp(`\\b${term}\\b`).test(lower)) {
        const alreadySpecific = broad.subs.some((s) => found.has(s));
        if (!alreadySpecific) {
          for (const s of broad.subs) found.add(s);
        }
      }
    }
  }

  return Array.from(found);
}

function pickReferencedProduct(
  query: string,
  recentProds: Product[],
  subCategories: string[],
  colors: string[]
): Product[] {
  if (recentProds.length === 0) return [];
  const lower = query.toLowerCase();

  // Check ordinals: first/pehla, second/dusra, third/teesra, last
  if (/\b(first|1st|pehla|pehle)\b/.test(lower) && recentProds[0]) {
    return [recentProds[0]];
  }
  if (/\b(second|2nd|dusra|doosra)\b/.test(lower) && recentProds[1]) {
    return [recentProds[1]];
  }
  if (/\b(third|3rd|teesra)\b/.test(lower) && recentProds[2]) {
    return [recentProds[2]];
  }
  if (/\b(last|aakhri)\b/.test(lower)) {
    return [recentProds[recentProds.length - 1]];
  }

  // Cheaper / cheapest / sasta reference
  if (/\b(cheaper|cheapest|lowest|affordable|sasta)\b/.test(lower)) {
    const sorted = [...recentProds].sort((a, b) => a.price - b.price);
    return [sorted[0]];
  }

  // Expensive / premium / costliest
  if (/\b(expensive|costlier|premium|priciest|mehenga)\b/.test(lower)) {
    const sorted = [...recentProds].sort((a, b) => b.price - a.price);
    return [sorted[0]];
  }

  // Specific subcategory or colour match inside recent items
  let filtered = recentProds;
  if (subCategories.length > 0) {
    const subMatch = filtered.filter((p) => subCategories.includes(p.subCategory));
    if (subMatch.length > 0) filtered = subMatch;
  }
  if (colors.length > 0) {
    const colMatch = filtered.filter((p) => p.colors.some((c) => colors.includes(c)));
    if (colMatch.length > 0) filtered = colMatch;
  }

  return filtered;
}

export function retrieveRelevantProducts(
  query: string,
  history: HistoryTurn[],
  allProducts: Product[],
  options?: {
    activeProduct?: Product | null;
    excludedIds?: string[];
    cartItems?: CartItem[];
  }
): RetrievalResult {
  const inStockProducts = allProducts.filter((p) => p.available && p.stock > 0);
  const pool = inStockProducts.length > 0 ? inStockProducts : allProducts;

  let intent = detectIntent(query);
  let budgetMax = extractBudgetMax(query);
  let colors = detectColors(query);
  let subCategories = detectSubCategories(query);
  let occasion = detectOccasion(query);
  const requestedSize = detectRequestedSize(query);
  let discountOnly = /\b(discount|discounted|sale|offer|offers|off|deal|deals|clearance)\b/i.test(query);

  const lastAssistantWithProducts = [...history]
    .reverse()
    .find((h) => h.role === 'assistant' && h.recommendedProductIds && h.recommendedProductIds.length > 0);
  const lastUserTurnWithMeta = [...history]
    .reverse()
    .find(
      (h) =>
        h.role === 'user' &&
        h.queryMeta &&
        h.queryMeta.intent !== 'more' &&
        h.queryMeta.intent !== 'greeting'
    );

  const excludedSet = new Set<string>(options?.excludedIds || []);

  // 1. Greeting
  if (intent === 'greeting') {
    return {
      intent: 'greeting',
      actionMode: 'default',
      occasion: null,
      subCategories: [],
      colors: [],
      discountOnly: false,
      noExactMatch: false,
      candidates: [],
      fallbackSuggestedIds: [],
    };
  }

  const byId = new Map(pool.map((p) => [p.id, p]));
  const recentProds = (lastAssistantWithProducts?.recommendedProductIds || [])
    .map((id) => byId.get(id))
    .filter((p): p is Product => Boolean(p));

  // 2. Remove-from-cart confirmation flow
  if (intent === 'remove_from_cart' && options?.cartItems && options.cartItems.length > 0) {
    const cartProds = options.cartItems
      .map((ci) => ({ cartItem: ci, product: byId.get(ci.productId) || allProducts.find((p) => p.id === ci.productId) }))
      .filter((entry): entry is { cartItem: CartItem; product: Product } => Boolean(entry.product));

    if (cartProds.length > 0) {
      let targetEntry = cartProds[cartProds.length - 1];
      const lower = query.toLowerCase();
      const matchedByToken = cartProds.find(
        ({ cartItem, product }) =>
          (subCategories.length > 0 && subCategories.includes(product.subCategory)) ||
          (colors.length > 0 && colors.includes(cartItem.color)) ||
          product.name
            .toLowerCase()
            .split(/\s+/)
            .some((w) => w.length >= 4 && lower.includes(w))
      );
      if (matchedByToken) targetEntry = matchedByToken;

      return {
        intent: 'remove_from_cart',
        actionMode: 'cart_remove',
        occasion,
        subCategories,
        colors,
        discountOnly: false,
        noExactMatch: false,
        targetCartItemId: targetEntry.cartItem.id,
        candidates: [toCompact(targetEntry.product)],
        fallbackSuggestedIds: [targetEntry.product.id],
      };
    }
  }

  // 3. Add-to-cart follow-up ("Add that one to cart", "Add the cheaper one", "Add the black sneakers")
  if (intent === 'add_to_cart') {
    let matched = pickReferencedProduct(query, recentProds, subCategories, colors);

    // If user asked for a specific product not in recentProds, search full catalog cleanly
    if (matched.length === 0 && options?.activeProduct) {
      matched = [options.activeProduct];
    }
    if (matched.length === 0 && (subCategories.length > 0 || colors.length > 0)) {
      matched = pool
        .filter((p) => {
          const subOk = subCategories.length === 0 || subCategories.includes(p.subCategory);
          const colOk = colors.length === 0 || p.colors.some((c) => colors.includes(c));
          return subOk && colOk;
        })
        .slice(0, 3);
    }

    if (matched.length > 0) {
      return {
        intent: 'add_to_cart',
        actionMode: 'cart_confirm',
        budgetMax,
        occasion,
        subCategories,
        colors,
        requestedSize,
        discountOnly: false,
        noExactMatch: false,
        candidates: matched.slice(0, 3).map(toCompact),
        fallbackSuggestedIds: matched.slice(0, 1).map((p) => p.id),
      };
    }
  }

  // 4. Availability check follow-up ("Is it available in XL?", "Stock hai kya?")
  if (intent === 'availability' && subCategories.length === 0 && recentProds.length > 0) {
    const referenced = pickReferencedProduct(query, recentProds, subCategories, colors);
    const list = referenced.length > 0 ? referenced : recentProds;
    return {
      intent: 'availability',
      actionMode: 'default',
      budgetMax,
      occasion,
      subCategories,
      colors,
      requestedSize,
      discountOnly: false,
      noExactMatch: false,
      candidates: list.slice(0, 4).map(toCompact),
      fallbackSuggestedIds: list.slice(0, 3).map((p) => p.id),
    };
  }

  // 5. Compare / "Which one is cheaper?" follow-up
  if (intent === 'compare' && subCategories.length === 0 && recentProds.length >= 2) {
    const isCheaperQuery = /\b(cheaper|cheapest|lowest|affordable|sasta)\b/i.test(query);
    const ordered = isCheaperQuery
      ? [...recentProds].sort((a, b) => a.price - b.price)
      : recentProds;
    return {
      intent: 'compare',
      actionMode: 'compare',
      budgetMax,
      occasion,
      subCategories: [],
      colors: [],
      discountOnly: false,
      noExactMatch: false,
      candidates: ordered.slice(0, 4).map(toCompact),
      fallbackSuggestedIds: ordered.slice(0, 2).map((p) => p.id),
    };
  }

  // 6. Follow-up "Show me more options" inherits previous filters & excludes already-shown IDs
  if (intent === 'more' && lastUserTurnWithMeta?.queryMeta) {
    const prev = lastUserTurnWithMeta.queryMeta;
    if (subCategories.length === 0 && prev.subCategories) subCategories = prev.subCategories;
    if (colors.length === 0 && prev.colors) colors = prev.colors;
    if (!budgetMax && prev.budgetMax) budgetMax = prev.budgetMax;
    if (!occasion && prev.occasion) occasion = prev.occasion;
    if (!discountOnly && prev.discountOnly) discountOnly = Boolean(prev.discountOnly);
    if (prev.intent === 'outfit' || prev.intent === 'discount') {
      intent = prev.intent;
    }
  }

  // 7. Pairing query ("Which shirt goes with these trousers?")
  if (intent === 'pairing') {
    const wantsTop = /\b(shirt|top|tee|t-shirt|polo|blazer|jacket)\b/i.test(query);
    const wantsBottom =
      /\b(trouser|trousers|pant|pants|jeans|chinos|shorts)\b/i.test(query) && !wantsTop;
    const wantsShoes =
      /\b(shoe|shoes|sneaker|sneakers|loafer|loafers|footwear|boots)\b/i.test(query) && !wantsTop;

    if (wantsTop) {
      subCategories = ['Casual shirts', 'Formal shirts', 'Polo shirts', 'T-shirts'];
    } else if (wantsBottom) {
      subCategories = ['Formal trousers', 'Casual trousers', 'Trousers', 'Jeans'];
    } else if (wantsShoes) {
      subCategories = ['Loafers', 'Formal shoes', 'Sneakers', 'Boots'];
    } else if (options?.activeProduct) {
      if (
        ['Trousers', 'Formal trousers', 'Casual trousers', 'Jeans', 'Shorts'].includes(
          options.activeProduct.subCategory
        )
      ) {
        subCategories = ['Casual shirts', 'Formal shirts', 'Polo shirts'];
      } else {
        subCategories = ['Formal trousers', 'Casual trousers', 'Trousers', 'Jeans'];
      }
    }
  }

  // 8. Occasion defaults when building outfits or searching by occasion
  if ((intent === 'outfit' || occasion) && subCategories.length === 0) {
    if (occasion === 'office') {
      subCategories = [
        'Formal shirts',
        'Formal trousers',
        'Trousers',
        'Blazers',
        'Formal shoes',
        'Loafers',
        'Watches',
        'Belts',
        'Laptop bags',
      ];
    } else if (occasion === 'party') {
      subCategories = [
        'Blazers',
        'Polo shirts',
        'Casual shirts',
        'Formal trousers',
        'Trousers',
        'Loafers',
        'Chains',
        'Watches',
        'Sunglasses',
      ];
    } else if (occasion === 'ethnic') {
      subCategories = ["Traditional men's wear", 'Loafers', 'Formal shoes', 'Watches', 'Rings'];
    } else if (occasion === 'gym') {
      subCategories = ['T-shirts', 'Shorts', 'Running shoes', 'Gym bags', 'Caps'];
    } else {
      subCategories = [
        'T-shirts',
        'Hoodies',
        'Sweatshirts',
        'Casual shirts',
        'Polo shirts',
        'Casual trousers',
        'Jeans',
        'Shorts',
        'Sneakers',
        'Sandals',
        'Caps',
      ];
    }
  }

  // 9. Deterministic product scoring
  const basePool =
    intent === 'more' ? pool.filter((p) => !excludedSet.has(p.id)) : pool;
  const searchPool = basePool.length > 0 ? basePool : pool;

  const queryTokens = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3);

  interface Scored {
    product: Product;
    score: number;
    exact: boolean;
  }

  const scored: Scored[] = searchPool.map((p) => {
    let score = 0;
    let exact = true;

    if (subCategories.length > 0) {
      if (subCategories.includes(p.subCategory)) {
        score += 42;
      } else {
        score -= 26;
        exact = false;
      }
    }

    if (colors.length > 0) {
      const hasColor = p.colors.some((c) => colors.includes(c));
      if (hasColor) {
        score += 32;
      } else {
        score -= 22;
        exact = false;
      }
    }

    if (requestedSize) {
      const hasSize = p.sizes.some((s) => s.toUpperCase() === requestedSize.toUpperCase());
      if (hasSize) {
        score += 20;
      } else {
        score -= 18;
        exact = false;
      }
    }

    if (budgetMax !== undefined) {
      if (p.price <= budgetMax) {
        score += 25;
      } else {
        score -= 35;
        exact = false;
      }
    }

    if (discountOnly) {
      if (p.discountPercent >= 15) {
        score += p.discountPercent;
      } else if (p.discountPercent <= 0) {
        score -= 20;
        exact = false;
      }
    }

    const haystack = `${p.name} ${p.brand} ${p.subCategory} ${p.description}`.toLowerCase();
    for (const tok of queryTokens) {
      if (haystack.includes(tok)) score += 6;
    }

    if (p.isTrending) score += 3;
    if (p.rating >= 4.8) score += 2;
    if (!excludedSet.has(p.id)) score += 5;

    return { product: p, score, exact };
  });

  scored.sort((a, b) => {
    if (discountOnly && b.product.discountPercent !== a.product.discountPercent) {
      return b.product.discountPercent - a.product.discountPercent;
    }
    return b.score - a.score;
  });

  const exactMatches = scored.filter((s) => s.exact && s.score > 0).map((s) => s.product);
  let selected: Product[] = [];
  let fallbackSuggestedIds: string[] = [];
  let noExactMatch = false;
  let outfitComboSummary: string | undefined;

  if (intent === 'outfit') {
    const topSubs = new Set([
      'T-shirts',
      'Polo shirts',
      'Casual shirts',
      'Formal shirts',
      'Hoodies',
      'Sweatshirts',
    ]);
    const bottomSubs = new Set([
      'Formal trousers',
      'Casual trousers',
      'Trousers',
      'Jeans',
      'Shorts',
    ]);
    const outerSubs = new Set(['Jackets', 'Blazers', 'Suits', "Traditional men's wear"]);
    const shoeSubs = new Set([
      'Sneakers',
      'Running shoes',
      'Formal shoes',
      'Loafers',
      'Boots',
      'Sandals',
    ]);

    const source = exactMatches.length >= 3 ? exactMatches : scored.map((s) => s.product);
    const tops = source.filter((p) => topSubs.has(p.subCategory));
    const bottoms = source.filter((p) => bottomSubs.has(p.subCategory));
    const outers = source.filter((p) => outerSubs.has(p.subCategory));
    const shoes = source.filter((p) => shoeSubs.has(p.subCategory));
    const accessories = source.filter(
      (p) => p.category === 'Accessories' || p.category === 'Bags'
    );

    if (budgetMax !== undefined) {
      // Find best 2-piece (or 3-piece) outfit whose combined total stays <= budgetMax
      const candidateTops = [...pool.filter((p) => topSubs.has(p.subCategory))].sort(
        (a, b) => a.price - b.price
      );
      const candidateBottoms = [...pool.filter((p) => bottomSubs.has(p.subCategory))].sort(
        (a, b) => a.price - b.price
      );
      let bestPair: Product[] = [];
      let bestSum = 0;

      for (const t of candidateTops.slice(0, 8)) {
        for (const b of candidateBottoms.slice(0, 8)) {
          const sum = t.price + b.price;
          if (sum <= budgetMax && sum > bestSum) {
            bestPair = [t, b];
            bestSum = sum;
          }
        }
      }

      if (bestPair.length === 2) {
        // Check if an accessory fits inside remaining budget
        const remaining = budgetMax - bestSum;
        const fittingAcc = accessories
          .filter((a) => a.price <= remaining)
          .sort((a, b) => b.price - a.price)[0];
        const combo = fittingAcc ? [...bestPair, fittingAcc] : bestPair;
        const comboTotal = combo.reduce((s, p) => s + p.price, 0);
        outfitComboSummary = `${combo.map((p) => `${p.name} (₹${p.price})`).join(' + ')} = Total ₹${comboTotal}`;
        fallbackSuggestedIds = combo.map((p) => p.id);
        selected = [
          ...combo,
          ...tops.filter((p) => p.price <= budgetMax).slice(0, 2),
          ...bottoms.filter((p) => p.price <= budgetMax).slice(0, 2),
          ...accessories.filter((p) => p.price <= budgetMax).slice(0, 2),
        ];
      } else {
        noExactMatch = true;
        const fallbackTop = candidateTops[0];
        const fallbackBottom = candidateBottoms[0];
        const pair = [fallbackTop, fallbackBottom].filter((p): p is Product => Boolean(p));
        const pairSum = pair.reduce((s, p) => s + p.price, 0);
        outfitComboSummary = `No full top+bottom outfit exists under ₹${budgetMax}; lowest-priced pair is ₹${pairSum}`;
        selected = [...pair, ...tops.slice(0, 2), ...bottoms.slice(0, 2)];
        fallbackSuggestedIds = pair.map((p) => p.id);
      }
    } else {
      const picks = [
        ...tops.slice(0, 2),
        ...bottoms.slice(0, 2),
        ...outers.slice(0, 2),
        ...shoes.slice(0, 2),
        ...accessories.slice(0, 2),
      ];
      selected = picks;
      const defaultOutfit = [tops[0] || outers[0], bottoms[0], shoes[0]].filter(
        (p): p is Product => Boolean(p)
      );
      fallbackSuggestedIds = (defaultOutfit.length >= 2 ? defaultOutfit : selected.slice(0, 3)).map(
        (p) => p.id
      );
    }
  } else if (exactMatches.length > 0) {
    selected = exactMatches.slice(0, 12);
    fallbackSuggestedIds = selected.slice(0, intent === 'compare' ? 2 : 3).map((p) => p.id);
  } else {
    noExactMatch = true;
    selected = scored.slice(0, 6).map((s) => s.product);
    fallbackSuggestedIds = selected.slice(0, intent === 'compare' ? 2 : 3).map((p) => p.id);
  }

  // Deduplicate selected while preserving priority order
  const uniqueSelected: Product[] = [];
  const seenIds = new Set<string>();
  for (const item of selected) {
    if (!seenIds.has(item.id)) {
      seenIds.add(item.id);
      uniqueSelected.push(item);
    }
  }

  const actionMode: RetrievalResult['actionMode'] =
    intent === 'compare'
      ? 'compare'
      : intent === 'outfit'
      ? 'outfit'
      : discountOnly
      ? 'discount'
      : 'default';

  return {
    intent,
    actionMode,
    budgetMax,
    outfitComboSummary,
    occasion,
    subCategories,
    colors,
    requestedSize,
    discountOnly,
    noExactMatch,
    candidates: uniqueSelected.slice(0, 12).map(toCompact),
    fallbackSuggestedIds,
  };
}
