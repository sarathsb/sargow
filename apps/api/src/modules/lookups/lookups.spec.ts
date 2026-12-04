import { LookupsService } from './lookups.service';

const answer = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status });

describe('study lookups', () => {
  afterEach(() => jest.restoreAllMocks());

  it('asks for the date in India and leaves out grim events', async () => {
    const call = jest.spyOn(global, 'fetch').mockResolvedValue(
      answer({
        selected: [
          { year: 1950, text: 'A university opened.' },
          { year: 1960, text: 'Ten people were killed.' },
        ],
      }),
    );
    await expect(
      new LookupsService().onThisDay(new Date('2026-12-04T20:00:00Z')),
    ).resolves.toEqual([{ year: 1950, text: 'A university opened.' }]);
    expect(call.mock.calls[0][0]).toContain('/selected/12/05');
  });

  it('refuses odd compound names without calling out', () => {
    const call = jest.spyOn(global, 'fetch');
    expect(() => new LookupsService().compound('../x')).toThrow('compound');
    expect(call).not.toHaveBeenCalled();
  });

  it('says when a compound is unknown, or the source is down', async () => {
    const call = jest.spyOn(global, 'fetch');
    call.mockResolvedValueOnce(answer({}, 404));
    await expect(new LookupsService().compound('zzz')).rejects.toThrow(
      'not found',
    );
    call.mockResolvedValueOnce(answer({}, 503));
    await expect(new LookupsService().books('kalam')).rejects.toThrow(
      'not answering',
    );
  });

  it('hides copyrighted pictures', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(
      answer({
        media_type: 'image',
        copyright: 'Someone',
        url: 'https://apod.nasa.gov/x.jpg',
      }),
    );
    await expect(new LookupsService().sciencePicture()).resolves.toBeNull();
  });
});
