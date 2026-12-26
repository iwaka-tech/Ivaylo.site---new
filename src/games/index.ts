import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import { Combine, Gem, Rocket, SpellCheck, type LucideIcon } from 'lucide-react';
import type { GAME_IDS } from './ids';

export interface Game {
  id: (typeof GAME_IDS)[number];
  title: string;
  desc: string;
  help: string;
  icon: LucideIcon;
  Play: LazyExoticComponent<ComponentType>;
}

export const games: Game[] = [
  {
    id: 'meteors',
    title: 'Метеорити',
    desc: 'Събирай звезди и не се блъскай. Става все по-бързо.',
    help: 'Води кораба с мишка, пръст или стрелките. Звездата носи 10 точки, а кръгът е щит, който те пази от един удар.',
    icon: Rocket,
    Play: lazy(() => import('./Meteors')),
  },
  {
    id: 'word',
    title: 'Дума на деня',
    desc: 'Пет букви, шест опита и нова дума всеки ден.',
    help: 'Игра като Wordle, но с български думи. Познай съществително от пет букви за шест опита. След всеки опит цветовете показват кои букви са в думата. Опитите не се сверяват с речник.',
    icon: SpellCheck,
    Play: lazy(() => import('./Word')),
  },
  {
    id: 'merge',
    title: 'От прах до черна дупка',
    desc: '2048 в космоса: сливай еднакви тела в по-големи.',
    help: 'Плъзгай с пръст или мишка, или ползвай стрелките. Две еднакви тела се сливат в следващото. Целта е черна дупка (2048).',
    icon: Combine,
    Play: lazy(() => import('./Merge')),
  },
  {
    id: 'memory',
    title: 'Тракийско съкровище',
    desc: 'Намери осемте двойки с възможно най-малко ходове.',
    help: 'Обръщай по две карти. Ако са еднакви, остават открити. По-малко ходове е по-добър резултат.',
    icon: Gem,
    Play: lazy(() => import('./Memory')),
  },
];
