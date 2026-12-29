import { TAB_NAME } from '../../site.config';

// The titles and descriptions that Google, Facebook and Discord show. The worker puts them in the
// page's HTML; the pages use the same titles in the browser tab.

export interface PageMeta { title: string; description: string }

const page = (title: string, description: string): PageMeta => ({ title: `${title} | ${TAB_NAME}`, description });

const PAGES: Record<string, PageMeta> = {
  '/': {
    title: `${TAB_NAME}: скуката, по един по-интересен начин`,
    description: 'Загубили сте се в нета? Е, пригответе си кафенцето и се посмейте на простотията ми в моя онлайн гараж!',
  },
  '/blog': page('Тефтера ми', 'Блогът на Иво: актуални теми, сатира, преживявания и мнения.'),
  '/useful': page('Хакове', 'Малки неща, с които можеш да си помогнеш: задачи по програмиране, „Как да...“ и експерименти.'),
  '/games': page('IvoStation: безплатни игри в браузъра', 'Поцъкай си нещичко: дума на деня, 2048 в космоса, метеорити, шах и още игри. Без регистрация.'),
  '/games/meteors': page('Метеорити: игра с космически кораб', 'Събирай звезди и не се блъскай. Става все по-бързо. Играе се в браузъра, с мишка, пръст или стрелки.'),
  '/games/word': page('Дума на деня: игра като Wordle на български', 'Познай българската дума от пет букви за шест опита. Нова дума всеки ден, безплатно и без регистрация.'),
  '/games/merge': page('От прах до черна дупка: 2048 в космоса', 'Играта 2048, но с небесни тела: сливай еднакви, докато стигнеш до черна дупка. Безплатно в браузъра.'),
  '/games/memory': page('Тракийско съкровище: игра за памет', 'Намери осемте двойки тракийски съкровища с възможно най-малко ходове. Безплатно в браузъра.'),
  '/login': page('Вход', ''),
  '/admin': page('Админ', ''),
};

export const NOT_FOUND = page('Няма такава страница', 'Адресът може да е грешен или статията да е премахната.');

/** The path as in the list above, without a slash at the end. */
export const cleanPath = (path: string) => path.replace(/\/+$/, '') || '/';

/** Null for a path that is not in the list: an article or a page that doesn't exist. */
export const pageMeta = (path: string): PageMeta | null => Object.hasOwn(PAGES, cleanPath(path)) ? PAGES[cleanPath(path)] : null;

export const articleTitle = (title: string) => `${title} | ${TAB_NAME}`;
