import * as api from './public-api';
import { WINDOW_PUBLIC_API } from './public-api.golden';

describe('public API of @mki-ng/components/window', () => {
  it('W-120, W-124: exports exactly the values listed in the snapshot', () => {
    // Types leave no trace at runtime. `npm test` checks them on the built declarations first.
    const values = WINDOW_PUBLIC_API.filter((line) => /^(class|function|const|enum) /.test(line))
      .map((line) => line.split(' ')[1])
      .sort();

    expect(Object.keys(api).sort()).toEqual(values);
  });
});
