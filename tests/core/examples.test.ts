import { expect, test } from 'vitest';
import { saveProject } from '../../src/core/model';
import { network, NETWORK_NAMES } from '../fixtures/networks';

// The acceptance test in Packet Tracer uses these files, so they must match the reference configurations.
test.each(NETWORK_NAMES)('examples/%s.json is up to date', async (name) => {
  await expect(saveProject(network(name))).toMatchFileSnapshot(`../../examples/${name}.json`);
});
