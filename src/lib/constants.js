// Corruptor constants

export const THEMES = {
  VOID: "void", // cyberpunk cyan→magenta on black (default, the cursed glow)
  ACID: "acid", // terminal green
  STATIC: "static", // mono / dead-channel grey
  VAPOR: "vapor", // retrowave sunset
};

export const THEME_LIST = [
  { id: THEMES.VOID, label: "Void" },
  { id: THEMES.ACID, label: "Acid" },
  { id: THEMES.STATIC, label: "Static" },
  { id: THEMES.VAPOR, label: "Vapor" },
];

export const DEFAULT_THEME = THEMES.VOID;

export const STORAGE_KEYS = {
  THEME: "corruptor-theme",
};
