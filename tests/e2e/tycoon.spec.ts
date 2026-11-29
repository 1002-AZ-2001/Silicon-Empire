import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const euros = (amount: number) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(amount);
const cash = (page: Page) => page.getByLabel('Trésorerie', { exact: true });
const fast = (page: Page) => page.getByRole('group', { name: 'Vitesse de la vente' }).getByRole('button', { name: '×4' }).click();

/** Design the gaming PC of the scenario: dedicated high-end card, stock cooler, 1 499 €, 100 units. */
async function designNova(page: Page) {
  await page.getByRole('radio', { name: /Gaming/ }).check();
  await page.getByLabel('Nom du modèle').fill('Nova G1');
  await page.getByRole('radio', { name: /Voltrane G16/ }).check();
  await page.getByLabel(/Prix de vente/).fill('1499');
  await page.getByLabel(/Taille de la série/).fill('100');
}

test('sort un PC gaming critiqué pour son bruit, le révise avec un meilleur refroidissement et le relance après un rechargement', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Nouvelle partie' }).click();
  await expect(page.getByRole('heading', { name: 'Nouveau PC' })).toBeVisible();
  await expect(cash(page)).toHaveText(euros(150_000));

  await designNova(page);
  const sheet = page.getByRole('complementary', { name: 'Fiche du PC' });
  // The trade-offs show before the launch: a loud, powerful, dear PC.
  await expect(sheet).toContainText('1 035 €');
  await expect(sheet).toContainText('60,7 dB');
  await expect(sheet).toContainText(`${euros(108_500)}`);
  await page.getByRole('radio', { name: /Ventirad tour/ }).check();
  await expect(sheet).toContainText('37,9 dB');
  await expect(sheet).toContainText('1 075 €');
  await page.getByRole('radio', { name: /Ventirad d’origine/ }).check();

  await page.getByRole('button', { name: 'Lancer la série' }).click();
  // The investment is charged once, at the launch.
  await expect(cash(page)).toHaveText(euros(41_500));
  await expect(page.getByRole('article', { name: 'Vente en cours' })).toBeVisible();
  await fast(page);
  const first = page.getByRole('heading', { name: 'Rapport · Nova G1 (rév. 1)' });
  await expect(first).toBeVisible({ timeout: 20_000 });
  const why = page.getByRole('region', { name: 'Pourquoi ce résultat' });
  await expect(why.getByRole('listitem').first()).toContainText('Trop bruyant (60,7 dB en charge) : environ 33 ventes perdues.');
  await expect(page.getByText('« Un vrai sèche-cheveux en charge ! »')).toBeVisible();
  await expect(page.getByText('« Il fait tourner tout ce que je lui donne. »')).toBeVisible();
  await expect(page.getByText('Un meilleur refroidissement réduirait le bruit')).toBeVisible();
  const firstResult = page.getByRole('definition').filter({ hasText: /^\+/ });
  await expect(firstResult).toHaveText(`+${euros(2_196)}`);

  // Second revision: same price and series, a quieter cooler.
  await page.getByRole('button', { name: 'Réviser ce modèle' }).click();
  await expect(page.getByRole('heading', { name: 'Révision 2 de Nova G1' })).toBeVisible();
  await expect(page.getByLabel(/Prix de vente/)).toHaveValue('1499');
  await page.getByRole('radio', { name: /Ventirad tour/ }).check();
  await page.getByRole('button', { name: 'Lancer la série' }).click();
  await fast(page);
  const sale = page.getByRole('article', { name: 'Vente en cours' });
  await expect(sale).toContainText(/Jour (1[0-9]|2[0-4]) sur 30/, { timeout: 15_000 });
  await page.getByRole('group', { name: 'Vitesse de la vente' }).getByRole('button', { name: 'Pause' }).click();
  const before = await sale.innerText();
  const day = before.match(/Jour \d+ sur 30/)?.[0] ?? '';
  const sold = before.match(/\d+ \/ 100 vendus/)?.[0] ?? '';
  expect(day).not.toBe('');
  const beforeCash = await cash(page).innerText();

  await page.reload();
  await page.getByRole('button', { name: /Reprendre la partie/ }).click();
  // Every unit cashed in before the reload is still there, and no day was played twice.
  const resumed = page.getByRole('article', { name: 'Vente en cours' });
  await expect(resumed).toContainText(day);
  await expect(resumed).toContainText(sold);
  await expect(cash(page)).toHaveText(beforeCash);
  await fast(page);
  await expect(page.getByRole('heading', { name: 'Rapport · Nova G1 (rév. 2)' })).toBeVisible({ timeout: 20_000 });
  const compare = page.getByRole('table');
  await expect(compare.getByRole('row', { name: /Bruit en charge/ })).toContainText('60,7 dB');
  await expect(compare.getByRole('row', { name: /Bruit en charge/ })).toContainText('37,9 dB');
  await expect(compare.getByRole('row', { name: /Coût unitaire/ })).toContainText('1 075 €');
  await expect(compare.getByRole('row', { name: /Vendus/ })).toContainText('100');
  await expect(page.getByText('« On ne l’entend presque pas. »')).toBeVisible();
  await expect(page.getByRole('definition').filter({ hasText: /^\+/ })).toHaveText(`+${euros(37_400)}`);
  expect(errors).toEqual([]);
});

test('refuse un lancement que la trésorerie ne couvre pas et suit la langue choisie au menu', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Langue').selectOption('en');
  await expect(page.getByRole('button', { name: 'New game' })).toBeVisible();
  await page.getByLabel('Language').selectOption('fr');
  await page.getByRole('button', { name: 'Nouvelle partie' }).click();
  await designNova(page);
  await page.getByLabel(/Taille de la série/).fill('500');
  await expect(page.getByText('Trésorerie insuffisante pour cette série.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Lancer la série' })).toBeDisabled();
  await page.getByLabel(/Taille de la série/).fill('40');
  await expect(page.getByRole('button', { name: 'Lancer la série' })).toBeEnabled();
});
