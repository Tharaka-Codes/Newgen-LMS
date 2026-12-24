export interface CardTheme {
  id: string;
  name: string;
  description: string;
  category: "light" | "mid";
  swatch: string;
  border: string;
  bg: string;
  accent: string;
}

const THEME_SWATCH = "var(--card-theme-swatch)";
const THEME_BORDER = "var(--card-theme-border)";
const THEME_BG = "var(--card-theme-bg)";
const THEME_ACCENT = "var(--card-theme-accent)";

export const CARD_THEMES: CardTheme[] = [
  {
    id: "default",
    name: "Classic Blue",
    description: "Soft blue and light surface theme",
    category: "light",
    swatch: THEME_SWATCH,
    border: THEME_BORDER,
    bg: THEME_BG,
    accent: THEME_ACCENT,
  },
  {
    id: "sage",
    name: "Botanical Sage",
    description: "Gentle sage green",
    category: "light",
    swatch: THEME_SWATCH,
    border: THEME_BORDER,
    bg: THEME_BG,
    accent: THEME_ACCENT,
  },
  {
    id: "lavender",
    name: "Soft Lavender",
    description: "Soft lavender violet",
    category: "light",
    swatch: THEME_SWATCH,
    border: THEME_BORDER,
    bg: THEME_BG,
    accent: THEME_ACCENT,
  },
  {
    id: "amber",
    name: "Warm Amber",
    description: "Warm amber accent",
    category: "light",
    swatch: THEME_SWATCH,
    border: THEME_BORDER,
    bg: THEME_BG,
    accent: THEME_ACCENT,
  },
  {
    id: "rose",
    name: "Rose Blush",
    description: "Soft rose accent",
    category: "light",
    swatch: THEME_SWATCH,
    border: THEME_BORDER,
    bg: THEME_BG,
    accent: THEME_ACCENT,
  },
  {
    id: "sky",
    name: "Cerulean Sky",
    description: "Crisp sky blue",
    category: "light",
    swatch: THEME_SWATCH,
    border: THEME_BORDER,
    bg: THEME_BG,
    accent: THEME_ACCENT,
  },
  {
    id: "pearl",
    name: "Minimal Slate",
    description: "Clean neutral slate",
    category: "light",
    swatch: THEME_SWATCH,
    border: THEME_BORDER,
    bg: THEME_BG,
    accent: THEME_ACCENT,
  },
  {
    id: "mint",
    name: "Fresh Mint",
    description: "Fresh mint green",
    category: "mid",
    swatch: THEME_SWATCH,
    border: THEME_BORDER,
    bg: THEME_BG,
    accent: THEME_ACCENT,
  },
  {
    id: "violet",
    name: "Royal Violet",
    description: "Rich violet accent",
    category: "mid",
    swatch: THEME_SWATCH,
    border: THEME_BORDER,
    bg: THEME_BG,
    accent: THEME_ACCENT,
  },
  {
    id: "peach",
    name: "Sun Peach",
    description: "Warm peach accent",
    category: "mid",
    swatch: THEME_SWATCH,
    border: THEME_BORDER,
    bg: THEME_BG,
    accent: THEME_ACCENT,
  },
  {
    id: "coral",
    name: "Warm Coral",
    description: "Warm coral accent",
    category: "mid",
    swatch: THEME_SWATCH,
    border: THEME_BORDER,
    bg: THEME_BG,
    accent: THEME_ACCENT,
  },
  {
    id: "teal",
    name: "Ocean Teal",
    description: "Coastal ocean teal",
    category: "mid",
    swatch: THEME_SWATCH,
    border: THEME_BORDER,
    bg: THEME_BG,
    accent: THEME_ACCENT,
  },
  {
    id: "indigo",
    name: "Deep Indigo",
    description: "Balanced indigo accent",
    category: "mid",
    swatch: THEME_SWATCH,
    border: THEME_BORDER,
    bg: THEME_BG,
    accent: THEME_ACCENT,
  },
];

export const QUICK_PRESETS = [
  CARD_THEMES[0],
  CARD_THEMES[1],
  CARD_THEMES[2],
  CARD_THEMES[3],
  CARD_THEMES[5],
  CARD_THEMES[11],
];
