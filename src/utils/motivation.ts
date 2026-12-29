/**
 * Short Japanese motivation phrases (common words and proverbs), with romaji and an English meaning.
 * Used for the daily phrase on the quest panel and at key moments in a workout.
 */
export interface Phrase { jp: string; romaji: string; en: string }

export const PHRASES: Phrase[] = [
  { jp: '頑張って', romaji: 'Ganbatte', en: 'Do your best' },
  { jp: '限界突破', romaji: 'Genkai toppa', en: 'Break your limits' },
  { jp: '努力', romaji: 'Doryoku', en: 'Effort' },
  { jp: '根性', romaji: 'Konjō', en: 'Guts and grit' },
  { jp: '七転び八起き', romaji: 'Nana korobi ya oki', en: 'Fall seven times, stand up eight' },
  { jp: '一歩ずつ', romaji: 'Ippo zutsu', en: 'One step at a time' },
  { jp: '継続は力なり', romaji: 'Keizoku wa chikara nari', en: 'Consistency is power' },
  { jp: '千里の道も一歩から', romaji: 'Senri no michi mo ippo kara', en: 'A journey of a thousand miles begins with one step' },
  { jp: '気合い', romaji: 'Kiai', en: 'Fighting spirit' },
  { jp: '不屈', romaji: 'Fukutsu', en: 'Unbreakable' },
  { jp: '今日も一日', romaji: 'Kyō mo ichinichi', en: 'Another day, another chance' },
  { jp: '心技体', romaji: 'Shin gi tai', en: 'Mind, technique, body' },
];

/** named phrases used at fixed moments */
export const JP = {
  rest: { jp: '休憩', romaji: 'Kyūkei', en: 'Rest' },
  done: { jp: 'お疲れ様', romaji: 'Otsukaresama', en: 'Great work' },
  levelUp: { jp: '限界突破', romaji: 'Genkai toppa', en: 'Limit broken' },
  ready: { jp: '準備完了', romaji: 'Junbi kanryō', en: 'Ready' },
  start: { jp: '頑張って', romaji: 'Ganbatte', en: 'Do your best' },
  penalty: { jp: '七転び八起き', romaji: 'Nana korobi ya oki', en: 'Fall seven times, stand up eight' },
} satisfies Record<string, Phrase>;

/** the same phrase all day, a new one each day */
export function phraseOfDay(date = new Date()): Phrase {
  const day = Math.floor((date.getTime() - date.getTimezoneOffset() * 60000) / 86400000);
  return PHRASES[((day % PHRASES.length) + PHRASES.length) % PHRASES.length];
}
