import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowUp, Gamepad2, RotateCcw, RotateCw } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import {
  balloonRound, balloonRounds, dailyLimitSeconds, findMark, knotFor, levels, makeSum, pairDeck, raceLength, randomDice,
  rivalSeconds, scramble, spellRound, walk, type Block, type Move, type Step,
} from './arcade-logic';
import { dayKey, useCopy, useProfile } from './data';
import { readDevice, writeDevice } from './device-store';
import { partners, useStudyPartner } from './habits';
import { ShareButton } from './share';
import { Empty, PageHeading, PendingState } from './ui';
import './arcade.css';

type Game = (props: { owner: string }) => ReactNode;
const games: Record<string, { title: string; about: string; art: string; view: Game }> = {
  path: { title: 'Partner’s Path', about: 'Stack blocks to guide your partner to the nest.', art: '🧭', view: PathGame },
  knot: { title: 'Daily Brain Knot', about: 'One new puzzle a day, the same for everyone.', art: '🧩', view: KnotGame },
  race: { title: 'Vallam Race', about: 'Every right sum rows your snake boat forward.', art: '🛶', view: RaceGame },
  pairs: { title: 'Word Pairs', about: 'Match English words with Malayalam.', art: '🃏', view: PairsGame },
  spell: { title: 'Spell It', about: 'Build the English word from its letters.', art: '🔤', view: SpellGame },
  balloons: { title: 'Balloon Pop', about: 'Pop numbers from small to large.', art: '🎈', view: BalloonGame },
};

export function Arcade() {
  return <>
    <PageHeading title="Games" subtitle="Games are limited to 15 minutes a day." back={{ label: 'Study tools', to: '/tools' }} />
    <div className="tile-grid">{Object.entries(games).map(([id, { title, about, art }]) => <Link className="card tile-link" to={`/arcade/${id}`} key={id}>
      <span className="game-art" aria-hidden>{art}</span><h2>{title}</h2><p>{about}</p>
    </Link>)}</div>
  </>;
}

export function ArcadeGame() {
  const { game = '' } = useParams();
  const profile = useProfile();
  const found = Object.hasOwn(games, game) ? games[game] : null;
  if (!found) return <Empty icon={Gamepad2} title="Game unavailable" action={<Link className="button" to="/arcade">All games</Link>} />;
  const Play = found.view;
  return <>
    <PageHeading title={found.title} subtitle={found.about} back={{ label: 'Games', to: '/arcade' }} />
    <PendingState result={profile} />
    {profile.data && <PlayLimit owner={profile.data.id} key={game}><Play owner={profile.data.id} /></PlayLimit>}
  </>;
}

function playedToday(owner: string) {
  const saved = readDevice(owner, 'arcade-time', { day: '', seconds: 0 });
  return saved.day === dayKey() ? saved.seconds : 0;
}

/** Counts time on a game and closes it once today's time is used. Kept in the browser, so it is a habit guard, not a lock. */
function PlayLimit({ owner, children }: { owner: string; children: ReactNode }) {
  const [over, setOver] = useState(() => playedToday(owner) >= dailyLimitSeconds);
  useEffect(() => {
    if (over) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      const seconds = playedToday(owner) + 1;
      writeDevice(owner, 'arcade-time', { day: dayKey(), seconds });
      if (seconds >= dailyLimitSeconds) setOver(true);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [over, owner]);
  return over ? <Empty icon={Gamepad2} title="That’s 15 minutes of games today" detail="See you tomorrow!"
    action={<Link className="button" to="/practice">Try a quiz instead</Link>} /> : children;
}

function Finished({ message, again }: { message: string; again: () => void }) {
  return <section className="card block game-finish"><span className="game-art" aria-hidden>🎉</span>
    <h2 role="status">{message}</h2><button className="button" type="button" onClick={again}>Play again</button></section>;
}

const moveNames: Record<Move, string> = { forward: 'Move', left: 'Turn left', right: 'Turn right' };
const moveIcons = { forward: ArrowUp, left: RotateCcw, right: RotateCw };

function PathGame({ owner }: { owner: string }) {
  const copy = useCopy();
  const { data: companion } = useStudyPartner();
  const symbol = partners[companion?.partner?.kind ?? 'PENCHO']?.symbol ?? '✏️';
  const [place, setPlace] = useState(() => readDevice(owner, 'arcade-path', 0) % levels.length);
  const [program, setProgram] = useState<Block[]>([]);
  const [filling, setFilling] = useState(false);
  const [now, setNow] = useState<Step | null>(null);
  const [outcome, setOutcome] = useState<'arrived' | 'missed' | null>(null);
  const walking = useRef<number | undefined>(undefined);
  const level = levels[place];
  const nest = findMark(level, 'N');
  const at = now ?? { ...findMark(level, 'S'), heading: 0 };
  useEffect(() => () => window.clearInterval(walking.current), []);

  function reset() {
    window.clearInterval(walking.current);
    setNow(null);
    setOutcome(null);
  }
  function add(move: Move) {
    reset();
    setProgram(filling ? program.map((block, index) => index === program.length - 1 ? { ...block, moves: [...block.moves, move] } : block)
      : [...program, { times: 1, moves: [move], repeat: false }]);
  }
  function go() {
    reset();
    setFilling(false);
    const steps = walk(level, program);
    let index = 0;
    walking.current = window.setInterval(() => {
      if (index < steps.length) { setNow(steps[index++]); return; }
      window.clearInterval(walking.current);
      const last = steps[steps.length - 1];
      setOutcome(last.x === nest.x && last.y === nest.y ? 'arrived' : 'missed');
    }, 350);
  }
  function clear() { reset(); setProgram([]); setFilling(false); }

  return <section className="card block">
    <h2>{place + 1}/{levels.length} · {copy(level.name)}</h2>
    <div className="path-map" role="img" style={{ gridTemplateColumns: `repeat(${level.rows[0].length}, minmax(0, 56px))` }}
      aria-label={`Partner at column ${at.x + 1}, row ${at.y + 1}, facing ${['east', 'south', 'west', 'north'][at.heading]}. Nest at column ${nest.x + 1}, row ${nest.y + 1}. Map rows, with ~ for water: ${level.rows.join(', ')}`}>
      {level.rows.flatMap((row, y) => [...row].map((tile, x) => <span key={`${x}/${y}`} className={tile === '~' ? 'water' : 'land'}>
        {at.x === x && at.y === y ? <span className="path-partner">{symbol}<ArrowUp size={16} style={{ rotate: `${at.heading * 90 + 90}deg` }} /></span> : tile === 'N' ? '🪺' : ''}
      </span>))}
    </div>
    <div className="button-row">
      {(Object.keys(moveNames) as Move[]).map((move) => { const Icon = moveIcons[move]; return <button key={move} type="button" className="button secondary" onClick={() => add(move)}><Icon size={16} />{moveNames[move]}</button>; })}
      {filling ? <button type="button" className="button secondary" onClick={() => setFilling(false)}>End repeat</button>
        : [2, 3, 4].map((times) => <button key={times} type="button" className="button secondary" onClick={() => {
          reset();
          setProgram([...program, { times, moves: [], repeat: true }]);
          setFilling(true);
        }}>Repeat {times}</button>)}
    </div>
    <div className="button-row" aria-label="Your blocks">{program.map((block, index) => <span className="tag" key={index}>
      {block.repeat ? `${block.times} × [${block.moves.map((move) => moveNames[move]).join(', ')}]` : moveNames[block.moves[0]]}</span>)}</div>
    <div className="button-row"><button type="button" className="button" disabled={!program.length} onClick={go}>Go</button>
      <button type="button" className="button secondary" onClick={clear}>Clear</button></div>
    <div role="status">{outcome === 'missed' && <p>Not there yet. Change the blocks and try again.</p>}
      {outcome === 'arrived' && <p className="success-text">You reached the nest!</p>}</div>
    {outcome === 'arrived' && <div><button type="button" className="button" onClick={() => {
      const next = (place + 1) % levels.length;
      writeDevice(owner, 'arcade-path', next);
      setPlace(next);
      clear();
    }}>Next place</button></div>}
  </section>;
}

function KnotGame({ owner }: { owner: string }) {
  const [day] = useState(dayKey);
  const [knot] = useState(() => knotFor(day));
  const [chosen, setChosen] = useState<number | null>(() => {
    const saved = readDevice<{ day: string; option: number } | null>(owner, 'arcade-knot', null);
    return saved?.day === day ? saved.option : null;
  });
  const right = chosen === knot.answer;
  return <section className="card block">
    <h2>{knot.question}</h2>
    <div className="button-row">{knot.options.map((option, index) => <button type="button" key={option} disabled={chosen !== null}
      className={`button ${chosen === index ? '' : 'secondary'}`} onClick={() => { setChosen(index); writeDevice(owner, 'arcade-knot', { day, option: index }); }}>{option}</button>)}</div>
    <p role="status">{chosen !== null && (right ? 'Correct! A new knot tomorrow.' : `The answer is ${knot.options[knot.answer]}. Try again tomorrow.`)}</p>
    {chosen !== null && <div className="button-row"><ShareButton text={`Sargow Brain Knot ${day}: ${right ? 'solved ✅' : 'tried ❌'}`} /></div>}
  </section>;
}

function RaceGame() {
  const [race, setRace] = useState<{ mine: number; rival: number; running: boolean } | null>(null);
  const [sum, setSum] = useState(() => makeSum(randomDice));
  const [given, setGiven] = useState('');
  const running = race?.running ?? false;
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setRace((state) => state && {
      ...state, rival: state.rival + 1, running: state.rival + 1 < raceLength,
    }), rivalSeconds * 1000);
    return () => window.clearInterval(timer);
  }, [running]);
  function answer(event: FormEvent) {
    event.preventDefault();
    if (!race?.running || !given) return;
    if (Number(given) === sum.answer) setRace({ ...race, mine: race.mine + 1, running: race.mine + 1 < raceLength });
    setSum(makeSum(randomDice));
    setGiven('');
  }
  return <section className="card block">
    <div className="race-river">{([['You', race?.mine ?? 0, '🛶'], ['Other boat', race?.rival ?? 0, '🚣']] as const).map(([name, strokes, boat]) => <div key={name}>
      <span>{name} · {strokes}/{raceLength}</span>
      <div className="race-lane"><span aria-hidden style={{ left: `${strokes / raceLength * 100}%` }}>{boat}</span></div>
    </div>)}</div>
    {running ? <form className="stack" onSubmit={answer}>
      <label className="field filter-field"><span className="tool-result">{sum.text} = ?</span>
        <input autoFocus required inputMode="numeric" pattern="[0-9]{1,6}" maxLength={6} autoComplete="off" value={given} onChange={(event) => setGiven(event.target.value)} /></label>
      <div><button className="button">Row</button></div>
    </form> : <>
      <p role="status">{race && (race.mine >= raceLength ? 'You won the race!' : 'The other boat won. Row again!')}</p>
      <div><button className="button" type="button" onClick={() => { setSum(makeSum(randomDice)); setGiven(''); setRace({ mine: 0, rival: 0, running: true }); }}>{race ? 'Row again' : 'Start'}</button></div>
    </>}
  </section>;
}

function PairsGame() {
  const [deck, setDeck] = useState(() => pairDeck(randomDice));
  const [found, setFound] = useState<string[]>([]);
  const [open, setOpen] = useState<number[]>([]);
  const [turns, setTurns] = useState(0);
  useEffect(() => {
    if (open.length < 2) return;
    const timer = window.setTimeout(() => setOpen([]), 900);
    return () => window.clearTimeout(timer);
  }, [open]);
  function flip(index: number) {
    if (open.length === 2 || open.includes(index)) return;
    if (!open.length) { setOpen([index]); return; }
    setTurns(turns + 1);
    if (deck[open[0]].pair === deck[index].pair) {
      setFound([...found, deck[index].pair]);
      setOpen([]);
    } else setOpen([...open, index]);
  }
  if (found.length === deck.length / 2) return <Finished message={`All pairs found in ${turns} turns!`}
    again={() => { setDeck(pairDeck(randomDice)); setFound([]); setOpen([]); setTurns(0); }} />;
  return <>
    <p className="muted">Turns: {turns}</p>
    <div className="pair-grid">{deck.map((card, index) => {
      const matched = found.includes(card.pair);
      const shown = matched || open.includes(index);
      return <button type="button" key={index} lang={shown ? card.lang : undefined} disabled={matched} className={`pair-card ${matched ? 'matched' : shown ? 'open' : ''}`}
        aria-label={shown ? undefined : `Hidden card ${index + 1}`} onClick={() => flip(index)}>{shown ? card.text : '?'}</button>;
    })}</div>
  </>;
}

function SpellGame() {
  const [round, setRound] = useState(() => spellRound(randomDice));
  const [at, setAt] = useState(0);
  const word = round[at];
  if (!word) return <Finished message={`You spelt all ${round.length} words!`} again={() => { setRound(spellRound(randomDice)); setAt(0); }} />;
  return <SpellWord key={`${at}/${word.en}`} word={word} place={`${at + 1} of ${round.length}`} next={() => setAt(at + 1)} />;
}

function SpellWord({ word, place, next }: { word: { en: string; ml: string }; place: string; next: () => void }) {
  const [letters] = useState(() => scramble(word.en, randomDice));
  const [used, setUsed] = useState<number[]>([]);
  const built = used.map((index) => letters[index]).join('');
  const full = built.length === word.en.length;
  const right = built === word.en;
  return <section className="card block game-finish">
    <p className="muted">{place}</p>
    <h2 className="tool-result" lang="ml">{word.ml}</h2>
    <p className="spell-word" aria-label={`Your letters: ${[...built].join(' ') || 'none yet'}`}>{Array.from(word.en, (_, index) => built[index] ?? '_').join(' ')}</p>
    <div className="button-row">{letters.map((letter, index) => <button type="button" className="button secondary" key={index} disabled={full || used.includes(index)}
      onClick={() => setUsed([...used, index])}>{letter}</button>)}</div>
    <p role="status">{full && (right ? 'Correct!' : 'Not quite. Clear and try again.')}</p>
    {right ? <button type="button" className="button" onClick={next}>Next</button>
      : <button type="button" className="button secondary" disabled={!used.length} onClick={() => setUsed([])}>Clear</button>}
  </section>;
}

function BalloonGame() {
  const fresh = () => ({ round: 0, balloons: balloonRound(0, randomDice), popped: [] as number[], mistakes: 0, missed: false });
  const [game, setGame] = useState(fresh);
  if (game.round >= balloonRounds) return <Finished message={`All popped! Mistakes: ${game.mistakes}`} again={() => setGame(fresh())} />;
  function pop(value: number) {
    const left = game.balloons.filter((balloon) => !game.popped.includes(balloon.value));
    if (left.some((balloon) => balloon.value < value)) setGame({ ...game, mistakes: game.mistakes + 1, missed: true });
    else if (left.length > 1) setGame({ ...game, popped: [...game.popped, value], missed: false });
    else setGame({ ...game, round: game.round + 1, balloons: balloonRound(game.round + 1, randomDice), popped: [], missed: false });
  }
  return <section className="card block">
    <p className="muted">Round {game.round + 1} of {balloonRounds}</p>
    <div className="balloons">{game.balloons.map(({ text, value }) => <button type="button" key={`${game.round}/${value}`} disabled={game.popped.includes(value)}
      onClick={() => pop(value)}>{text}</button>)}</div>
    <p role="status">{game.missed && 'There is a smaller one!'}</p>
  </section>;
}
