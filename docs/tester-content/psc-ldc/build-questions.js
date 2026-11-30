// Source of questions.csv. Edit here, then run:  node docs/tester-content/psc-ldc/build-questions.js
// Row: [stem_en, stem_ml, options_en, options_ml or 0, difficulty, explanation_en, explanation_ml]
// The FIRST option is the correct one; the script moves it to a rotating position.
const fs = require('fs');
const path = require('path');

const E = 'EASY';
const M = 'MEDIUM';
const H = 'HARD';

const chapters = [
  ['General Knowledge', 'National Symbols of India', [
    ['How many spokes does the Ashoka Chakra in the National Flag have?', 'ദേശീയ പതാകയിലെ അശോകചക്രത്തിന് എത്ര ആരക്കാലുകളുണ്ട്?', ['24', '22', '26', '28'], 0, E, 'The Ashoka Chakra has 24 spokes.', 'അശോകചക്രത്തിന് 24 ആരക്കാലുകളുണ്ട്.'],
    ['What is the ratio of the length to the width of the Indian National Flag?', 'ദേശീയ പതാകയുടെ നീളവും വീതിയും തമ്മിലുള്ള അനുപാതം എത്ര?', ['3:2', '2:1', '4:3', '5:3'], 0, E, 'The flag is made in the ratio 3:2.', 'പതാകയുടെ അനുപാതം 3:2 ആണ്.'],
    ['The National Emblem of India is taken from the Lion Capital at which place?', 'ഇന്ത്യയുടെ ദേശീയ ചിഹ്നം ഏത് സ്ഥലത്തെ സിംഹസ്തംഭത്തിൽ നിന്നാണ്?', ['Sarnath', 'Sanchi', 'Bodh Gaya', 'Lumbini'], ['സാരനാഥ്', 'സാഞ്ചി', 'ബോധ്ഗയ', 'ലുംബിനി'], E, 'It is adapted from the Lion Capital of Ashoka at Sarnath.', 'സാരനാഥിലെ അശോകസ്തംഭത്തിൽ നിന്നാണ് ഇത് സ്വീകരിച്ചത്.'],
    ['"Satyameva Jayate" is taken from which text?', '"സത്യമേവ ജയതേ" ഏത് ഗ്രന്ഥത്തിൽ നിന്നാണ്?', ['Mundaka Upanishad', 'Rigveda', 'Bhagavad Gita', 'Katha Upanishad'], ['മുണ്ഡകോപനിഷത്ത്', 'ഋഗ്വേദം', 'ഭഗവദ്ഗീത', 'കഠോപനിഷത്ത്'], M, 'The motto comes from the Mundaka Upanishad.', 'ഈ വാക്യം മുണ്ഡകോപനിഷത്തിൽ നിന്നാണ്.'],
    ['Who wrote the National Song "Vande Mataram"?', 'ദേശീയ ഗീതമായ "വന്ദേമാതരം" രചിച്ചത് ആര്?', ['Bankim Chandra Chatterjee', 'Rabindranath Tagore', 'Muhammad Iqbal', 'Sarojini Naidu'], ['ബങ്കിം ചന്ദ്ര ചാറ്റർജി', 'രവീന്ദ്രനാഥ ടാഗോർ', 'മുഹമ്മദ് ഇഖ്ബാൽ', 'സരോജിനി നായിഡു'], E, 'Vande Mataram is from Bankim Chandra Chatterjee\'s novel Anandamath.', 'ബങ്കിം ചന്ദ്ര ചാറ്റർജിയുടെ ആനന്ദമഠത്തിൽ നിന്നാണ് വന്ദേമാതരം.'],
    ['On which date was "Jana Gana Mana" adopted as the National Anthem?', '"ജനഗണമന" ദേശീയ ഗാനമായി അംഗീകരിച്ചത് എന്ന്?', ['24 January 1950', '26 January 1950', '15 August 1947', '26 November 1949'], ['1950 ജനുവരി 24', '1950 ജനുവരി 26', '1947 ഓഗസ്റ്റ് 15', '1949 നവംബർ 26'], M, 'The Constituent Assembly adopted it on 24 January 1950.', '1950 ജനുവരി 24-ന് ഭരണഘടനാ നിർമ്മാണസഭ അംഗീകരിച്ചു.'],
    ['What is the National Tree of India?', 'ഇന്ത്യയുടെ ദേശീയ വൃക്ഷം ഏത്?', ['Banyan', 'Peepal', 'Neem', 'Coconut palm'], ['പേരാൽ', 'അരയാൽ', 'വേപ്പ്', 'തെങ്ങ്'], E, 'The banyan is the National Tree.', 'പേരാലാണ് ദേശീയ വൃക്ഷം.'],
    ['What is the National Aquatic Animal of India?', 'ഇന്ത്യയുടെ ദേശീയ ജലജീവി ഏത്?', ['River dolphin', 'Blue whale', 'Olive ridley turtle', 'Gharial'], ['നദി ഡോൾഫിൻ', 'നീലത്തിമിംഗിലം', 'ഒലിവ് റിഡ്‌ലി കടലാമ', 'ഘരിയാൽ'], E, 'The river dolphin was declared the National Aquatic Animal.', 'നദി ഡോൾഫിനാണ് ദേശീയ ജലജീവി.'],
    ['The National Calendar of India is based on which era?', 'ഇന്ത്യയുടെ ദേശീയ പഞ്ചാംഗം ഏത് വർഷഗണനയെ അടിസ്ഥാനമാക്കിയുള്ളതാണ്?', ['Saka era', 'Vikram era', 'Kollam era', 'Gupta era'], ['ശകവർഷം', 'വിക്രമവർഷം', 'കൊല്ലവർഷം', 'ഗുപ്തവർഷം'], M, 'The Saka calendar was adopted on 22 March 1957.', '1957 മാർച്ച് 22-ന് ശകവർഷം സ്വീകരിച്ചു.'],
    ['The design of the National Flag is based on a flag designed by whom?', 'ദേശീയ പതാകയുടെ രൂപകല്പന ആരുടെ പതാകയെ അടിസ്ഥാനമാക്കിയുള്ളതാണ്?', ['Pingali Venkayya', 'Madam Cama', 'Jawaharlal Nehru', 'Nandalal Bose'], ['പിംഗളി വെങ്കയ്യ', 'മാഡം കാമ', 'ജവഹർലാൽ നെഹ്റു', 'നന്ദലാൽ ബോസ്'], M, 'The flag developed from Pingali Venkayya\'s design.', 'പിംഗളി വെങ്കയ്യയുടെ രൂപകല്പനയിൽ നിന്നാണ് പതാക രൂപപ്പെട്ടത്.'],
  ]],
  ['General Knowledge', 'Important Days', [
    ['World Environment Day is observed on:', 'ലോക പരിസ്ഥിതി ദിനം ആചരിക്കുന്നത്:', ['5 June', '22 April', '21 March', '16 September'], ['ജൂൺ 5', 'ഏപ്രിൽ 22', 'മാർച്ച് 21', 'സെപ്റ്റംബർ 16'], E, 'World Environment Day is on 5 June.', 'ജൂൺ 5 ആണ് ലോക പരിസ്ഥിതി ദിനം.'],
    ['National Science Day in India marks the discovery of:', 'ദേശീയ ശാസ്ത്ര ദിനം ഏത് കണ്ടുപിടിത്തത്തിന്റെ ഓർമ്മയാണ്?', ['The Raman Effect', 'Zero', 'The Chandrasekhar limit', 'Boson statistics'], ['രാമൻ പ്രഭാവം', 'പൂജ്യം', 'ചന്ദ്രശേഖർ പരിധി', 'ബോസോൺ സിദ്ധാന്തം'], M, 'C. V. Raman announced the effect on 28 February 1928.', '1928 ഫെബ്രുവരി 28-നാണ് സി. വി. രാമൻ ഇത് പ്രഖ്യാപിച്ചത്.'],
    ['Reading Day in Kerala is observed in memory of:', 'കേരളത്തിൽ വായനാ ദിനം ആരുടെ സ്മരണയ്ക്കാണ്?', ['P. N. Panicker', 'Vallathol', 'Kumaran Asan', 'S. K. Pottekkatt'], ['പി. എൻ. പണിക്കർ', 'വള്ളത്തോൾ', 'കുമാരനാശാൻ', 'എസ്. കെ. പൊറ്റെക്കാട്ട്'], E, '19 June honours P. N. Panicker, founder of the library movement in Kerala.', 'ഗ്രന്ഥശാലാ പ്രസ്ഥാനത്തിന്റെ നായകൻ പി. എൻ. പണിക്കരുടെ ഓർമ്മയാണ് ജൂൺ 19.'],
    ['Kerala Piravi is celebrated on:', 'കേരളപ്പിറവി ആഘോഷിക്കുന്നത്:', ['1 November', '1 August', '26 January', '1 May'], ['നവംബർ 1', 'ഓഗസ്റ്റ് 1', 'ജനുവരി 26', 'മേയ് 1'], E, 'Kerala state was formed on 1 November 1956.', '1956 നവംബർ 1-ന് കേരളം രൂപീകൃതമായി.'],
    ['National Youth Day marks the birth anniversary of:', 'ദേശീയ യുവജന ദിനം ആരുടെ ജന്മദിനമാണ്?', ['Swami Vivekananda', 'Bhagat Singh', 'Subhas Chandra Bose', 'A. P. J. Abdul Kalam'], ['സ്വാമി വിവേകാനന്ദൻ', 'ഭഗത് സിങ്', 'സുഭാഷ് ചന്ദ്ര ബോസ്', 'എ. പി. ജെ. അബ്ദുൽ കലാം'], E, '12 January is Swami Vivekananda\'s birthday.', 'ജനുവരി 12 സ്വാമി വിവേകാനന്ദന്റെ ജന്മദിനമാണ്.'],
    ['Constitution Day is observed on:', 'ഭരണഘടനാ ദിനം ആചരിക്കുന്നത്:', ['26 November', '26 January', '10 December', '25 January'], ['നവംബർ 26', 'ജനുവരി 26', 'ഡിസംബർ 10', 'ജനുവരി 25'], E, 'The Constitution was adopted on 26 November 1949.', '1949 നവംബർ 26-ന് ഭരണഘടന അംഗീകരിച്ചു.'],
    ['Human Rights Day is observed on:', 'മനുഷ്യാവകാശ ദിനം:', ['10 December', '24 October', '8 March', '20 November'], ['ഡിസംബർ 10', 'ഒക്ടോബർ 24', 'മാർച്ച് 8', 'നവംബർ 20'], M, 'The Universal Declaration of Human Rights was adopted on 10 December 1948.', '1948 ഡിസംബർ 10-ന് സാർവത്രിക മനുഷ്യാവകാശ പ്രഖ്യാപനം അംഗീകരിച്ചു.'],
    ['Teachers\' Day in India is the birthday of:', 'ഇന്ത്യയിലെ അധ്യാപക ദിനം ആരുടെ ജന്മദിനമാണ്?', ['Dr. S. Radhakrishnan', 'Dr. Rajendra Prasad', 'Dr. Zakir Husain', 'Maulana Azad'], ['ഡോ. എസ്. രാധാകൃഷ്ണൻ', 'ഡോ. രാജേന്ദ്ര പ്രസാദ്', 'ഡോ. സാക്കിർ ഹുസൈൻ', 'മൗലാന ആസാദ്'], E, '5 September is Dr. S. Radhakrishnan\'s birthday.', 'സെപ്റ്റംബർ 5 ഡോ. എസ്. രാധാകൃഷ്ണന്റെ ജന്മദിനമാണ്.'],
    ['World Health Day falls on:', 'ലോകാരോഗ്യ ദിനം:', ['7 April', '1 December', '24 March', '31 May'], ['ഏപ്രിൽ 7', 'ഡിസംബർ 1', 'മാർച്ച് 24', 'മേയ് 31'], M, '7 April marks the founding of the World Health Organization in 1948.', '1948-ൽ ലോകാരോഗ്യ സംഘടന നിലവിൽ വന്ന ദിനമാണ് ഏപ്രിൽ 7.'],
    ['National Voters\' Day is observed on:', 'ദേശീയ സമ്മതിദായക ദിനം:', ['25 January', '15 September', '2 October', '21 April'], ['ജനുവരി 25', 'സെപ്റ്റംബർ 15', 'ഒക്ടോബർ 2', 'ഏപ്രിൽ 21'], M, 'The Election Commission was set up on 25 January 1950.', '1950 ജനുവരി 25-ന് തിരഞ്ഞെടുപ്പ് കമ്മീഷൻ നിലവിൽ വന്നു.'],
  ]],
  ['English', 'Tenses', [
    ['She ___ in this office since 2019.', '', ['has been working', 'is working', 'works', 'was working'], 0, M, '"Since 2019" up to now needs the present perfect continuous.', '"since" ഉള്ളതിനാൽ present perfect continuous.'],
    ['The sun ___ in the east.', '', ['rises', 'is rising', 'rose', 'has risen'], 0, E, 'A general truth takes the simple present.', 'പൊതുസത്യത്തിന് simple present.'],
    ['The train ___ before we reached the station.', '', ['had left', 'has left', 'leaves', 'was leaving'], 0, M, 'The earlier of two past actions takes the past perfect.', 'ആദ്യം നടന്ന കാര്യത്തിന് past perfect.'],
    ['If it ___ tomorrow, we will cancel the trip.', '', ['rains', 'will rain', 'rained', 'would rain'], 0, M, 'After "if", the present tense shows future meaning.', '"if" കഴിഞ്ഞ് present tense.'],
    ['I ___ him yesterday.', '', ['met', 'have met', 'had been meeting', 'meet'], 0, E, '"Yesterday" is a finished time, so use the simple past.', '"yesterday" ഉള്ളതിനാൽ simple past.'],
    ['Look! The children ___ in the garden.', '', ['are playing', 'play', 'played', 'have played'], 0, E, '"Look!" points to an action happening now.', 'ഇപ്പോൾ നടക്കുന്ന പ്രവൃത്തി.'],
    ['By next June, he ___ his course.', '', ['will have completed', 'completes', 'completed', 'has completed'], 0, H, '"By next June" needs the future perfect.', '"By next June" എന്നതിന് future perfect.'],
    ['While I ___, the phone rang.', '', ['was cooking', 'cooked', 'am cooking', 'have cooked'], 0, M, 'A longer action interrupted in the past takes the past continuous.', 'തടസ്സപ്പെട്ട പ്രവൃത്തിക്ക് past continuous.'],
    ['We ___ just ___ our lunch.', '', ['have, finished', 'did, finish', 'are, finished', 'had, finish'], 0, E, '"Just" with a result now takes the present perfect.', '"just" ഉള്ളതിനാൽ present perfect.'],
    ['If I ___ rich, I would build a library.', '', ['were', 'am', 'will be', 'have been'], 0, H, 'An imaginary present condition uses "were".', 'സാങ്കല്പിക അവസ്ഥയ്ക്ക് "were".'],
  ]],
  ['English', 'Articles and Prepositions', [
    ['He waited for ___ hour.', '', ['an', 'a', 'the', 'no article'], 0, E, '"Hour" begins with a vowel sound.', '"hour" സ്വരശബ്ദത്തിൽ തുടങ്ങുന്നു.'],
    ['She studies at ___ university in Kerala.', '', ['a', 'an', 'the', 'no article'], 0, M, '"University" begins with a "yu" consonant sound.', '"university" വ്യഞ്ജനശബ്ദത്തിൽ തുടങ്ങുന്നു.'],
    ['___ Ganga is a sacred river.', '', ['The', 'A', 'An', 'No article'], 0, E, 'Names of rivers take "the".', 'നദികളുടെ പേരിന് "the".'],
    ['The meeting is ___ Monday.', '', ['on', 'in', 'at', 'by'], 0, E, 'Days take "on".', 'ദിവസങ്ങൾക്ക് "on".'],
    ['He is good ___ mathematics.', '', ['at', 'in', 'on', 'with'], 0, M, 'The usual phrase is "good at".', '"good at" ആണ് ശരിയായ പ്രയോഗം.'],
    ['I have known her ___ ten years.', '', ['for', 'since', 'from', 'in'], 0, E, 'A length of time takes "for".', 'ദൈർഘ്യത്തിന് "for".'],
    ['The child is afraid ___ dogs.', '', ['of', 'from', 'with', 'by'], 0, E, 'The phrase is "afraid of".', '"afraid of" ആണ് ശരി.'],
    ['India became free ___ 1947.', '', ['in', 'on', 'at', 'since'], 0, E, 'Years take "in".', 'വർഷത്തിന് "in".'],
    ['She is married ___ a teacher.', '', ['to', 'with', 'by', 'for'], 0, M, 'The phrase is "married to".', '"married to" ആണ് ശരി.'],
    ['He is ___ honest man.', '', ['an', 'a', 'the', 'no article'], 0, E, 'The "h" in "honest" is silent.', '"honest"-ലെ "h" ഉച്ചരിക്കില്ല.'],
  ]],
  ['Malayalam', 'Opposites and Synonyms', [
    ['"ആരോഹണം" എന്നതിന്റെ വിപരീതപദം ഏത്?', '', ['അവരോഹണം', 'അനാരോഹണം', 'പ്രത്യാരോഹണം', 'അധിരോഹണം'], 0, E, 'The opposite of ആരോഹണം is അവരോഹണം.', 'ആരോഹണം × അവരോഹണം.'],
    ['"കൃതജ്ഞത" എന്നതിന്റെ വിപരീതപദം ഏത്?', '', ['കൃതഘ്നത', 'അജ്ഞത', 'വിജ്ഞത', 'സുജ്ഞത'], 0, M, 'The opposite of കൃതജ്ഞത is കൃതഘ്നത.', 'കൃതജ്ഞത × കൃതഘ്നത.'],
    ['"സുഗമം" എന്നതിന്റെ വിപരീതപദം ഏത്?', '', ['ദുർഗമം', 'അഗമം', 'നിർഗമം', 'സംഗമം'], 0, E, 'The opposite of സുഗമം is ദുർഗമം.', 'സുഗമം × ദുർഗമം.'],
    ['"ഉദയം" എന്നതിന്റെ വിപരീതപദം ഏത്?', '', ['അസ്തമയം', 'പ്രഭാതം', 'മധ്യാഹ്നം', 'ഉന്നയം'], 0, E, 'The opposite of ഉദയം is അസ്തമയം.', 'ഉദയം × അസ്തമയം.'],
    ['"സൂര്യൻ" എന്നതിന്റെ പര്യായം അല്ലാത്തത് ഏത്?', '', ['ഇന്ദു', 'ആദിത്യൻ', 'ഭാസ്കരൻ', 'ദിനകരൻ'], 0, M, 'ഇന്ദു means the moon.', 'ഇന്ദു എന്നാൽ ചന്ദ്രൻ.'],
    ['"താമര" എന്നതിന്റെ പര്യായം ഏത്?', '', ['പങ്കജം', 'മന്ദാരം', 'കുമുദം', 'ചമ്പകം'], 0, E, 'പങ്കജം is a word for lotus.', 'പങ്കജം താമരയുടെ പര്യായമാണ്.'],
    ['"ജലം" എന്നതിന്റെ പര്യായം ഏത്?', '', ['സലിലം', 'അനിലം', 'അനലം', 'ഗഗനം'], 0, M, 'സലിലം means water; അനിലം is wind and അനലം is fire.', 'സലിലം = ജലം; അനിലൻ = കാറ്റ്, അനലൻ = തീ.'],
    ['"ഗജം" എന്ന വാക്കിന്റെ അർത്ഥം:', '', ['ആന', 'കുതിര', 'സിംഹം', 'പശു'], 0, E, 'ഗജം means elephant.', 'ഗജം = ആന.'],
    ['"ഭൂമി" എന്നതിന്റെ പര്യായം ഏത്?', '', ['ധരണി', 'തരണി', 'സരണി', 'രജനി'], 0, H, 'ധരണി is earth; തരണി is the sun, സരണി a path, രജനി night.', 'ധരണി = ഭൂമി; തരണി = സൂര്യൻ, സരണി = വഴി, രജനി = രാത്രി.'],
    ['"ലാഭം" എന്നതിന്റെ വിപരീതപദം ഏത്?', '', ['നഷ്ടം', 'ലോഭം', 'ക്ഷോഭം', 'ദോഷം'], 0, E, 'The opposite of ലാഭം is നഷ്ടം.', 'ലാഭം × നഷ്ടം.'],
  ]],
  ['Malayalam', 'Gender and Number', [
    ['"കവി" എന്നതിന്റെ സ്ത്രീലിംഗം ഏത്?', '', ['കവയിത്രി', 'കവിണി', 'കവിത', 'കവിനി'], 0, E, 'The feminine of കവി is കവയിത്രി.', 'കവി – കവയിത്രി.'],
    ['"വിദ്വാൻ" എന്നതിന്റെ സ്ത്രീലിംഗം ഏത്?', '', ['വിദുഷി', 'വിദ്വാനി', 'വിദ്യ', 'വിധവ'], 0, M, 'The feminine of വിദ്വാൻ is വിദുഷി.', 'വിദ്വാൻ – വിദുഷി.'],
    ['"സാമ്രാട്ട്" എന്നതിന്റെ സ്ത്രീലിംഗം ഏത്?', '', ['സാമ്രാജ്ഞി', 'സാമ്രാട്ടി', 'സമ്രാജം', 'രാജകുമാരി'], 0, M, 'The feminine of സാമ്രാട്ട് is സാമ്രാജ്ഞി.', 'സാമ്രാട്ട് – സാമ്രാജ്ഞി.'],
    ['താഴെ പറയുന്നവയിൽ നപുംസകലിംഗം ഏത്?', '', ['മരം', 'നടൻ', 'അമ്മ', 'രാജാവ്'], 0, E, 'മരം is neither male nor female.', 'മരം ആണോ പെണ്ണോ അല്ല.'],
    ['"അധ്യാപകർ" ഏത് ബഹുവചനമാണ്?', '', ['അലിംഗ ബഹുവചനം', 'സലിംഗ ബഹുവചനം', 'നപുംസക ബഹുവചനം', 'ഏകവചനം'], 0, H, 'അധ്യാപകർ can include men and women.', 'സ്ത്രീകളും പുരുഷന്മാരും ഉൾപ്പെടാം.'],
    ['പൂജക ബഹുവചനത്തിന് ഉദാഹരണം ഏത്?', '', ['സ്വാമികൾ', 'മരങ്ങൾ', 'പുസ്തകങ്ങൾ', 'കുട്ടികൾ'], 0, M, 'സ്വാമികൾ shows respect for one person.', 'ബഹുമാനം കാണിക്കാൻ ഉപയോഗിക്കുന്നു.'],
    ['സലിംഗ ബഹുവചനത്തിന് ഉദാഹരണം ഏത്?', '', ['സ്ത്രീകൾ', 'ജനങ്ങൾ', 'അധ്യാപകർ', 'മനുഷ്യർ'], 0, H, 'സ്ത്രീകൾ shows the gender.', 'സ്ത്രീകൾ എന്നതിൽ ലിംഗം വ്യക്തമാണ്.'],
    ['"നടൻ" എന്നതിന്റെ സ്ത്രീലിംഗം ഏത്?', '', ['നടി', 'നടത്തി', 'നർത്തകൻ', 'നാടകം'], 0, E, 'The feminine of നടൻ is നടി.', 'നടൻ – നടി.'],
    ['"മരം" എന്നതിന്റെ ബഹുവചനം:', '', ['മരങ്ങൾ', 'മരന്മാർ', 'മരർ', 'മരക്കാർ'], 0, E, 'Neuter nouns take കൾ: മരങ്ങൾ.', 'നപുംസക നാമങ്ങൾക്ക് "കൾ" ചേരും.'],
    ['"അധ്യാപിക" ഏത് ലിംഗമാണ്?', '', ['സ്ത്രീലിംഗം', 'പുല്ലിംഗം', 'നപുംസകലിംഗം', 'അലിംഗം'], 0, E, 'അധ്യാപിക is a woman teacher.', 'അധ്യാപിക സ്ത്രീലിംഗമാണ്.'],
  ]],
  ['Simple Arithmetic and Mental Ability', 'Ratio and Proportion', [
    ['Simplify the ratio 45 : 60.', '45 : 60 എന്ന അംശബന്ധം ലളിതമാക്കുക.', ['3 : 4', '4 : 5', '2 : 3', '5 : 6'], 0, E, 'Divide both by 15.', 'രണ്ടിനെയും 15 കൊണ്ട് ഹരിക്കുക.'],
    ['If 4 : 7 = 12 : x, then x is:', '4 : 7 = 12 : x ആണെങ്കിൽ x:', ['21', '15', '18', '28'], 0, E, '4x = 84, so x = 21.', '4x = 84, x = 21.'],
    ['Rs 600 is shared in the ratio 2 : 3. The larger share is:', '600 രൂപ 2 : 3 ആയി ഭാഗിച്ചാൽ വലിയ ഭാഗം:', ['Rs 360', 'Rs 240', 'Rs 300', 'Rs 400'], 0, E, '600 × 3 / 5 = 360.', '600 × 3 / 5 = 360.'],
    ['A : B = 2 : 3 and B : C = 4 : 5. Then A : C is:', 'A : B = 2 : 3, B : C = 4 : 5 എങ്കിൽ A : C:', ['8 : 15', '2 : 5', '6 : 15', '4 : 5'], 0, M, '(2/3) × (4/5) = 8/15.', '(2/3) × (4/5) = 8/15.'],
    ['Boys and girls in a class are in the ratio 5 : 4. If there are 20 girls, the number of boys is:', 'ആൺകുട്ടികളും പെൺകുട്ടികളും 5 : 4. പെൺകുട്ടികൾ 20 എങ്കിൽ ആൺകുട്ടികൾ:', ['25', '16', '24', '30'], 0, E, 'One part is 5, so boys are 25.', 'ഒരു ഭാഗം 5; 5 × 5 = 25.'],
    ['The fourth proportional to 3, 5 and 9 is:', '3, 5, 9 എന്നിവയുടെ നാലാം അനുപാതം:', ['15', '12', '18', '27'], 0, M, '3x = 45, so x = 15.', '3x = 45, x = 15.'],
    ['The mean proportional between 4 and 16 is:', '4, 16 എന്നിവയുടെ മധ്യ അനുപാതം:', ['8', '10', '12', '6'], 0, M, 'The square root of 4 × 16 is 8.', '√64 = 8.'],
    ['Two numbers are in the ratio 3 : 5 and their sum is 64. The smaller number is:', 'രണ്ട് സംഖ്യകൾ 3 : 5, തുക 64. ചെറിയ സംഖ്യ:', ['24', '40', '32', '18'], 0, M, 'One part is 64 / 8 = 8, so 3 × 8 = 24.', '64 / 8 = 8; 3 × 8 = 24.'],
    ['Rs 1,200 is shared among A, B and C in the ratio 1 : 2 : 3. B gets:', '1200 രൂപ A, B, C എന്നിവർക്ക് 1 : 2 : 3. B-ക്ക്:', ['Rs 400', 'Rs 200', 'Rs 600', 'Rs 300'], 0, M, '1200 × 2 / 6 = 400.', '1200 × 2 / 6 = 400.'],
    ['In 60 litres of milk and water in the ratio 2 : 1, how much water must be added to make it 1 : 1?', '2 : 1 അനുപാതത്തിലുള്ള 60 ലിറ്റർ പാൽ-വെള്ള മിശ്രിതം 1 : 1 ആക്കാൻ എത്ര വെള്ളം ചേർക്കണം?', ['20 litres', '10 litres', '30 litres', '40 litres'], ['20 ലിറ്റർ', '10 ലിറ്റർ', '30 ലിറ്റർ', '40 ലിറ്റർ'], H, 'Milk is 40 and water 20; add 20 litres of water.', 'പാൽ 40, വെള്ളം 20; 20 ലിറ്റർ ചേർക്കണം.'],
  ]],
  ['Simple Arithmetic and Mental Ability', 'Average', [
    ['The average of 10, 20, 30, 40 and 50 is:', '10, 20, 30, 40, 50 എന്നിവയുടെ ശരാശരി:', ['30', '25', '35', '40'], 0, E, '150 / 5 = 30.', '150 / 5 = 30.'],
    ['The average of the first 20 natural numbers is:', 'ആദ്യ 20 എണ്ണൽസംഖ്യകളുടെ ശരാശരി:', ['10.5', '10', '11', '20'], 0, M, '(20 + 1) / 2 = 10.5.', '(20 + 1) / 2 = 10.5.'],
    ['The average of 5 numbers is 18. Their sum is:', '5 സംഖ്യകളുടെ ശരാശരി 18. തുക:', ['90', '23', '80', '100'], 0, E, '18 × 5 = 90.', '18 × 5 = 90.'],
    ['The average of 4 numbers is 15. Three of them are 10, 14 and 20. The fourth is:', '4 സംഖ്യകളുടെ ശരാശരി 15. മൂന്നെണ്ണം 10, 14, 20. നാലാമത്തേത്:', ['16', '15', '14', '18'], 0, M, '60 − 44 = 16.', '60 − 44 = 16.'],
    ['The average of 21, 22, 23, 24 and 25 is:', '21, 22, 23, 24, 25 എന്നിവയുടെ ശരാശരി:', ['23', '22', '24', '22.5'], 0, E, 'For consecutive numbers it is the middle one.', 'തുടർസംഖ്യകളിൽ നടുവിലേത്.'],
    ['The average age of 30 students is 15. With the teacher it becomes 16. The teacher\'s age is:', '30 കുട്ടികളുടെ ശരാശരി വയസ്സ് 15. അധ്യാപകനെ ചേർത്താൽ 16. അധ്യാപകന്റെ വയസ്സ്:', ['46', '45', '31', '40'], 0, H, '31 × 16 − 30 × 15 = 46.', '31 × 16 − 30 × 15 = 46.'],
    ['If each of a set of numbers is increased by 5, the average:', 'ഓരോ സംഖ്യയും 5 കൂടിയാൽ ശരാശരി:', ['increases by 5', 'stays the same', 'increases by 25', 'doubles'], ['5 കൂടും', 'മാറില്ല', '25 കൂടും', 'ഇരട്ടിയാകും'], E, 'Adding k to every value adds k to the average.', 'ശരാശരിയും അത്രതന്നെ കൂടും.'],
    ['A car goes from A to B at 40 km/h and returns at 60 km/h. Its average speed is:', 'ഒരു കാർ 40 km/h-ൽ പോയി 60 km/h-ൽ തിരികെ വരുന്നു. ശരാശരി വേഗം:', ['48 km/h', '50 km/h', '45 km/h', '52 km/h'], 0, H, '2 × 40 × 60 / 100 = 48.', '2 × 40 × 60 / 100 = 48.'],
    ['The average of the first five even numbers is:', 'ആദ്യ അഞ്ച് ഇരട്ടസംഖ്യകളുടെ ശരാശരി:', ['6', '5', '4', '8'], 0, E, '(2+4+6+8+10) / 5 = 6.', '30 / 5 = 6.'],
    ['The average of 6 numbers is 12. If one number, 22, is removed, the new average is:', '6 സംഖ്യകളുടെ ശരാശരി 12. 22 ഒഴിവാക്കിയാൽ പുതിയ ശരാശരി:', ['10', '11', '9', '12'], 0, M, '(72 − 22) / 5 = 10.', '(72 − 22) / 5 = 10.'],
  ]],
  ['General Science', 'Human Diseases', [
    ['Malaria is caused by:', 'മലമ്പനിക്ക് കാരണം:', ['A protozoan', 'A virus', 'A bacterium', 'A fungus'], ['പ്രോട്ടോസോവ', 'വൈറസ്', 'ബാക്ടീരിയ', 'ഫംഗസ്'], E, 'Plasmodium, a protozoan, causes malaria.', 'പ്ലാസ്മോഡിയം എന്ന പ്രോട്ടോസോവയാണ് കാരണം.'],
    ['Dengue fever is spread by which mosquito?', 'ഡെങ്കിപ്പനി പരത്തുന്ന കൊതുക്:', ['Aedes', 'Anopheles', 'Culex', 'Mansonia'], ['ഈഡിസ്', 'അനോഫിലസ്', 'ക്യൂലക്സ്', 'മാൻസോണിയ'], E, 'Aedes mosquitoes spread dengue.', 'ഈഡിസ് കൊതുകാണ് ഡെങ്കി പരത്തുന്നത്.'],
    ['The BCG vaccine protects against:', 'BCG വാക്സിൻ ഏത് രോഗത്തിനെതിരെ?', ['Tuberculosis', 'Polio', 'Measles', 'Hepatitis B'], ['ക്ഷയം', 'പോളിയോ', 'അഞ്ചാംപനി', 'ഹെപ്പറ്റൈറ്റിസ് ബി'], E, 'BCG is given against tuberculosis.', 'ക്ഷയത്തിനെതിരെയാണ് BCG.'],
    ['The Widal test is used to diagnose:', 'വൈഡൽ ടെസ്റ്റ് ഏത് രോഗം കണ്ടെത്താനാണ്?', ['Typhoid', 'Malaria', 'Cholera', 'Tuberculosis'], ['ടൈഫോയ്ഡ്', 'മലമ്പനി', 'കോളറ', 'ക്ഷയം'], M, 'The Widal test checks for typhoid.', 'ടൈഫോയ്ഡ് കണ്ടെത്താനാണ് വൈഡൽ ടെസ്റ്റ്.'],
    ['Leptospirosis (rat fever) is caused by:', 'എലിപ്പനിക്ക് കാരണം:', ['A bacterium', 'A virus', 'A protozoan', 'A worm'], ['ബാക്ടീരിയ', 'വൈറസ്', 'പ്രോട്ടോസോവ', 'വിര'], M, 'Leptospira bacteria cause it.', 'ലെപ്റ്റോസ്പൈറ ബാക്ടീരിയയാണ് കാരണം.'],
    ['The natural host of the Nipah virus is:', 'നിപ വൈറസിന്റെ സ്വാഭാവിക വാഹകർ:', ['Fruit bats', 'Rats', 'Mosquitoes', 'Houseflies'], ['പഴംതീനി വവ്വാലുകൾ', 'എലികൾ', 'കൊതുകുകൾ', 'ഈച്ചകൾ'], E, 'Fruit bats carry the Nipah virus.', 'പഴംതീനി വവ്വാലുകളാണ് വാഹകർ.'],
    ['Which of these is a non-communicable disease?', 'താഴെ പറയുന്നവയിൽ പകരാത്ത രോഗം ഏത്?', ['Diabetes', 'Cholera', 'Measles', 'Tuberculosis'], ['പ്രമേഹം', 'കോളറ', 'അഞ്ചാംപനി', 'ക്ഷയം'], E, 'Diabetes does not spread between people.', 'പ്രമേഹം ഒരാളിൽ നിന്ന് മറ്റൊരാളിലേക്ക് പകരില്ല.'],
    ['AIDS is caused by:', 'എയ്ഡ്സിന് കാരണം:', ['HIV', 'HPV', 'HBV', 'H1N1'], 0, E, 'The human immunodeficiency virus causes AIDS.', 'HIV എന്ന വൈറസാണ് കാരണം.'],
    ['Cholera mainly spreads through:', 'കോളറ പ്രധാനമായും പകരുന്നത്:', ['Contaminated water and food', 'Mosquito bites', 'Air', 'Touch'], ['മലിനമായ വെള്ളവും ഭക്ഷണവും', 'കൊതുകുകടി', 'വായു', 'സ്പർശനം'], E, 'Cholera is a water and food borne disease.', 'ജലജന്യ രോഗമാണ് കോളറ.'],
    ['Which of these diseases is caused by a fungus?', 'ഫംഗസ് മൂലമുണ്ടാകുന്ന രോഗം ഏത്?', ['Ringworm', 'Leprosy', 'Polio', 'Filariasis'], ['വട്ടച്ചൊറി', 'കുഷ്ഠം', 'പോളിയോ', 'മന്ത്'], M, 'Ringworm is a fungal skin infection.', 'വട്ടച്ചൊറി ഫംഗസ് ബാധയാണ്.'],
  ]],
  ['Geography', 'Rivers of India', [
    ['Which is the longest peninsular river of India?', 'ഇന്ത്യയിലെ ഏറ്റവും നീളമുള്ള ഉപദ്വീപീയ നദി:', ['Godavari', 'Krishna', 'Kaveri', 'Mahanadi'], ['ഗോദാവരി', 'കൃഷ്ണ', 'കാവേരി', 'മഹാനദി'], E, 'The Godavari is the longest peninsular river.', 'ഗോദാവരിയാണ് ഏറ്റവും നീളം കൂടിയത്.'],
    ['The Brahmaputra is known in Tibet as:', 'ബ്രഹ്മപുത്ര ടിബറ്റിൽ അറിയപ്പെടുന്നത്:', ['Tsangpo', 'Jamuna', 'Meghna', 'Dihang'], ['സാങ്‌പോ', 'ജമുന', 'മേഘ്ന', 'ദിഹാങ്'], M, 'It is called the Tsangpo in Tibet.', 'ടിബറ്റിൽ സാങ്‌പോ എന്നാണ് പേര്.'],
    ['Which of these rivers flows into the Arabian Sea?', 'അറബിക്കടലിൽ പതിക്കുന്ന നദി:', ['Narmada', 'Mahanadi', 'Godavari', 'Krishna'], ['നർമ്മദ', 'മഹാനദി', 'ഗോദാവരി', 'കൃഷ്ണ'], E, 'The Narmada flows west.', 'നർമ്മദ പടിഞ്ഞാറോട്ട് ഒഴുകുന്നു.'],
    ['The Hirakud Dam is built across the:', 'ഹിരാക്കുഡ് അണക്കെട്ട് ഏത് നദിയിലാണ്?', ['Mahanadi', 'Sutlej', 'Narmada', 'Krishna'], ['മഹാനദി', 'സത്‌ലജ്', 'നർമ്മദ', 'കൃഷ്ണ'], M, 'Hirakud is on the Mahanadi in Odisha.', 'ഒഡീഷയിൽ മഹാനദിയിലാണ് ഹിരാക്കുഡ്.'],
    ['Which river is called the "Sorrow of Bihar"?', '"ബിഹാറിന്റെ ദുഃഖം" എന്നറിയപ്പെടുന്ന നദി:', ['Kosi', 'Damodar', 'Son', 'Gandak'], ['കോസി', 'ദാമോദർ', 'സോൺ', 'ഗണ്ഡക്'], E, 'The Kosi floods Bihar often.', 'കോസി നദി ബിഹാറിൽ പലപ്പോഴും പ്രളയമുണ്ടാക്കുന്നു.'],
    ['The longest tributary of the Ganga is the:', 'ഗംഗയുടെ ഏറ്റവും നീളമുള്ള പോഷകനദി:', ['Yamuna', 'Ghaghara', 'Gomti', 'Son'], ['യമുന', 'ഘാഘ്ര', 'ഗോമതി', 'സോൺ'], M, 'The Yamuna is the longest tributary.', 'യമുനയാണ് ഏറ്റവും നീളമുള്ളത്.'],
    ['The Bhakra Dam is on which river?', 'ഭക്ര അണക്കെട്ട് ഏത് നദിയിലാണ്?', ['Sutlej', 'Beas', 'Ravi', 'Chenab'], ['സത്‌ലജ്', 'ബിയാസ്', 'രവി', 'ചിനാബ്'], E, 'Bhakra is built on the Sutlej.', 'സത്‌ലജ് നദിയിലാണ് ഭക്ര.'],
    ['Which of these is NOT one of the five Punjab tributaries of the Indus?', 'സിന്ധുവിന്റെ പഞ്ചാബിലെ അഞ്ച് പോഷകനദികളിൽ പെടാത്തത്:', ['Gomti', 'Jhelum', 'Ravi', 'Beas'], ['ഗോമതി', 'ഝലം', 'രവി', 'ബിയാസ്'], M, 'The Gomti is a tributary of the Ganga.', 'ഗോമതി ഗംഗയുടെ പോഷകനദിയാണ്.'],
    ['The Godavari rises near:', 'ഗോദാവരിയുടെ ഉത്ഭവം ഏതിനടുത്താണ്?', ['Nashik', 'Mahabaleshwar', 'Amarkantak', 'Talakaveri'], ['നാസിക്', 'മഹാബലേശ്വർ', 'അമർകണ്ടക്', 'തലക്കാവേരി'], H, 'It rises at Trimbak near Nashik.', 'നാസിക്കിനടുത്തുള്ള ത്രിംബകിൽ നിന്നാണ് ഉത്ഭവം.'],
    ['The Tehri Dam is built on the:', 'തെഹ്‌രി അണക്കെട്ട് ഏത് നദിയിലാണ്?', ['Bhagirathi', 'Alaknanda', 'Yamuna', 'Sharda'], ['ഭാഗീരഥി', 'അളകനന്ദ', 'യമുന', 'ശാരദ'], M, 'Tehri is on the Bhagirathi in Uttarakhand.', 'ഉത്തരാഖണ്ഡിൽ ഭാഗീരഥി നദിയിലാണ് തെഹ്‌രി.'],
  ]],
];

const header = ['stem_en', 'stem_ml', 'option_a_en', 'option_b_en', 'option_c_en', 'option_d_en',
  'option_a_ml', 'option_b_ml', 'option_c_ml', 'option_d_ml', 'correct', 'difficulty',
  'subject', 'topic', 'explanation_en', 'explanation_ml', 'source', 'tags'];
const POSITIONS = [1, 3, 0, 2, 3, 0, 2, 1, 2, 0, 1, 3];
const cell = (v) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const place = (list, at) => {
  const rest = list.slice(1);
  rest.splice(at, 0, list[0]);
  return rest;
};

const rows = [header];
let n = 0;
for (const [subject, topic, questions] of chapters) {
  for (const [stemEn, stemMl, en, ml, difficulty, exEn, exMl] of questions) {
    const at = POSITIONS[n++ % POSITIONS.length];
    rows.push([stemEn, stemMl, ...place(en, at), ...(ml ? place(ml, at) : ['', '', '', '']),
      'ABCD'[at], difficulty, subject, topic, exEn, exMl, 'Sargow practice set', 'tester-wave-1']);
  }
}
fs.writeFileSync(path.join(__dirname, 'questions.csv'), rows.map((r) => r.map(cell).join(',')).join('\n') + '\n', 'utf8');
console.log(`${n} questions in ${chapters.length} chapters`);
