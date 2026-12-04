import { DictionaryService, toEntry } from './dictionary.service';

const raw = [
  {
    word: 'atom',
    meanings: [
      {
        partOfSpeech: 'noun',
        definitions: [
          { definition: 'The smallest amount of matter.' },
          { definition: '(vulgar) something rude' },
        ],
      },
    ],
    sourceUrls: ['https://en.wiktionary.org/wiki/atom'],
    license: { name: 'CC BY-SA 3.0' },
  },
];
const answer = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

describe('dictionary', () => {
  afterEach(() => jest.restoreAllMocks());

  it('keeps meanings, source and licence, and drops rude senses', () => {
    expect(toEntry(raw)).toEqual({
      word: 'atom',
      phonetic: null,
      meanings: [
        {
          partOfSpeech: 'noun',
          definitions: [
            { text: 'The smallest amount of matter.', example: null },
          ],
          synonyms: [],
        },
      ],
      source: 'https://en.wiktionary.org/wiki/atom',
      license: 'CC BY-SA 3.0',
    });
  });

  it('refuses anything but a word, without calling out', async () => {
    const call = jest.spyOn(global, 'fetch');
    const service = new DictionaryService();
    for (const bad of ['', '../x', 'a?b=1', '12', 'x'.repeat(41)]) {
      await expect(service.lookup(bad)).rejects.toThrow('one English word');
    }
    expect(call).not.toHaveBeenCalled();
  });

  it('asks once per word', async () => {
    const call = jest.spyOn(global, 'fetch').mockResolvedValue(answer(raw));
    const service = new DictionaryService();
    await service.lookup('Atom');
    await expect(service.lookup('atom ')).resolves.toMatchObject({
      word: 'atom',
    });
    expect(call).toHaveBeenCalledTimes(1);
  });

  it('tells a missing word from a dead service', async () => {
    const call = jest.spyOn(global, 'fetch');
    const service = new DictionaryService();
    call.mockResolvedValueOnce(answer({}, 404));
    await expect(service.lookup('zzqx')).rejects.toThrow('not found');
    call.mockRejectedValueOnce(new Error('down'));
    await expect(service.lookup('atom')).rejects.toThrow('not answering');
  });
});
