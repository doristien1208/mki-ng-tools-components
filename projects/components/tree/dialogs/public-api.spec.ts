import * as tree from '../public-api';
import * as api from './public-api';
import { TREE_DIALOGS_PUBLIC_API } from './public-api.golden';

describe('public API of @mki-ng/components/tree/dialogs', () => {
  it('exports exactly the values listed in the snapshot', () => {
    const values = TREE_DIALOGS_PUBLIC_API.filter((line) => /^(class|function|const|enum) /.test(line))
      .map((line) => line.split(' ')[1])
      .sort();

    expect(Object.keys(api).sort()).toEqual(values);
  });

  it('T-61: the default dialogs are an entry point of their own, not part of the tree', () => {
    expect(Object.keys(tree)).not.toContain('MkiTreeDialogs');
  });
});
