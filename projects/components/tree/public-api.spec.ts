import * as api from './public-api';
import { TREE_PUBLIC_API } from './public-api.golden';

describe('public API of @mki-ng/components/tree', () => {
  it('exports exactly the values listed in the snapshot', () => {
    // Types leave no trace at runtime. `npm test` checks them on the built declarations first.
    const values = TREE_PUBLIC_API.filter((line) => /^(class|function|const|enum) /.test(line))
      .map((line) => line.split(' ')[1])
      .sort();

    expect(Object.keys(api).sort()).toEqual(values);
  });

  it('T-10: the state core is not part of the public API', () => {
    const exported = Object.keys(api);

    for (const internal of ['TreeStore', 'buildTreeIndex', 'MkiTreeRow', 'MKI_TREE', 'MKI_TREE_CONFIG']) {
      expect(exported).not.toContain(internal);
    }
  });
});
