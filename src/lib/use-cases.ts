import a from '../data/use-cases/a.json';
import b from '../data/use-cases/b.json';
import c from '../data/use-cases/c.json';

type Pair = string[];
export interface UseCaseCopy { tag: string; status: string; metaTitle: string; h1: string; desc: string; card: string; answer: string; problem: string[]; story: Pair[]; does: Pair[]; human: string; result: string; quote?: { text: string; who: string }; faq: Pair[] }
export interface UseCase { slug: string; client: string; clientHe?: string; logo: string; live: boolean; related: string; en: UseCaseCopy; he: UseCaseCopy }

// A client is named only after written consent. To name one, add its slug here.
const named = new Set(['ai-for-insurance-agencies', 'ai-for-venture-capital', 'ai-marketing-agents']);

// Wording used until then. Longer phrases come first.
const anonymous: Record<string, { en: string; he: string; swap: [string, string][] }> = {
  'ai-for-law-firms': { en: 'A New York immigration firm', he: 'משרד הגירה בניו יורק', swap: [
    ['with Atash Law, an immigration firm in New York', 'with an immigration law firm in New York'], ['Atash Law chose', 'This firm chose'],
    ['עם Atash Law, משרד הגירה בניו יורק', 'עם משרד הגירה בניו יורק'], ['ב Atash Law בחרו', 'במשרד הזה בחרו']] },
  'ai-for-real-estate-lawyers': { en: 'An Israeli real estate law firm', he: 'משרד עורכי דין מקרקעין', swap: [
    ['How a Jerusalem law firm', 'How an Israeli law firm'], ['with Spero & Co., a law firm in Jerusalem', 'with an Israeli law firm that specializes in real estate'],
    ['משרד עורכי דין בירושלים משתמש', 'משרד עורכי דין ישראלי משתמש'], ['עם Spero & Co., משרד עורכי דין בירושלים', 'עם משרד עורכי דין ישראלי שמתמחה במקרקעין']] },
  'ai-for-construction-developers': { en: 'A large Israeli homebuilder', he: 'חברת בנייה ישראלית גדולה', swap: [
    ['How Israeli homebuilder Amana is', 'How a large Israeli homebuilder is'], ['with Amana, a large Israeli homebuilder', 'with a large Israeli homebuilder'], ['with Amana’s own team', 'with the company’s own team'], ['in Amana’s own format', 'in the company’s own format'], ['Amana still approves', 'the developer still approves'],
    ['איך אמנה, חברת בנייה ישראלית גדולה,', 'איך חברת בנייה ישראלית גדולה'], ['עם אמנה, חברת בנייה ישראלית גדולה', 'עם חברת בנייה ישראלית גדולה'], ['עם הצוות של אמנה', 'עם הצוות של החברה'], ['בפורמט של אמנה', 'בפורמט של החברה'], ['ואמנה ממשיכה לאשר', 'והיזם ממשיך לאשר']] },
  'ai-agents-for-accountants': { en: 'An Israeli accounting firm', he: 'משרד רואי חשבון ישראלי', swap: [
    ['the FIRST CPA Story', 'a Real Firm’s Story'], ['how FIRST CPA & Finance built', 'how one firm built'], ['At FIRST CPA & Finance, this', 'At one Israeli firm, this'], ['At FIRST, that work', 'At this firm, that work'], ['and FIRST chose', 'and the firm chose'], ['FIRST then chose', 'The firm then chose'],
    ['הסיפור של FIRST', 'סיפור של משרד אמיתי'], ['איך FIRST בנו', 'איך משרד אחד בנה'], ['ב FIRST חשבונאות ופיננסים זה', 'במשרד ישראלי אחד זה'], ['ב FIRST העבודה', 'במשרד הזה העבודה'], ['וב FIRST בחרו', 'והמשרד בחר'], ['בחרו ב FIRST להוסיף', 'בחר המשרד להוסיף'], ['each of 18 employees', 'each employee'], ['לכל אחד מ18 עובדים', 'לכל עובד']] },
  'ai-for-executive-search': { en: 'An Israeli executive search firm', he: 'חברת השמת בכירים ישראלית', swap: [
    ['How executive search firm Hunter moved', 'How an executive search firm moved'], ['At Hunter, this', 'At one Israeli firm, this'], ['Hunter had already', 'The firm had already'],
    ['איך חברת השמת הבכירים Hunter עברה', 'איך חברת השמת בכירים ישראלית עברה'], ['ב Hunter זה התחיל', 'בחברה ישראלית אחת זה התחיל'], ['ב Hunter כבר בנו', 'בחברה כבר בנו']] },
  'ai-for-workforce-management': { en: 'Two Israeli sister companies', he: 'שתי חברות אחיות בישראל', swap: [
    ['for sister companies NewPower and Ovedly', 'for two Israeli sister companies'], ['לחברות האחיות ניו פאוור ועובדלי', 'לשתי חברות אחיות בישראל']] },
};

function publicView(u: UseCase): UseCase {
  if (named.has(u.slug)) return u;
  const view = anonymous[u.slug];
  if (!view) throw new Error(`No anonymous wording for ${u.slug}`);
  let text = JSON.stringify({ en: u.en, he: u.he });
  for (const [from, to] of view.swap) {
    if (!text.includes(from)) throw new Error(`Anonymous wording is out of date in ${u.slug}: ${from}`);
    text = text.split(from).join(to);
  }
  return { ...u, ...JSON.parse(text), client: view.en, clientHe: view.he, logo: '' };
}
export const useCases = ([...a, ...b, ...c] as UseCase[]).map(publicView);
export const useCasePath = (slug: string, lang: 'he' | 'en') => `${lang === 'he' ? '/he' : ''}/use-cases/${slug ? `${slug}/` : ''}`;
export const clientName = (u: UseCase, lang: 'he' | 'en') => (lang === 'he' && u.clientHe) || u.client;
export const updated = '2026-12-24';
