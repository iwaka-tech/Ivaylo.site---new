export interface ExternalGame {
  id: string;
  title: string;
  description: string;
  provider: string;
  embedUrl: string;
  /** The game's own page, opened in a new tab */
  sourceUrl: string;
  /** width / height */
  aspectRatio: string;
  /** Widest the frame gets, in pixels. Without it the frame fills the player. */
  maxWidth?: number;
  /** The button's text when "Играй" would be wrong */
  action?: string;
}

/**
 * Games from other sites. To add one, add an entry here; nothing else changes.
 * The address is loaded only after a click on the button.
 */
export const externalGames: ExternalGame[] = [
  {
    id: 'reaction',
    title: 'Reaction',
    description: 'Тест за рефлекси: колко бързо реагираш?',
    provider: 'iDev.Games',
    embedUrl: 'https://idev.games/embed/reaction',
    sourceUrl: 'https://idev.games/game/reaction',
    aspectRatio: '16 / 9',
  },
  {
    id: 'bulb-connector',
    title: 'Bulb Connector',
    description: 'Пъзел: завърти плочките, за да свържеш крушките.',
    provider: 'iDev.Games',
    embedUrl: 'https://idev.games/embed/bulb-connector',
    sourceUrl: 'https://idev.games/game/bulb-connector',
    aspectRatio: '16 / 9',
  },
  {
    id: 'sneaky-cat',
    title: 'Sneaky Cat',
    description: 'Котка краде храна, докато стопанинът спи.',
    provider: 'iDev.Games',
    embedUrl: 'https://idev.games/embed/sneaky-cat',
    sourceUrl: 'https://idev.games/game/sneaky-cat',
    aspectRatio: '16 / 9',
  },
  {
    id: 'lichess-tv',
    title: 'Шах на живо',
    description: 'Гледай партия между силни играчи, която се играе в момента.',
    provider: 'Lichess',
    embedUrl: 'https://lichess.org/tv/frame?theme=brown&bg=dark',
    sourceUrl: 'https://lichess.org/tv',
    aspectRatio: '10 / 11',
    maxWidth: 400,
    action: 'Гледай',
  },
  {
    id: 'lichess-rapid',
    title: 'Рапид на живо',
    description: 'Гледай партия с повече време за мислене.',
    provider: 'Lichess',
    embedUrl: 'https://lichess.org/tv/rapid/frame?theme=brown&bg=dark',
    sourceUrl: 'https://lichess.org/tv/rapid',
    aspectRatio: '10 / 11',
    maxWidth: 400,
    action: 'Гледай',
  },
  {
    id: 'lichess-puzzle',
    title: 'Задача на деня',
    description: 'Една шахматна задача, нова всеки ден.',
    provider: 'Lichess',
    embedUrl: 'https://lichess.org/training/frame?theme=brown&bg=dark',
    sourceUrl: 'https://lichess.org/training/daily',
    aspectRatio: '10 / 11',
    maxWidth: 400,
  },
  {
    id: 'lichess-analysis',
    title: 'Дъска за анализ',
    description: 'Мести фигурите свободно и разглеждай варианти.',
    provider: 'Lichess',
    embedUrl: 'https://lichess.org/embed/analysis?theme=brown&bg=dark',
    sourceUrl: 'https://lichess.org/analysis',
    aspectRatio: '4 / 3',
    action: 'Отвори',
  },
];
