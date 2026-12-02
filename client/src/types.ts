export interface Formation {
  value: string;
  players: string[];
}

export interface Squad {
  coach: string;
  description: string;
  formation: string;
  id: string;
  name: string;
  year: number;
  opponent: string;
  players: Player[];
  source?: 'manual' | 'soccerdata' | 'transfermarkt';
  /** Jen u skutečných zápasů z databáze. */
  gameId?: number;
  side?: 'home' | 'away';
}

export interface Player {
  id: number;
  /** Slot ve formaci (GK, CB1…) nebo zkratka pozice u skutečných zápasů. */
  position: string;
  /** Jméno, které se hádá (u skutečných zápasů příjmení). */
  name: string;
  guessed: boolean;
  correctChars: string[];
  wrongChars: string[];
  /** Celé jméno, zobrazí se po uhodnutí. */
  fullName?: string;
  positionName?: string;
  number?: string | null;
  captain?: boolean;
  /** Souřadnice na hřišti v % – pokud chybí, bere se z PLAYER_POSITIONS. */
  top?: string;
  left?: string;
}

export interface User {
  id: string;
  email: string;
  username: string;
  createdAt: Date;
  updatedAt: Date;
  avatar?: string;
}

export interface UserStats {
  userId: string;
  totalGames: number;
  gamesWon: number;
  totalScore: number;
  averageScore: number;
  favoriteLeague?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface Favorite {
  userId: string;
  lineupId: string;
  addedAt: Date;
}
