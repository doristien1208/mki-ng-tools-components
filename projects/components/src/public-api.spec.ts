import * as api from './public-api';
import { MAIN_PUBLIC_API } from './public-api.golden';

describe('public API of @mki-ng/components', () => {
  it('exports exactly the values listed in the snapshot', () => {
    // Types leave no trace at runtime. `npm test` checks them on the built declarations first.
    const values = MAIN_PUBLIC_API.filter((line) => /^(class|function|const|enum) /.test(line))
      .map((line) => line.split(' ')[1])
      .sort();

    expect(Object.keys(api).sort()).toEqual(values);
  });

  it('the brand prefix is mki', () => {
    expect(api.MKI_PREFIX).toBe('mki');
  });
});
