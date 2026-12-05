# Games (Sargow Arcade)

App only: Me → Games (`apps/mobile/lib/features/arcade`). Games work offline; the learner's partner kind is read from `/me/partner`. Art is drawn in code (`arcade_art.dart`) and holds still when the phone asks for less motion.

| Game | What it does |
|---|---|
| Partner's Path | 8 Kerala places on a grid; move, turn and repeat blocks. Level saved on the phone. |
| Daily Brain Knot | One puzzle a day from the date, so everyone gets the same. One try. Share says only solved or tried. |
| Vallam Race | 15 right sums before the other boat (one stroke every 5 s). |
| Word Pairs | 12 cards: match 6 English words with their Malayalam meanings. Counts turns. |
| Spell It | The Malayalam word is shown; build the English one from shuffled letters. 8 words a game. |
| Balloon Pop | Pop 4 to 6 balloons from smallest to largest over 6 rounds; sums from round 4. Counts mistakes. |

The last three are in `arcade_more_screens.dart`; the word list is in `arcade_logic.dart` and wants a check by a Malayalam teacher. None of them saves a score.

Daily limit: 15 minutes across all games, counted on the phone (clearing app data resets it).

Not built yet, from the product plan: loops and if-then levels, parent allowing more time, wins counting
towards partner growth and streak, racing a squad live, teachers assigning a game.
