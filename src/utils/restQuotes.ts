/**
 * Short lines shown during the rest between sets: some to fire you up, some to make you laugh and breathe out.
 * All written for FitForge.
 */
export interface RestQuote { text: string; kind: 'pump' | 'fun' | 'calm' }

export const REST_QUOTES: RestQuote[] = [
  // fire you up
  { kind: 'pump', text: 'That set is in the bank. The next one pays interest.' },
  { kind: 'pump', text: 'You don\'t have to be great to start. You have to start to get great.' },
  { kind: 'pump', text: 'Strong is built one boring rep at a time. Keep stacking.' },
  { kind: 'pump', text: 'The weight doesn\'t know you\'re tired. Show it anyway.' },
  { kind: 'pump', text: 'Future you is watching. Make them proud.' },
  { kind: 'pump', text: 'Every rep you finish is a promise you kept to yourself.' },
  { kind: 'pump', text: 'Hard sets make easy days. Easy sets make hard days.' },
  { kind: 'pump', text: 'You\'re not starting over. You\'re starting stronger.' },
  { kind: 'pump', text: 'One more good set. That\'s the whole plan.' },
  { kind: 'pump', text: 'Discipline is just remembering what you want.' },
  { kind: 'pump', text: 'The last rep is where the change happens. Go find it.' },
  { kind: 'pump', text: 'Small plates, big progress. It all adds up.' },
  { kind: 'pump', text: 'You showed up. That\'s already the hardest lift today.' },
  { kind: 'pump', text: 'Level up isn\'t a button. It\'s this next set.' },
  { kind: 'pump', text: 'Quiet mind, strong grip, clean reps.' },
  { kind: 'pump', text: 'Progress loves people who come back.' },
  { kind: 'pump', text: 'You\'re one set closer than you were two minutes ago.' },
  { kind: 'pump', text: 'Make the next set look easy. Even if it isn\'t.' },
  // make you laugh
  { kind: 'fun', text: 'Your muscles are currently filing a complaint. Request denied.' },
  { kind: 'fun', text: 'Rest is part of the workout. Scrolling memes for 9 minutes is not.' },
  { kind: 'fun', text: 'Sweat is just your fat crying. Let it.' },
  { kind: 'fun', text: 'If the bar could talk, it would say "again".' },
  { kind: 'fun', text: 'Legs: shaking. Spirit: unbreakable. Dignity: optional.' },
  { kind: 'fun', text: 'The mirror said "nice". The mirror is right.' },
  { kind: 'fun', text: 'Fun fact: grunting adds 0 kg. It does add style.' },
  { kind: 'fun', text: 'Your couch misses you. Let it miss you a little longer.' },
  { kind: 'fun', text: 'Pizza is earned one set at a time. You\'re at half a slice.' },
  { kind: 'fun', text: 'You lift things up and put them down. Absolute legend behaviour.' },
  { kind: 'fun', text: 'Your future T-shirts are going to fit differently. Fair warning.' },
  { kind: 'fun', text: 'Breathing heavily is just your body clapping for you.' },
  { kind: 'fun', text: 'Somewhere, a protein shake is waiting just for you.' },
  { kind: 'fun', text: 'The gym crush didn\'t see that last rep. Do the next one for science.' },
  { kind: 'fun', text: 'Muscles under construction. Please excuse the noise.' },
  { kind: 'fun', text: 'Your arms called. They want to know why you\'re doing this. Tell them it\'s love.' },
  { kind: 'fun', text: 'Rest timer: the only countdown that goes too fast.' },
  { kind: 'fun', text: 'Leg day? More like "legendary" day. Sorry. Not sorry.' },
  { kind: 'fun', text: 'Today\'s soreness is tomorrow\'s "I could do this all day".' },
  { kind: 'fun', text: 'Fun fact: no one has ever regretted a workout. Stairs the next day, maybe.' },
  // breathe and relax
  { kind: 'calm', text: 'Breathe in for 4, out for 6. Let your shoulders drop.' },
  { kind: 'calm', text: 'Shake out your hands. Unclench your jaw. You\'re doing fine.' },
  { kind: 'calm', text: 'Sip some water. Your next set will thank you.' },
  { kind: 'calm', text: 'Relax your face. Strong people can smile too.' },
  { kind: 'calm', text: 'Slow breath in through the nose. Long breath out. Again.' },
  { kind: 'calm', text: 'Think about the next set: one clean rep, then another.' },
  { kind: 'calm', text: 'Roll your neck gently. Let the tension go.' },
  { kind: 'calm', text: 'No rush. Good form beats fast reps every time.' },
  { kind: 'calm', text: 'Feel the muscle you just worked. That\'s it growing.' },
  { kind: 'calm', text: 'You\'re exactly where you need to be. Breathe.' },
];

/** a random line, never the same as the last one shown */
let last = -1;
export function nextRestQuote(): RestQuote {
  let i = Math.floor(Math.random() * REST_QUOTES.length);
  if (i === last) i = (i + 1) % REST_QUOTES.length;
  last = i;
  return REST_QUOTES[i];
}
