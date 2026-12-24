import { useEffect, useRef, useState } from 'react';
import { Square, Volume2 } from 'lucide-react';

/** Browsers cut long utterances short, so text is spoken in pieces that end at a sentence. */
export function speechChunks(text: string, max = 200) {
  const chunks: string[] = [];
  let rest = text.trim();
  while (rest.length > max) {
    const head = rest.slice(0, max);
    let cut = Math.max(...['.', '!', '?', '।', '\n'].map((mark) => head.lastIndexOf(mark)));
    if (cut < max / 2) cut = head.lastIndexOf(' ');
    if (cut <= 0) cut = max - 1;
    chunks.push(rest.slice(0, cut + 1).trim());
    rest = rest.slice(cut + 1).trim();
  }
  if (rest) chunks.push(rest);
  return chunks;
}

function plainText(value: string) {
  const document = new DOMParser().parseFromString(value.replace(/<\/(p|h[1-6]|li|blockquote)>|<br\s*\/?>/gi, '$&\n'), 'text/html');
  document.querySelectorAll('script, style').forEach((node) => node.remove());
  return document.body.textContent ?? '';
}

/** Uses the browser's own voices. Some browsers offer voices that send the text to their maker's service, so only on-device voices are used. */
export function ReadAloud({ value }: { value: string }) {
  const [playing, setPlaying] = useState(false);
  const [problem, setProblem] = useState('');
  const run = useRef(0);
  const speech = 'speechSynthesis' in window ? window.speechSynthesis : undefined;

  useEffect(() => {
    // Asking once makes the browser load its voice list before the first click.
    speech?.getVoices();
    return () => { run.current++; speech?.cancel(); };
  }, [speech, value]);
  if (!speech) return null;

  function stop() {
    run.current++;
    speech?.cancel();
    setPlaying(false);
  }

  function start() {
    if (!speech) return;
    const text = plainText(value);
    const malayalam = /[\u0d00-\u0d7f]/.test(text);
    const voices = speech.getVoices().filter((voice) => voice.localService && voice.lang.toLowerCase().startsWith(malayalam ? 'ml' : 'en'));
    const voice = voices.find((item) => /[-_]IN$/i.test(item.lang)) ?? voices[0];
    if (!voice) {
      setProblem(malayalam ? 'This device has no Malayalam voice. Add one in its text-to-speech settings.' : 'This device cannot read English aloud.');
      return;
    }
    setProblem('');
    setPlaying(true);
    const current = ++run.current;
    const chunks = speechChunks(text);
    speech.cancel();
    chunks.forEach((chunk, index) => {
      const utterance = new SpeechSynthesisUtterance(chunk);
      utterance.voice = voice;
      utterance.lang = voice.lang;
      utterance.rate = 0.9;
      if (index === chunks.length - 1) utterance.onend = () => { if (run.current === current) setPlaying(false); };
      utterance.onerror = () => {
        if (run.current !== current) return;
        stop();
        setProblem('This could not be read aloud.');
      };
      speech.speak(utterance);
    });
    if (!chunks.length) setPlaying(false);
  }

  return <div className="button-row">
    <button type="button" className="button secondary" onClick={playing ? stop : start}>{playing ? <Square size={16} /> : <Volume2 size={17} />}{playing ? 'Stop' : 'Read aloud'}</button>
    {problem && <span className="field-error" role="alert">{problem}</span>}
  </div>;
}
