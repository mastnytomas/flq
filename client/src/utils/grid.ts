export type GridCell = { row: number; col: number };

export const cellKey = ({ row, col }: GridCell) => `${row}-${col}`;

/** Český plurál: 1 možná odpověď, 2–4 možné odpovědi, 5+ možných odpovědí. */
export const answersLabel = (n: number) =>
  n === 1 ? '1 možná odpověď' : n >= 2 && n <= 4 ? `${n} možné odpovědi` : `${n} možných odpovědí`;
