/**
 * Starter content for Kerala PSC (LDC syllabus): subjects, chapters, notes and
 * practice questions with explanations. Plain text: the apps show it as-is.
 * Questions are original practice items (not previous-year papers), so `year`
 * is left empty. Add more through Admin → Question bank → Import CSV.
 */
export type Loc = { en: string; ml?: string };

export type QuestionSeed = {
  stem: Loc;
  options: [string, string, string, string];
  /** Index 0–3 into options. */
  correct: number;
  explanation: string;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
};

export type TopicSeed = {
  slug: string;
  name: Loc;
  notes?: { slug: string; title: Loc; description: string; body: string };
  questions?: QuestionSeed[];
};

export type SubjectSeed = { slug: string; name: Loc; topics: TopicSeed[] };

export type ExamSeed = {
  slug: string;
  code: string;
  name: Loc;
  description: string;
  /** Only exams with real content are published; the rest wait for editors. */
  published: boolean;
};

export const PSC_EXAMS: ExamSeed[] = [
  { slug: 'kerala-psc-ldc', code: 'PSC_LDC', name: { en: 'LDC', ml: 'എൽ.ഡി.സി' }, description: 'Lower Division Clerk preparation', published: true },
  { slug: 'kerala-psc-lgs', code: 'PSC_LGS', name: { en: 'Last Grade Servants', ml: 'ലാസ്റ്റ് ഗ്രേഡ് സർവന്റ്സ്' }, description: 'LGS preparation', published: false },
  { slug: 'kerala-psc-veo', code: 'PSC_VEO', name: { en: 'Village Extension Officer', ml: 'വില്ലേജ് എക്സ്റ്റൻഷൻ ഓഫീസർ' }, description: 'VEO preparation', published: false },
  { slug: 'kerala-psc-degree-prelims', code: 'PSC_DEGREE', name: { en: 'Degree Level Prelims', ml: 'ബിരുദതല പ്രാഥമിക പരീക്ഷ' }, description: 'Degree-level preliminary exam', published: false },
  { slug: 'kerala-psc-police-constable', code: 'PSC_CPO', name: { en: 'Civil Police Officer', ml: 'സിവിൽ പോലീസ് ഓഫീസർ' }, description: 'Police constable (CPO) preparation', published: false },
  { slug: 'kerala-psc-secretariat-assistant', code: 'PSC_SA', name: { en: 'Secretariat Assistant', ml: 'സെക്രട്ടേറിയറ്റ് അസിസ്റ്റന്റ്' }, description: 'Secretariat Assistant preparation', published: false },
];

const FUNDAMENTAL_RIGHTS = `Fundamental Rights are in Part III of the Constitution (Articles 12 to 35). The idea was taken from the Constitution of the USA. They can be enforced in court.

The six Fundamental Rights
• Right to Equality: Articles 14 to 18
• Right to Freedom: Articles 19 to 22
• Right against Exploitation: Articles 23 and 24
• Right to Freedom of Religion: Articles 25 to 28
• Cultural and Educational Rights: Articles 29 and 30
• Right to Constitutional Remedies: Article 32

Key articles to remember
• Article 14: equality before law and equal protection of laws.
• Article 17: abolishes untouchability and forbids its practice in any form.
• Article 21: protection of life and personal liberty.
• Article 21A: free and compulsory education for children aged 6 to 14 (added by the 86th Amendment, 2002).
• Article 24: no child below 14 may be employed in factories, mines or hazardous work.
• Article 32: the right to go to the Supreme Court to enforce these rights. Dr B. R. Ambedkar called it the "heart and soul" of the Constitution.

Writs (Articles 32 and 226)
Habeas Corpus, Mandamus, Prohibition, Certiorari and Quo Warranto.

Right to Property
It was originally a Fundamental Right. The 44th Amendment (1978) removed it from Part III; it is now a legal right under Article 300A.

Exam tip: during a national emergency, Articles 20 and 21 cannot be suspended.`;

const PREAMBLE = `The Preamble is the introduction to the Constitution. It states the source of authority (the people of India), the nature of the State and its objectives.

Background
• It is based on the Objectives Resolution moved by Jawaharlal Nehru in the Constituent Assembly on 13 December 1946.
• It was adopted on 26 November 1949.

Nature of the State
Sovereign, Socialist, Secular, Democratic, Republic.

Objectives
Justice (social, economic and political), Liberty, Equality and Fraternity.

Amendment
The 42nd Amendment (1976) added three words: "Socialist", "Secular" and "Integrity". It is the only time the Preamble has been amended.

Exam tip: the opening words are "We, the people of India", which show that the Constitution draws its authority from the people.`;

const DPSP = `Directive Principles of State Policy (DPSP)
• Part IV of the Constitution, Articles 36 to 51.
• The idea was taken from the Constitution of Ireland.
• They are guidelines for governments. Under Article 37 they cannot be enforced in court, but they are fundamental to the governance of the country.

Important articles
• Article 40: the State shall organise village panchayats.
• Article 44: a Uniform Civil Code for all citizens.
• Article 45: early childhood care and education for children below 6.
• Article 48A: protect the environment, forests and wildlife (added by the 42nd Amendment).
• Article 50: separate the judiciary from the executive.
• Article 51: promote international peace and security.

Fundamental Duties
• Part IVA, Article 51A.
• Added by the 42nd Amendment (1976) on the recommendation of the Swaran Singh Committee.
• The idea was taken from the Constitution of the USSR.
• There were 10 duties at first. The 86th Amendment (2002) added the 11th: parents or guardians must provide education to their children aged 6 to 14.`;

const KERALA_RENAISSANCE = `The Kerala Renaissance was a social reform movement in the late 19th and early 20th centuries that fought caste discrimination and opened education and temples to all.

Reformers
• Sree Narayana Guru (1856–1928): consecrated a Shiva idol at Aruvippuram in 1888. His message: "One caste, one religion, one God for man". The SNDP Yogam was founded in 1903 with his blessing.
• Chattampi Swamikal (1853–1924): scholar and reformer, a contemporary of Sree Narayana Guru.
• Ayyankali (1863–1941): fought for the rights of the depressed classes. He rode a bullock cart (villuvandi) along roads closed to them and founded the Sadhu Jana Paripalana Sangham in 1907.
• Mannathu Padmanabhan: founded the Nair Service Society (NSS) in 1914.
• V. T. Bhattathiripad: reformer within the Namboothiri community; wrote the play "Adukkalayil ninnu Arangathekku".

Struggles for temple entry
• Vaikom Satyagraha (1924–25): for the right to use the roads around the Vaikom temple.
• Guruvayur Satyagraha (1931–32): led by K. Kelappan, with A. K. Gopalan as a volunteer leader.
• Temple Entry Proclamation: issued on 12 November 1936 by Sree Chithira Thirunal, Maharaja of Travancore, opening Travancore's government temples to all Hindus.`;

const FORMATION_OF_KERALA = `Kerala was formed on 1 November 1956 (Kerala Piravi) under the States Reorganisation Act, 1956.

How it was formed
• The Travancore-Cochin State was joined with the Malabar district of Madras State and the Kasaragod taluk of South Canara.
• Kanyakumari district and part of Shenkottah taluk went to Madras State.

First government
• Kerala's first elected government took office on 5 April 1957, with E. M. S. Namboodiripad as Chief Minister.
• Capital: Thiruvananthapuram.

Districts
• Kerala now has 14 districts.
• Kasaragod (formed in 1984) is the youngest district.
• Palakkad is the largest district by area, and Alappuzha the smallest.

Exam tip: 1 November is celebrated every year as Kerala Piravi, the birthday of the state.`;

const KERALA_GEOGRAPHY = `Kerala lies between the Western Ghats and the Arabian Sea, with a coastline of about 580 km.

Natural divisions
Highlands (the Western Ghats), midlands and lowlands (the coastal plain).

Rivers
• Kerala has 44 rivers: 41 flow west into the Arabian Sea and 3 flow east (Kabini, Bhavani and Pambar).
• Periyar is the longest river (about 244 km). Bharathapuzha (Nila) is the second longest.
• Manjeswaram river is the shortest.

Mountains and passes
• Anamudi (2,695 m) in Idukki district is the highest peak in Kerala and in South India.
• The Palakkad Gap is the largest break in the Western Ghats.

Lakes
• Vembanad is the largest lake (backwater) in Kerala.
• Sasthamkotta in Kollam district is the largest freshwater lake.`;

const VITAMINS = `Vitamins are nutrients the body needs in small amounts. Lack of a vitamin causes a deficiency disease.

Two groups
• Fat-soluble: A, D, E and K (stored in the body).
• Water-soluble: B group and C (not stored; needed every day).

Vitamin and deficiency disease
• Vitamin A: night blindness, xerophthalmia.
• Vitamin B1 (thiamine): beriberi.
• Vitamin B3 (niacin): pellagra.
• Vitamin B12: pernicious anaemia.
• Vitamin C (ascorbic acid): scurvy (bleeding gums).
• Vitamin D: rickets in children, osteomalacia in adults.
• Vitamin K: blood does not clot properly.

Remember
• Vitamin D is made in the skin with sunlight.
• Vitamin K is also made by bacteria in the intestine.
• Citrus fruits and amla (Indian gooseberry) are rich in vitamin C.`;

const PERCENTAGE = `Percent means "per hundred". x% = x / 100.

Formulas
• x% of a number = number × x / 100
• Percentage = (part / whole) × 100
• Percentage increase = (increase / original value) × 100
• Percentage decrease = (decrease / original value) × 100

Worked examples
1. 25% of 480 = 480 × 25 / 100 = 120.
2. A price rises from ₹200 to ₹250. Increase = 50, so percentage increase = 50 / 200 × 100 = 25%.
3. 18 out of 24 marks = 18 / 24 × 100 = 75%.

Shortcuts
• 50% = 1/2, 25% = 1/4, 20% = 1/5, 12.5% = 1/8, 10% = 1/10.
• A rise of 10% followed by a fall of 10% gives a net fall of 1%.`;

const SIMPLE_INTEREST = `Simple interest (SI) is interest on the original sum (principal) only.

Formula
SI = (P × R × T) / 100
where P = principal, R = rate per cent per year, T = time in years.
Amount = Principal + SI.

Worked examples
1. SI on ₹5,000 at 8% a year for 3 years = 5000 × 8 × 3 / 100 = ₹1,200. Amount = ₹6,200.
2. A sum doubles in 10 years. Then SI = P in 10 years, so R = 100 / 10 = 10% a year.
3. ₹2,400 amounts to ₹2,880 in 4 years. SI = 480, so R = 480 × 100 / (2400 × 4) = 5% a year.

Shortcut: a sum doubles at simple interest in 100 / R years.`;

const COMPUTER_BASICS = `Parts of a computer
• Input devices: keyboard, mouse, scanner, microphone.
• Output devices: monitor, printer, speakers.
• CPU (Central Processing Unit): the "brain" of the computer. It has the ALU (Arithmetic Logic Unit), which does calculations and comparisons, and the Control Unit, which directs operations.

Memory
• RAM (Random Access Memory): main working memory. It is volatile: its contents are lost when power is switched off.
• ROM (Read Only Memory): non-volatile; holds start-up instructions.
• Storage: hard disk, SSD, pen drive.

Units
• 1 bit = a 0 or a 1.
• 1 byte = 8 bits.
• 1 KB = 1024 bytes, 1 MB = 1024 KB, 1 GB = 1024 MB.

Software
• System software: the operating system (for example Windows, Linux, Android).
• Application software: word processors, browsers, games.

History
• Charles Babbage is called the father of the computer (Analytical Engine).
• ENIAC was one of the first general-purpose electronic computers.`;

const q = (
  stem: Loc,
  options: [string, string, string, string],
  correct: number,
  explanation: string,
  difficulty: QuestionSeed['difficulty'] = 'MEDIUM',
): QuestionSeed => ({ stem, options, correct, explanation, difficulty });

export const PSC_SUBJECTS: SubjectSeed[] = [
  {
    slug: 'indian-polity',
    name: { en: 'Indian Polity', ml: 'ഇന്ത്യൻ ഭരണഘടന' },
    topics: [
      {
        slug: 'preamble',
        name: { en: 'Preamble', ml: 'ആമുഖം' },
        notes: { slug: 'psc-preamble-notes', title: { en: 'Preamble: notes', ml: 'ആമുഖം: കുറിപ്പുകൾ' }, description: 'Background, key words and the 42nd Amendment', body: PREAMBLE },
        questions: [
          q({ en: 'Which Amendment added the words "Socialist" and "Secular" to the Preamble?' }, ['24th Amendment', '42nd Amendment', '44th Amendment', '86th Amendment'], 1, 'The 42nd Amendment (1976) added "Socialist", "Secular" and "Integrity" to the Preamble.'),
          q({ en: 'Who moved the Objectives Resolution, on which the Preamble is based?' }, ['Dr B. R. Ambedkar', 'Jawaharlal Nehru', 'Dr Rajendra Prasad', 'Sardar Vallabhbhai Patel'], 1, 'Jawaharlal Nehru moved the Objectives Resolution in the Constituent Assembly on 13 December 1946.', 'EASY'),
        ],
      },
      {
        slug: 'fundamental-rights',
        name: { en: 'Fundamental Rights', ml: 'മൗലികാവകാശങ്ങൾ' },
        notes: { slug: 'fundamental-rights-notes', title: { en: 'Fundamental Rights: notes', ml: 'മൗലികാവകാശങ്ങൾ: കുറിപ്പുകൾ' }, description: 'Part III, the six rights, key articles and writs', body: FUNDAMENTAL_RIGHTS },
        questions: [
          q({ en: 'Which Article of the Constitution of India abolishes untouchability?', ml: 'ഇന്ത്യൻ ഭരണഘടനയുടെ ഏത് അനുച്ഛേദമാണ് തൊട്ടുകൂടായ്മ നിർത്തലാക്കുന്നത്?' }, ['Article 14', 'Article 15', 'Article 17', 'Article 21'], 2, 'Article 17 abolishes untouchability and forbids its practice in any form.', 'EASY'),
          q({ en: 'Which Article did Dr B. R. Ambedkar call the "heart and soul" of the Constitution?' }, ['Article 14', 'Article 19', 'Article 21', 'Article 32'], 3, 'Article 32, the right to constitutional remedies, lets a person go directly to the Supreme Court to enforce Fundamental Rights.'),
          q({ en: 'Which Amendment removed the Right to Property from the list of Fundamental Rights?' }, ['42nd Amendment', '44th Amendment', '73rd Amendment', '86th Amendment'], 1, 'The 44th Amendment (1978) removed it from Part III. It is now a legal right under Article 300A.', 'HARD'),
        ],
      },
      {
        slug: 'dpsp-and-duties',
        name: { en: 'Directive Principles and Fundamental Duties', ml: 'നിർദ്ദേശക തത്വങ്ങളും മൗലിക കടമകളും' },
        notes: { slug: 'psc-dpsp-duties-notes', title: { en: 'Directive Principles and Fundamental Duties: notes', ml: 'നിർദ്ദേശക തത്വങ്ങളും മൗലിക കടമകളും: കുറിപ്പുകൾ' }, description: 'Part IV and Part IVA with key articles', body: DPSP },
        questions: [
          q({ en: 'The idea of the Directive Principles of State Policy was taken from the Constitution of which country?' }, ['USA', 'Ireland', 'United Kingdom', 'Canada'], 1, 'The Directive Principles (Part IV) were inspired by the Constitution of Ireland.', 'EASY'),
          q({ en: 'In which Article are the Fundamental Duties listed?' }, ['Article 32', 'Article 44', 'Article 51A', 'Article 300A'], 2, 'Fundamental Duties are in Part IVA, Article 51A, added by the 42nd Amendment (1976).'),
          q({ en: 'Which Article directs the State to organise village panchayats?' }, ['Article 40', 'Article 44', 'Article 48A', 'Article 50'], 0, 'Article 40, a Directive Principle, asks the State to organise village panchayats as units of self-government.'),
        ],
      },
    ],
  },
  {
    slug: 'kerala-history',
    name: { en: 'Kerala History and Renaissance', ml: 'കേരള ചരിത്രവും നവോത്ഥാനവും' },
    topics: [
      {
        slug: 'kerala-renaissance',
        name: { en: 'Kerala Renaissance', ml: 'കേരള നവോത്ഥാനം' },
        notes: { slug: 'psc-kerala-renaissance-notes', title: { en: 'Kerala Renaissance: notes', ml: 'കേരള നവോത്ഥാനം: കുറിപ്പുകൾ' }, description: 'Reformers, organisations and temple-entry struggles', body: KERALA_RENAISSANCE },
        questions: [
          q({ en: 'Who consecrated the Shiva idol at Aruvippuram in 1888?' }, ['Chattampi Swamikal', 'Sree Narayana Guru', 'Ayyankali', 'Vagbhatananda'], 1, 'Sree Narayana Guru consecrated the Shiva idol at Aruvippuram in 1888, challenging caste rules on who could consecrate idols.', 'EASY'),
          q({ en: 'Who led the Guruvayur Satyagraha (1931–32)?' }, ['K. Kelappan', 'T. K. Madhavan', 'Mannathu Padmanabhan', 'C. Kesavan'], 0, 'K. Kelappan led the Guruvayur Satyagraha for temple entry; A. K. Gopalan was a volunteer leader.'),
          q({ en: 'In which year was the Temple Entry Proclamation issued in Travancore?' }, ['1924', '1931', '1936', '1947'], 2, 'Sree Chithira Thirunal issued the Temple Entry Proclamation on 12 November 1936.'),
          q({ en: 'Which organisation did Ayyankali found in 1907?' }, ['SNDP Yogam', 'Nair Service Society', 'Sadhu Jana Paripalana Sangham', 'Yogakshema Sabha'], 2, 'Ayyankali founded the Sadhu Jana Paripalana Sangham in 1907 to fight for the rights of the depressed classes.'),
        ],
      },
      {
        slug: 'formation-of-kerala',
        name: { en: 'Formation of Kerala', ml: 'കേരള സംസ്ഥാന രൂപീകരണം' },
        notes: { slug: 'psc-formation-of-kerala-notes', title: { en: 'Formation of Kerala: notes', ml: 'കേരള സംസ്ഥാന രൂപീകരണം: കുറിപ്പുകൾ' }, description: 'States Reorganisation, first government and districts', body: FORMATION_OF_KERALA },
        questions: [
          q({ en: 'On which date was the state of Kerala formed?', ml: 'കേരള സംസ്ഥാനം രൂപീകരിച്ചത് എന്ന്?' }, ['15 August 1947', '26 January 1950', '1 November 1956', '5 April 1957'], 2, 'Kerala was formed on 1 November 1956 under the States Reorganisation Act, 1956.', 'EASY'),
          q({ en: 'Who was the first Chief Minister of Kerala?' }, ['Pattom A. Thanu Pillai', 'E. M. S. Namboodiripad', 'R. Sankar', 'C. Achutha Menon'], 1, 'E. M. S. Namboodiripad became the first Chief Minister on 5 April 1957.', 'EASY'),
          q({ en: 'Which is the youngest district of Kerala?' }, ['Wayanad', 'Pathanamthitta', 'Idukki', 'Kasaragod'], 3, 'Kasaragod, formed in 1984, is the youngest of Kerala\'s 14 districts.'),
        ],
      },
    ],
  },
  {
    slug: 'geography',
    name: { en: 'Geography', ml: 'ഭൂമിശാസ്ത്രം' },
    topics: [
      {
        slug: 'kerala-geography',
        name: { en: 'Geography of Kerala', ml: 'കേരളത്തിന്റെ ഭൂമിശാസ്ത്രം' },
        notes: { slug: 'psc-kerala-geography-notes', title: { en: 'Geography of Kerala: notes', ml: 'കേരളത്തിന്റെ ഭൂമിശാസ്ത്രം: കുറിപ്പുകൾ' }, description: 'Rivers, peaks, passes and lakes', body: KERALA_GEOGRAPHY },
        questions: [
          q({ en: 'Which is the longest river in Kerala?', ml: 'കേരളത്തിലെ ഏറ്റവും നീളം കൂടിയ നദി ഏത്?' }, ['Bharathapuzha', 'Pamba', 'Periyar', 'Chaliyar'], 2, 'Periyar, about 244 km long, is the longest river in Kerala. Bharathapuzha is second.', 'EASY'),
          q({ en: 'Which is the highest peak in Kerala?' }, ['Anamudi', 'Agasthyamala', 'Chembra', 'Meesapulimala'], 0, 'Anamudi (2,695 m) in Idukki district is the highest peak in Kerala and in South India.', 'EASY'),
          q({ en: 'How many rivers in Kerala flow towards the east?' }, ['2', '3', '4', '41'], 1, 'Three rivers flow east: Kabini, Bhavani and Pambar. The other 41 flow west.'),
          q({ en: 'Which is the largest freshwater lake in Kerala?' }, ['Vembanad', 'Ashtamudi', 'Sasthamkotta', 'Pookode'], 2, 'Sasthamkotta in Kollam district is the largest freshwater lake. Vembanad is the largest lake overall.'),
        ],
      },
    ],
  },
  {
    slug: 'general-science',
    name: { en: 'General Science', ml: 'പൊതു ശാസ്ത്രം' },
    topics: [
      {
        slug: 'vitamins',
        name: { en: 'Vitamins and Deficiency Diseases', ml: 'ജീവകങ്ങളും അപര്യാപ്തതാ രോഗങ്ങളും' },
        notes: { slug: 'psc-vitamins-notes', title: { en: 'Vitamins: notes', ml: 'ജീവകങ്ങൾ: കുറിപ്പുകൾ' }, description: 'Fat- and water-soluble vitamins and their deficiency diseases', body: VITAMINS },
        questions: [
          q({ en: 'Scurvy is caused by the deficiency of which vitamin?' }, ['Vitamin A', 'Vitamin B1', 'Vitamin C', 'Vitamin D'], 2, 'Lack of vitamin C (ascorbic acid) causes scurvy, with bleeding gums.', 'EASY'),
          q({ en: 'Which vitamin is made in the skin in the presence of sunlight?' }, ['Vitamin A', 'Vitamin C', 'Vitamin D', 'Vitamin K'], 2, 'The skin makes vitamin D when exposed to sunlight. Its lack causes rickets in children.', 'EASY'),
          q({ en: 'Night blindness is caused by the deficiency of which vitamin?' }, ['Vitamin A', 'Vitamin B12', 'Vitamin E', 'Vitamin K'], 0, 'Vitamin A deficiency causes night blindness and xerophthalmia.', 'EASY'),
        ],
      },
    ],
  },
  {
    slug: 'arithmetic',
    name: { en: 'Simple Arithmetic and Mental Ability', ml: 'ലഘുഗണിതവും മാനസികശേഷിയും' },
    topics: [
      {
        slug: 'percentage',
        name: { en: 'Percentage', ml: 'ശതമാനം' },
        notes: { slug: 'psc-percentage-notes', title: { en: 'Percentage: notes', ml: 'ശതമാനം: കുറിപ്പുകൾ' }, description: 'Formulas, worked examples and shortcuts', body: PERCENTAGE },
        questions: [
          q({ en: 'What is 25% of 480?' }, ['96', '120', '125', '144'], 1, '480 × 25 / 100 = 120. Shortcut: 25% is one quarter, and 480 ÷ 4 = 120.', 'EASY'),
          q({ en: 'The price of a book rises from ₹200 to ₹250. What is the percentage increase?' }, ['20%', '25%', '30%', '50%'], 1, 'Increase = 50. Percentage increase = 50 / 200 × 100 = 25%. Always divide by the original value.'),
        ],
      },
      {
        slug: 'simple-interest',
        name: { en: 'Simple Interest', ml: 'സാധാരണ പലിശ' },
        notes: { slug: 'psc-simple-interest-notes', title: { en: 'Simple Interest: notes', ml: 'സാധാരണ പലിശ: കുറിപ്പുകൾ' }, description: 'SI = PRT/100 with worked examples', body: SIMPLE_INTEREST },
        questions: [
          q({ en: 'What is the simple interest on ₹5,000 at 8% per year for 3 years?' }, ['₹1,000', '₹1,200', '₹1,500', '₹4,000'], 1, 'SI = 5000 × 8 × 3 / 100 = ₹1,200.', 'EASY'),
          q({ en: 'At what rate of simple interest will a sum double itself in 10 years?' }, ['5%', '8%', '10%', '20%'], 2, 'To double, SI must equal the principal in 10 years, so R = 100 / 10 = 10% per year.'),
        ],
      },
    ],
  },
  {
    slug: 'computer-basics',
    name: { en: 'Computer Basics', ml: 'കമ്പ്യൂട്ടർ പരിജ്ഞാനം' },
    topics: [
      {
        slug: 'computer-fundamentals',
        name: { en: 'Computer Fundamentals', ml: 'കമ്പ്യൂട്ടർ അടിസ്ഥാനങ്ങൾ' },
        notes: { slug: 'psc-computer-fundamentals-notes', title: { en: 'Computer Fundamentals: notes', ml: 'കമ്പ്യൂട്ടർ അടിസ്ഥാനങ്ങൾ: കുറിപ്പുകൾ' }, description: 'Parts, memory, units, software and history', body: COMPUTER_BASICS },
        questions: [
          q({ en: 'How many bits make one byte?' }, ['4', '8', '16', '1024'], 1, 'One byte is 8 bits. 1 KB is 1024 bytes.', 'EASY'),
          q({ en: 'Which type of memory loses its contents when the power is switched off?' }, ['ROM', 'Hard disk', 'RAM', 'Pen drive'], 2, 'RAM is volatile memory: its contents are lost when power is off. ROM and storage devices keep their data.', 'EASY'),
          q({ en: 'Who is known as the father of the computer?' }, ['Alan Turing', 'Charles Babbage', 'John von Neumann', 'Blaise Pascal'], 1, 'Charles Babbage designed the Analytical Engine and is called the father of the computer.', 'EASY'),
        ],
      },
    ],
  },
  { slug: 'general-knowledge', name: { en: 'General Knowledge', ml: 'പൊതുവിജ്ഞാനം' }, topics: [] },
  { slug: 'english', name: { en: 'English', ml: 'ഇംഗ്ലീഷ്' }, topics: [] },
  { slug: 'malayalam', name: { en: 'Malayalam', ml: 'മലയാളം' }, topics: [] },
  { slug: 'current-affairs', name: { en: 'Current Affairs', ml: 'ആനുകാലികം' }, topics: [] },
];
