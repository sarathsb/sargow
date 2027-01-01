import type { How, Page } from './types';

export const howPageEn: Page = {
  nav: 'How it works',
  meta: { title: 'How Sargow works: plan, learn, practise, remember', description: 'The whole idea behind Sargow, explained simply: how the study plan, chapters, quizzes, mistake book, streaks, parents and teachers fit together, and what is free.' },
  h1: 'How Sargow works',
  lede: 'Plan the day, learn a chapter, answer questions, and meet your mistakes again until they are gone.',
  blocks: [
    { heading: 'What is free, and what is Premium?', text: ['You can study for free. Premium adds quizzes and materials marked Premium, and removes ads. You see the price in the app before you pay, and learners under 18 cannot buy it themselves.', 'Parents pay nothing to follow their child, and the centre tools are free for tuition centres.'] },
    { heading: 'Which language can I use?', text: ['The Android app’s menus work in Malayalam and English, and you can switch at any time. Most questions and lessons are in English for now. Where a Malayalam version has been published, you can read that one.'] },
    { heading: 'What works without internet?', text: ['In the Android app you can save quizzes, PDFs and notes on the phone and use them with no signal. Finish a saved quiz offline and your marks arrive when the phone is back online. The six games work offline too.'] },
    { heading: 'How are children kept safe?', text: ['A child under 18 needs a parent’s consent. Until then, features such as leaderboards stay closed.'],
      list: [['Names', 'Other learners see a nickname and a drawn avatar, never a photo or full name.'], ['Ads', 'Never personalised for anyone under 18.'], ['Strangers', 'There is no open chat.'], ['Night', 'No study reminders between 10 pm and 7 am.'], ['Data', 'A parent can download or erase a child’s learning data.']] },
    { heading: 'What does Sargow not do?', text: ['It does not replace a teacher, promise a rank, or fill in exam applications for you. Live classes are not open yet. And if you ask for help with a doubt, the app searches its notes and previous questions. It does not make up an answer.'] },
  ],
  faq: [
    { q: 'Do I need a teacher or a tuition centre to use it?', a: 'No. Everything a student needs works alone. If your teacher uses Sargow, you can join their batch and their homework appears beside your own plan.' },
    { q: 'How much time should I give it each day?', a: 'Start with ten minutes: the daily quiz. The study plan works in half-hour steps and fits the hours you tell it.' },
    { q: 'What happens if I miss a few days?', a: 'The plan rebuilds itself from today, so missed work is not piled on top. A streak shield can cover a missed day if you have earned one.' },
    { q: 'Can I use it on a phone and a computer?', a: 'Yes, with the same account. A few things, such as the offline quizzes, are only in the Android app.' },
  ],
};

export const howEn: How = {
  onPage: 'On this page',
  more: 'Tell me more',
  concepts: [
    { id: 'chapters', nav: 'Chapters', title: 'Where do I find things?', text: ['Pick your class, your subject and your chapter. Everything for it is in that one place.'], more: ['You never have to hunt through playlists. If a chapter does not have something yet, the app tells you so.'] },
    { id: 'plan', nav: 'Study plan', title: 'How does the study plan decide my day?', text: ['Tell it your exam dates and free hours. It picks the chapters for each day.'], more: ['It works in half-hour steps, and subjects you find hard get more time. Your rest day stays empty.', 'The last ten days before each exam are for revision. Miss a day, and it plans again from today.'] },
    { id: 'answers', nav: 'Practice', title: 'What makes a Sargow quiz useful?', text: ['Choose an answer and see the reason straight away, while the question is fresh in your mind.'], more: ['Mock tests are different on purpose. They run against the clock like the real exam, and show your marks, rank and percentile at the end.'] },
    { id: 'mistakes', nav: 'Mistake book', title: 'What happens to the questions I get wrong?', text: ['They come back until you know them. Try it with one question.'], more: ['A wrong question returns the next day, then after 7 days, then after 30. Get it right each time and it leaves your mistake book. Get it wrong and it starts again.'] },
    { id: 'remember', nav: 'Memory garden', title: 'How do I know what I am about to forget?', text: ['Every chapter you practise becomes a plant. When it looks thirsty, it is time to revise.'], more: ['A quiz on that chapter waters the plant. The better you know a chapter, the longer it stays green, from one day up to a month.'] },
    { id: 'streak', nav: 'Study partner', title: 'What keeps me coming back?', text: ['A small study partner that grows as your streak grows. Miss a day, and it never shrinks.'], more: ['Choose a pencil, a lamp, a hornbill or a kite, and give it a name. Every seven days in a row earns a shield, and one shield covers one missed day. You cannot buy shields.', 'There is also a weekly league, ten-question battles with a friend, and six small games limited to 15 minutes a day.'] },
    { id: 'together', nav: 'Parents and teachers', title: 'Who can see my work?', text: ['Only the people you link to, and each sees a different part.'], more: ['A parent sees how the day went. A teacher sees the work they gave you. Your diary is yours alone.'] },
  ],
  figures: {
    example: 'An example.',
    chapter: { path: ['Class 10', 'Mathematics', 'Arithmetic sequences'], parts: ['Notes', 'Videos', 'Chapter quiz', 'Previous questions', 'Revision cards'] },
    plan: { days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], study: 'Study', revise: 'Revise', rest: 'Rest', exam: 'Exam' },
    answer: 'A question in the app, answered correctly, with the reason below it',
    mistakes: {
      stages: ['Today', 'Next day', '7 days later', '30 days later', 'Out of the book'],
      ask: 'This question is waiting. How did you do?', right: 'I got it right', wrong: 'I got it wrong', again: 'Start again',
      after: ['Good. It will ask you again tomorrow.', 'Right again. Now it waits 7 days.', 'Still right. See you in 30 days.', 'Four times right. It has left your mistake book.'],
      back: 'No problem. It goes back to the start and returns tomorrow.',
    },
    garden: [['Green', 'You know this one'], ['Thirsty', 'Time to revise'], ['Wilting', 'Left too long']],
    streak: { day: 'Day', shield: 'A shield, earned' },
    people: { you: 'You', parent: 'Parent', teacher: 'Teacher', yes: 'Can see', no: 'Cannot see', rows: [['Homework: done or not', true, true, true], ['Minutes studied', true, true, false], ['Study plan progress', true, true, false], ['Chapters that need help', true, true, false], ['What you write in your diary', true, false, false]] },
  },
};
