import type { Page } from '@playwright/test';

/** Opens a step by its name in the navigation. */
export const openStep = (page: Page, name: string) =>
  page.getByRole('navigation').getByRole('button', { name }).click();
