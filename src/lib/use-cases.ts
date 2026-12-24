import a from '../data/use-cases/a.json';
import b from '../data/use-cases/b.json';
import c from '../data/use-cases/c.json';

type Pair = string[];
export interface UseCaseCopy { tag: string; status: string; metaTitle: string; h1: string; desc: string; card: string; answer: string; problem: string[]; story: Pair[]; does: Pair[]; human: string; result: string; quote?: { text: string; who: string }; faq: Pair[] }
export interface UseCase { slug: string; client: string; clientHe?: string; logo: string; live: boolean; related: string; en: UseCaseCopy; he: UseCaseCopy }
export const useCases = [...a, ...b, ...c] as UseCase[];
export const useCasePath = (slug: string, lang: 'he' | 'en') => `${lang === 'he' ? '/he' : ''}/use-cases/${slug ? `${slug}/` : ''}`;
export const clientName = (u: UseCase, lang: 'he' | 'en') => (lang === 'he' && u.clientHe) || u.client;
export const updated = '2026-12-24';
