/** Normalizace jmen pro hádání: bez diakritiky, velká písmena, jen A–Z. */
export const normalizeName = (name: string): string =>
  name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ø/gi, 'O')
    .replace(/ß/g, 'SS')
    .toUpperCase()
    .replace(/[^A-Z]/g, '');

/** Skryté jméno: písmena nahradí tečkou, mezery a pomlčky ponechá. */
export const maskName = (name: string): string => name.replace(/\p{L}/gu, '•');
