import * as api from './public-api';
import { LINK_MAPPER_PUBLIC_API } from './public-api.golden';

describe('public API of @mki-ng/components/link-mapper', () => {
  it('exports exactly the values listed in the snapshot', () => {
    // Types leave no trace at runtime. `npm test` checks them on the built declarations first.
    const values = LINK_MAPPER_PUBLIC_API.filter((line) => /^(class|function|const|enum) /.test(line))
      .map((line) => line.split(' ')[1])
      .sort();

    expect(Object.keys(api).sort()).toEqual(values);
  });

  it('how links are kept, measured and drawn is not part of the public API', () => {
    const exported = Object.keys(api);

    for (const internal of [
      'LinkTable',
      'readLinkItems',
      'readLinks',
      'compareLinks',
      'LinkDrawing',
      'linePath',
      'trackDrag',
      'MKI_LINK_MAPPER_CONFIG',
      'MKI_LINK_MAPPER_DEFAULT_CONFIG',
      'MKI_LINK_MAPPER_DEFAULT_LABELS',
      'mergeMkiLinkMapperConfig',
    ]) {
      expect(exported).not.toContain(internal);
    }
  });
});
