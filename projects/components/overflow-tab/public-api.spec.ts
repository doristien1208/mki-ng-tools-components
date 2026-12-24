import * as api from './public-api';
import { OVERFLOW_TAB_PUBLIC_API } from './public-api.golden';

describe('public API of @mki-ng/components/overflow-tab', () => {
  it('exports exactly the values listed in the snapshot', () => {
    // Types leave no trace at runtime. `npm test` checks them on the built declarations first.
    const values = OVERFLOW_TAB_PUBLIC_API.filter((line) => /^(class|function|const|enum) /.test(line))
      .map((line) => line.split(' ')[1])
      .sort();

    expect(Object.keys(api).sort()).toEqual(values);
  });

  it('OT-71: the three built-in strategies are exported as functions that make a strategy', () => {
    for (const make of [api.compactOverflow, api.slideOverflow, api.menuOverflow]) {
      expect(typeof make).toBe('function');
      expect(typeof make()).toBe('function');
    }
  });

  it('OT-72: the layout core is not part of the public API', () => {
    const exported = Object.keys(api);

    for (const internal of [
      'decideForms',
      'resolveForms',
      'plannedWidth',
      'OVERFLOW_TAB_SPARE',
      'readOverflowTabs',
      'takeOverTab',
      'MKI_OVERFLOW_TAB_CONFIG',
      'MKI_OVERFLOW_TAB_DEFAULT_CONFIG',
      'mergeMkiOverflowTabConfig',
    ]) {
      expect(exported).not.toContain(internal);
    }
  });
});
