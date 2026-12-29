import { MaterialKind } from '@prisma/client';
import {
  conceptMapErrors,
  isAllowedInteractiveUrl,
  materialPayloadErrors,
  parseAllowedHosts,
} from './material-validation';

const hosts = parseAllowedHosts(undefined);

describe('isAllowedInteractiveUrl', () => {
  it('accepts https on an allowed host', () => {
    expect(
      isAllowedInteractiveUrl('https://www.geogebra.org/m/abc123', hosts),
    ).toBe(true);
  });
  it.each([
    'http://www.geogebra.org/m/abc123',
    'https://www.geogebra.org.evil.com/m/x',
    'https://evil.com/?u=www.geogebra.org',
    'javascript:alert(1)',
    'not a url',
  ])('rejects %s', (url) => {
    expect(isAllowedInteractiveUrl(url, hosts)).toBe(false);
  });
});

describe('parseAllowedHosts', () => {
  it('defaults to GeoGebra and PhET', () => {
    expect(hosts).toEqual(['www.geogebra.org', 'phet.colorado.edu']);
  });
  it('trims, lowercases and drops empties', () => {
    expect(parseAllowedHosts(' A.org, ,b.org ')).toEqual(['a.org', 'b.org']);
  });
});

describe('conceptMapErrors', () => {
  const ok = {
    nodes: [
      { id: 'a', label: { en: 'Force' } },
      { id: 'b', label: { ml: 'ബലം' } },
    ],
    edges: [{ from: 'a', to: 'b' }],
  };
  it('accepts a valid map', () => expect(conceptMapErrors(ok)).toEqual([]));
  it('rejects unknown edge ends', () =>
    expect(
      conceptMapErrors({ ...ok, edges: [{ from: 'a', to: 'z' }] }),
    ).not.toEqual([]));
  it('rejects duplicate ids', () =>
    expect(
      conceptMapErrors({ nodes: [ok.nodes[0], ok.nodes[0]], edges: [] }),
    ).not.toEqual([]));
  it('rejects self loops', () =>
    expect(
      conceptMapErrors({ ...ok, edges: [{ from: 'a', to: 'a' }] }),
    ).not.toEqual([]));
  it('rejects nodes without a label', () =>
    expect(
      conceptMapErrors({ nodes: [{ id: 'a', label: {} }], edges: [] }),
    ).not.toEqual([]));
  it('rejects more than 80 nodes', () => {
    const nodes = Array.from({ length: 81 }, (_, i) => ({
      id: `n${i}`,
      label: { en: `N${i}` },
    }));
    expect(conceptMapErrors({ nodes, edges: [] })).not.toEqual([]);
  });
  it('rejects empty and non-object input', () => {
    expect(conceptMapErrors({ nodes: [], edges: [] })).not.toEqual([]);
    expect(conceptMapErrors('x')).not.toEqual([]);
  });
});

describe('materialPayloadErrors', () => {
  it('needs a PDF for PDF and TOPIC_REVIEW', () => {
    expect(
      materialPayloadErrors(
        MaterialKind.PDF,
        { mediaMime: 'application/pdf' },
        hosts,
      ),
    ).toEqual([]);
    expect(
      materialPayloadErrors(
        MaterialKind.TOPIC_REVIEW,
        { mediaMime: 'image/png' },
        hosts,
      ),
    ).not.toEqual([]);
  });
  it('needs an image for IMAGE', () => {
    expect(
      materialPayloadErrors(
        MaterialKind.IMAGE,
        { mediaMime: 'image/webp' },
        hosts,
      ),
    ).toEqual([]);
    expect(materialPayloadErrors(MaterialKind.IMAGE, {}, hosts)).not.toEqual(
      [],
    );
  });
  it('needs mp4 for VIDEO', () => {
    expect(
      materialPayloadErrors(
        MaterialKind.VIDEO,
        { mediaMime: 'video/mp4' },
        hosts,
      ),
    ).toEqual([]);
    expect(materialPayloadErrors(MaterialKind.VIDEO, {}, hosts)).not.toEqual(
      [],
    );
  });
  it('needs body text for NOTE', () => {
    expect(
      materialPayloadErrors(MaterialKind.NOTE, { body: { en: 'Hi' } }, hosts),
    ).toEqual([]);
    expect(
      materialPayloadErrors(MaterialKind.NOTE, { body: { en: ' ' } }, hosts),
    ).not.toEqual([]);
  });
  it('accepts a concept map as JSON or as an image', () => {
    const map = { nodes: [{ id: 'a', label: { en: 'A' } }], edges: [] };
    expect(
      materialPayloadErrors(
        MaterialKind.CONCEPT_MAP,
        { conceptMap: map },
        hosts,
      ),
    ).toEqual([]);
    expect(
      materialPayloadErrors(
        MaterialKind.CONCEPT_MAP,
        { mediaMime: 'image/png' },
        hosts,
      ),
    ).toEqual([]);
    expect(
      materialPayloadErrors(MaterialKind.CONCEPT_MAP, {}, hosts),
    ).not.toEqual([]);
  });
  it('checks the interactive host', () => {
    expect(
      materialPayloadErrors(
        MaterialKind.INTERACTIVE,
        { interactiveUrl: 'https://www.geogebra.org/m/x' },
        hosts,
      ),
    ).toEqual([]);
    expect(
      materialPayloadErrors(
        MaterialKind.INTERACTIVE,
        { interactiveUrl: 'https://evil.com' },
        hosts,
      ),
    ).not.toEqual([]);
  });
});

describe('PDF kinds', () => {
  it.each([
    MaterialKind.PDF,
    MaterialKind.TOPIC_REVIEW,
    MaterialKind.FORMULA_SHEET,
    MaterialKind.QUESTION_PAPER,
  ])('%s takes a PDF and nothing else', (kind) => {
    expect(
      materialPayloadErrors(kind, { mediaMime: 'application/pdf' }, hosts),
    ).toEqual([]);
    expect(
      materialPayloadErrors(kind, { mediaMime: 'image/png' }, hosts),
    ).toEqual(['Attach a PDF file']);
  });
});
