import * as api from './public-api';
import { FACET_FILTER_PUBLIC_API } from './public-api.golden';

describe('public API of @mki-ng/components/facet-filter', () => {
  it('exports exactly the values listed in the snapshot', () => {
    // Types leave no trace at runtime. `npm test` checks them on the built declarations first.
    const values = FACET_FILTER_PUBLIC_API.filter((line) => /^(class|function|const|enum) /.test(line))
      .map((line) => line.split(' ')[1])
      .sort();

    expect(Object.keys(api).sort()).toEqual(values);
  });

  it('how values are read, counted and laid out is not part of the public API', () => {
    const exported = Object.keys(api);

    for (const internal of [
      'readTable',
      'readChoices',
      'evaluate',
      'viewOptions',
      'FacetRooms',
      'MKI_FACET_FILTER_CONFIG',
      'MKI_FACET_FILTER_DEFAULT_CONFIG',
      'MKI_FACET_FILTER_DEFAULT_LABELS',
      'mergeMkiFacetFilterConfig',
    ]) {
      expect(exported).not.toContain(internal);
    }
  });
});
