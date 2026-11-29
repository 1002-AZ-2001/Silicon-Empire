import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const capital = (page: Page) => page.getByLabel('Capital disponible', { exact: true });
const equipment = (page: Page) => page.getByLabel('Équipements installés', { exact: true });
const inspector = (page: Page) => page.getByRole('complementary', { name: 'Inspection' });
const canvas = (page: Page) => page.getByRole('region', { name: 'Grille interactive de l’atelier' });
const coordinates = (page: Page) => page.getByLabel('Case survolée');
/** Value of the Orientation row in the inspector (ports also list directions). */
const orientation = (page: Page) => inspector(page).locator('.machine-stats > div', { has: page.getByText('Orientation', { exact: true }) }).locator('dd');
const euros = (amount: number) => new Intl.NumberFormat('fr-FR', {
  style: 'currency', currency: 'EUR', maximumFractionDigits: 0,
}).format(amount);

/** Sandbox games unlock every building; `progression: true` starts the classic mode at tier 0; `career` starts from zero. */
async function startWorkshop(page: Page, name: string, { progression = false, career = false, top = !career }: { progression?: boolean; career?: boolean; top?: boolean } = {}) {
  await page.getByLabel('Nom de l’atelier').fill(name);
  await page.getByRole('radio', { name: career ? /^Carrière/ : progression ? /^Classique/ : /^Bac à sable/ }).check();
  await page.getByRole('button', { name: 'Nouvelle partie' }).click();
  // The old workshop plot is chosen by default: same land and capital as before plots existed.
  await page.getByRole('dialog', { name: 'Choisissez votre terrain' }).getByRole('button', { name: /^Acheter ce terrain/ }).click();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  // A career opens on the choice of its specialty: the test switches the view after it.
  if (top) await topView(page);
}

/** The 3D view straight down: 32 pixels per tile at 100 %, north up, as the tests' tile helpers expect. */
async function topView(page: Page) {
  await expect(canvas(page)).toBeVisible();
  const toggle = page.getByRole('button', { name: 'Vue de dessus' });
  if (await toggle.getAttribute('aria-pressed') !== 'true') await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
}

async function resumeFixture(page: Page, saved: { name: string } & Record<string, unknown>) {
  await page.goto('/');
  await expect(page.getByText('Aucun atelier enregistré')).toBeVisible();
  await page.evaluate(value => new Promise<void>((resolve, reject) => {
    const opening = indexedDB.open('silicon-empire', 1);
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const db = opening.result;
      const transaction = db.transaction('workshops', 'readwrite');
      transaction.objectStore('workshops').put(value);
      transaction.oncomplete = () => { db.close(); resolve(); };
      transaction.onabort = () => { db.close(); reject(transaction.error); };
    };
  }), saved);
  await page.reload();
  await page.getByRole('button', { name: `Reprendre ${saved.name}` }).click();
  await topView(page);
}

async function tileAtCenterZoom(page: Page, x: number, y: number) {
  const box = await canvas(page).boundingBox();
  if (!box) throw new Error('La grille est invisible.');
  return {
    x: Math.floor(box.x + box.width / 2 + (x + 0.5 - 32) * 32),
    y: Math.floor(box.y + box.height / 2 + (y + 0.5 - 32) * 32),
  };
}

async function clickTile(page: Page, x: number, y: number) {
  const point = await tileAtCenterZoom(page, x, y);
  await page.mouse.click(point.x, point.y);
}

async function readPixel(page: Page, screenX: number, screenY: number) {
  return canvas(page).evaluate((node: HTMLCanvasElement, point) => {
    const bounds = node.getBoundingClientRect();
    const x = Math.floor((point.x - bounds.left) * node.width / bounds.width);
    const y = Math.floor((point.y - bounds.top) * node.height / bounds.height);
    // The 3D view keeps its drawing buffer: copy it to read one pixel.
    const copy = document.createElement('canvas');
    copy.width = node.width;
    copy.height = node.height;
    const context = copy.getContext('2d');
    context?.drawImage(node, 0, 0);
    const pixel = context?.getImageData(x, y, 1, 1).data;
    if (!pixel) throw new Error('Pixel de la grille illisible.');
    return Array.from(pixel);
  }, { x: screenX, y: screenY });
}

test('construit et pivote sur la grille, refuse une collision et inspecte toute l’emprise', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.goto('/');
  await startWorkshop(page, 'Atelier du Nord');
  await expect(capital(page)).toHaveText(euros(25_000));
  await expect(equipment(page)).toHaveText('0');
  const point = await tileAtCenterZoom(page, 32, 32);
  await expect.poll(async () => (await readPixel(page, point.x, point.y))[3]).toBe(255);
  const floor = await readPixel(page, point.x, point.y);

  await page.getByRole('button', { name: /^Banc de test/ }).click();
  await page.mouse.move(point.x, point.y);
  await expect(inspector(page).getByText('Placement possible')).toBeVisible();
  await expect.poll(() => readPixel(page, point.x, point.y)).not.toEqual(floor);
  await page.keyboard.press('r');
  await expect(orientation(page)).toHaveText('Est');
  await expect(inspector(page).getByText('1 × 2')).toBeVisible();
  await page.mouse.click(point.x, point.y);
  await expect(capital(page)).toHaveText(euros(22_600));
  await expect(equipment(page)).toHaveText('1');
  await expect(inspector(page).getByText(/cases sont déjà occupées/).first()).toBeVisible();
  await page.mouse.click(point.x, point.y);
  await expect(inspector(page).getByRole('status')).toHaveText(/cases sont déjà occupées/);
  await expect(capital(page)).toHaveText(euros(22_600));

  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /^Inspecter/ })).toHaveAttribute('aria-pressed', 'true');
  await clickTile(page, 32, 33);
  await expect(inspector(page).getByRole('heading', { name: 'Banc de test' })).toBeVisible();
  await expect(inspector(page).getByText('33, 33')).toBeVisible();
  await expect(orientation(page)).toHaveText('Est');
  await page.getByRole('button', { name: /^Pivoter/ }).click();
  await expect(orientation(page)).toHaveText('Sud');
  await expect(inspector(page).getByText('2 × 1')).toBeVisible();
  await expect(capital(page)).toHaveText(euros(22_600));
  expect(pageErrors).toEqual([]);
});

test('vue 3D isométrique : vise le centre, tourne par quarts de tour, construit et garde la vue de dessus après reprise', async ({ page }) => {
  await page.goto('/');
  await startWorkshop(page, 'Vue isométrique', { top: false });
  const top = page.getByRole('button', { name: 'Vue de dessus' });
  await expect(top).toHaveAttribute('aria-pressed', 'false');
  const box = await canvas(page).boundingBox();
  if (!box) throw new Error('La grille est invisible.');
  const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  // The view is centred on the corner of four tiles at the middle of the owned land. Seen from the first
  // corner, the screen's right runs south-east: a little right of the centre is tile 33, 33.
  await page.mouse.move(centre.x + 10, centre.y);
  await expect(coordinates(page)).toHaveText('X 33 / Y 33');
  // A quarter turn later, the screen's up runs south-east: the same tile is a little above the centre.
  await page.getByRole('button', { name: 'Tourner la vue à droite' }).click();
  const inside = { x: centre.x, y: centre.y - 10 };
  await page.mouse.move(inside.x, inside.y);
  await expect(coordinates(page)).toHaveText('X 33 / Y 33');
  await page.getByRole('button', { name: /^Stockage/ }).click();
  await page.mouse.click(inside.x, inside.y);
  await expect(equipment(page)).toHaveText('1');
  await page.keyboard.press('Escape');
  await page.mouse.click(inside.x, inside.y);
  await expect(inspector(page).getByRole('heading', { name: 'Stockage' })).toBeVisible();
  await expect(inspector(page).getByText('33, 33')).toBeVisible();

  await page.keyboard.press('v');
  await expect(top).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(page.getByText('Atelier enregistré', { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Reprendre Vue isométrique' }).click();
  await expect(page.getByRole('button', { name: 'Vue de dessus' })).toHaveAttribute('aria-pressed', 'true');
});

test('affiche une infobulle au survol, les calques Énergie et Production et une mini-carte qui déplace la vue', async ({ page }) => {
  await page.goto('/');
  await startWorkshop(page, 'Calques');
  await page.getByRole('button', { name: /^Banc de test/ }).click();
  await clickTile(page, 32, 32);
  await page.keyboard.press('Escape');
  const point = await tileAtCenterZoom(page, 32, 32);
  await page.mouse.move(point.x, point.y);
  const tooltip = page.getByRole('tooltip');
  await expect(tooltip).toContainText('Banc de test');
  await expect(tooltip).toContainText('/min');

  const layers = page.getByRole('group', { name: 'Calques' });
  await expect(layers.getByRole('button', { name: 'Aucun' })).toHaveAttribute('aria-pressed', 'true');
  await layers.getByRole('button', { name: 'Production' }).click();
  await expect(layers.getByRole('button', { name: 'Production' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Coupé / bloqué')).toBeVisible();
  await expect.poll(() => readPixel(page, point.x, point.y)).not.toEqual(await readPixel(page, point.x, point.y + 80));
  await layers.getByRole('button', { name: 'Énergie' }).click();
  await expect(page.getByText('Source d’énergie')).toBeVisible();
  await layers.getByRole('button', { name: 'Aucun' }).click();
  await expect(page.getByText('Coupé / bloqué')).toBeHidden();

  // A click on the minimap's corner moves the view there: the tile under the screen centre changes.
  const box = await canvas(page).boundingBox();
  if (!box) throw new Error('La grille est invisible.');
  const centre = { x: box.x + box.width / 2 + 16, y: box.y + box.height / 2 + 16 };
  await page.mouse.move(centre.x, centre.y);
  await expect(coordinates(page)).toHaveText('X 33 / Y 33');
  const minimap = page.getByRole('img', { name: 'Mini-carte' });
  const map = await minimap.boundingBox();
  if (!map) throw new Error('La mini-carte est invisible.');
  await minimap.click({ position: { x: map.width * 0.8, y: map.height * 0.8 } });
  await page.mouse.move(centre.x + 1, centre.y);
  await expect(coordinates(page)).not.toHaveText('X 33 / Y 33');
});

test('zoome sous le pointeur, recentre et déplace la caméra sans construire pendant un glisser', async ({ page }) => {
  await page.goto('/');
  await startWorkshop(page, 'Vue de l’atelier');
  const point = await tileAtCenterZoom(page, 36, 34);
  await page.mouse.move(point.x, point.y);
  await expect(coordinates(page)).toHaveText('X 37 / Y 35');
  await page.mouse.wheel(0, -120);
  await expect(page.getByLabel('Zoom', { exact: true })).not.toHaveText(/^100/);
  await expect(coordinates(page)).toHaveText('X 37 / Y 35');
  await page.getByRole('button', { name: 'Recentrer la carte' }).click();
  await expect(page.getByLabel('Zoom', { exact: true })).toHaveText(/^100/);

  await page.keyboard.press('1');
  await expect(page.getByRole('button', { name: /^Stockage/ })).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.move(point.x, point.y);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(point.x - 96, point.y, { steps: 6 });
  await page.mouse.up({ button: 'right' });
  await page.mouse.move(point.x, point.y);
  await expect(coordinates(page)).toHaveText('X 40 / Y 35');
  await expect(equipment(page)).toHaveText('0');

  await page.keyboard.down('z');
  try {
    await expect(coordinates(page)).not.toHaveText('X 40 / Y 35');
  } finally {
    await page.keyboard.up('z');
  }
  await page.getByRole('button', { name: 'Recentrer la carte' }).click();
  await page.mouse.move(point.x, point.y);
  await expect(coordinates(page)).toHaveText('X 37 / Y 35');
});

test('refuse de construire hors du terrain puis achète la parcelle voisine pour s’y installer', async ({ page }) => {
  await page.goto('/');
  await startWorkshop(page, 'Limite de l’atelier');
  await page.getByRole('button', { name: /^Réception/ }).click();
  const box = await canvas(page).boundingBox();
  if (!box) throw new Error('La grille est invisible.');
  const right = box.x + box.width;
  const y = box.y + box.height / 2 + 16;

  await page.mouse.move(right - 28, y);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(box.x + 28, y, { steps: 8 });
  await page.mouse.up({ button: 'right' });
  // The camera moved by the drag length: the last owned column is now that far to the left.
  const lastColumn = box.x + box.width / 2 + (63.5 - 32) * 32 - (box.width - 56);
  await page.mouse.move(lastColumn, y);
  await expect(coordinates(page)).toHaveText('X 64 / Y 33');
  const notOwned = 'Ce terrain n’est pas encore à vous : achetez la parcelle.';
  await expect(inspector(page).getByText(notOwned)).toBeVisible();
  await page.mouse.click(lastColumn, y);
  await expect(inspector(page).getByRole('status')).toHaveText(notOwned);
  await expect(equipment(page)).toHaveText('0');
  await expect(capital(page)).toHaveText(euros(25_000));

  await page.keyboard.press('Escape');
  await page.mouse.click(lastColumn + 64, y);
  await expect(inspector(page).getByRole('heading', { name: 'Parcelle 7' })).toBeVisible();
  await inspector(page).getByRole('button', { name: `Acheter la parcelle · ${euros(10_000)}` }).click();
  await expect(page.getByText(`Parcelle achetée pour ${euros(10_000)}.`)).toBeVisible();
  await expect(capital(page)).toHaveText(euros(15_000));
  await expect(page.getByText('5 parcelles possédées')).toBeVisible();
  await page.getByRole('button', { name: /^Réception/ }).click();
  await page.mouse.click(lastColumn, y);
  await expect(equipment(page)).toHaveText('1');
  await expect(capital(page)).toHaveText(euros(15_000 - 4_200));
});

test('refuse une construction quand le capital est insuffisant', async ({ page }) => {
  await page.goto('/');
  await startWorkshop(page, 'Budget construction');
  await page.getByRole('button', { name: /^Réception/ }).click();

  for (const x of [24, 28, 32, 36, 40]) await clickTile(page, x, 28);
  await expect(equipment(page)).toHaveText('5');
  await expect(capital(page)).toHaveText(euros(4_000));
  await clickTile(page, 30, 32);
  await expect(inspector(page).getByRole('status')).toHaveText('Capital insuffisant pour cette construction.');
  await expect(equipment(page)).toHaveText('5');
  await expect(capital(page)).toHaveText(euros(4_000));
});

test('confirme la démolition et rembourse la moitié du prix payé', async ({ page }) => {
  await page.goto('/');
  await startWorkshop(page, 'Démolition');
  await page.getByRole('button', { name: /^Stockage/ }).click();
  await clickTile(page, 32, 32);
  await expect(capital(page)).toHaveText(euros(24_400));
  await page.getByRole('button', { name: /^Démolir/ }).click();
  await clickTile(page, 32, 32);
  const dialog = page.getByRole('dialog', { name: /Démolir cet équipement/ });
  await expect(dialog).toContainText(euros(300));
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(equipment(page)).toHaveText('1');
  await expect(capital(page)).toHaveText(euros(24_400));

  await clickTile(page, 32, 32);
  await dialog.getByRole('button', { name: 'Confirmer la démolition' }).click();
  await expect(equipment(page)).toHaveText('0');
  await expect(capital(page)).toHaveText(euros(24_700));
});

test('démolit plusieurs équipements d’un glissé et déplace une machine sans frais', async ({ page }) => {
  await page.goto('/');
  await startWorkshop(page, 'Édition');
  await page.getByRole('button', { name: /^Stockage/ }).click();
  for (const x of [30, 32, 34]) await clickTile(page, x, 32);
  await expect(equipment(page)).toHaveText('3');
  await expect(capital(page)).toHaveText(euros(23_200));

  await page.getByRole('button', { name: /^Démolir/ }).click();
  const from = await tileAtCenterZoom(page, 29, 31);
  const to = await tileAtCenterZoom(page, 32, 33);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await page.mouse.up();
  const dialog = page.getByRole('dialog', { name: 'Démolir 2 équipements\u2009?' });
  await expect(dialog).toContainText(euros(600));
  await dialog.getByRole('button', { name: 'Confirmer la démolition' }).click();
  await expect(page.getByText('2 équipements démolis. Remboursement crédité.')).toBeVisible();
  await expect(equipment(page)).toHaveText('1');
  await expect(capital(page)).toHaveText(euros(23_800));

  await page.keyboard.press('m');
  await expect(page.getByRole('button', { name: /^Déplacer/ })).toHaveAttribute('aria-pressed', 'true');
  await clickTile(page, 34, 32);
  await expect(page.getByText('Choisissez la destination. R pivote, Échap annule.')).toBeVisible();
  await page.keyboard.press('r');
  await clickTile(page, 36, 30);
  await expect(page.getByText('Équipement déplacé avec son contenu.')).toBeVisible();
  await expect(capital(page)).toHaveText(euros(23_800));
  await page.keyboard.press('i');
  await clickTile(page, 34, 32);
  await expect(inspector(page).getByRole('heading', { name: 'Casier de stockage' })).toHaveCount(0);
  await clickTile(page, 36, 30);
  await expect(inspector(page).getByRole('heading', { name: 'Casier de stockage' })).toBeVisible();
  await expect(orientation(page)).toHaveText('Est');
});

test('améliore un quai en Mk2, relie un tunnel et raccorde une ligne à un convoyeur existant', async ({ page }) => {
  await page.goto('/');
  await startWorkshop(page, 'Logistique');
  await page.getByRole('button', { name: /^Réception/ }).click();
  await clickTile(page, 30, 32);
  await page.keyboard.press('Escape');
  await clickTile(page, 30, 32);
  const stats = inspector(page).locator('.machine-stats');
  await expect(stats.first()).toContainText('NiveauMk1');
  await expect(inspector(page).getByLabel('Stock', { exact: true })).toHaveText('0 / 100');
  await inspector(page).getByRole('button', { name: `Améliorer en Mk2 · ${euros(2_100)}` }).click();
  await expect(capital(page)).toHaveText(euros(25_000 - 4_200 - 2_100));
  await expect(inspector(page).getByLabel('Stock', { exact: true })).toHaveText('0 / 200');
  await expect(inspector(page).getByText('Sortie', { exact: true })).toHaveCount(2);

  await page.getByRole('button', { name: /^Entrée tunnel/ }).click();
  await clickTile(page, 36, 34);
  await page.getByRole('button', { name: /^Sortie tunnel/ }).click();
  await clickTile(page, 36, 31);
  await page.keyboard.press('Escape');
  await clickTile(page, 36, 34);
  await expect(inspector(page).locator('.logistics-stats')).toContainText('DestinationSortie de tunnel');

  await page.getByRole('button', { name: /^Convoyeur/ }).first().click();
  const drag = async (from: [number, number], to: [number, number]) => {
    const a = await tileAtCenterZoom(page, ...from);
    const b = await tileAtCenterZoom(page, ...to);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 6 });
  };
  await drag([38, 28], [40, 28]);
  await page.mouse.up();
  await expect(equipment(page)).toHaveText('6');
  // Starting on the last conveyor turns it and only prices the new tiles.
  await drag([40, 28], [40, 30]);
  await expect(inspector(page).getByLabel('Coût du tracé')).toHaveText(euros(80));
  await page.mouse.up();
  await expect(equipment(page)).toHaveText('8');
});

test('fait passer une ligne à l’étage au-dessus d’un convoyeur, entre deux rampes', async ({ page }) => {
  await page.goto('/');
  await startWorkshop(page, 'Passerelle');
  await page.getByRole('button', { name: /^Rampe ↑/ }).click();
  await clickTile(page, 32, 34);
  await page.getByRole('button', { name: /^Convoyeur/ }).first().click();
  const drag = async (from: [number, number], to: [number, number]) => {
    const a = await tileAtCenterZoom(page, ...from);
    const b = await tileAtCenterZoom(page, ...to);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 6 });
    await page.mouse.up();
  };
  await drag([29, 32], [35, 32]);
  await expect(equipment(page)).toHaveText('8');
  const upper = page.getByRole('button', { name: /^Étage/ });
  await page.keyboard.press('e');
  await expect(upper).toHaveAttribute('aria-pressed', 'true');
  const before = await capital(page).innerText();
  // The line ends above free ground: a ramp down is laid there automatically.
  await drag([32, 33], [32, 31]);
  await expect(page.getByText(`3 convoyeurs construits pour ${euros(310)}.`)).toBeVisible();
  await expect(capital(page)).not.toHaveText(before);
  await page.getByRole('button', { name: /^Rampe ↓/ }).click();
  await clickTile(page, 32, 30);
  await expect(equipment(page)).toHaveText('12');
  await page.keyboard.press('i');
  await clickTile(page, 32, 31);
  await expect(inspector(page).getByRole('heading', { name: 'Rampe descendante' })).toBeVisible();
  await page.keyboard.press('i');
  await clickTile(page, 32, 32);
  await expect(inspector(page).locator('.machine-stats').first()).toContainText('NiveauÉtage');
  await upper.click();
  await clickTile(page, 32, 32);
  await expect(inspector(page).locator('.machine-stats').first()).toContainText('SensEst');
  await expect(inspector(page).locator('.machine-stats').first()).toContainText('NiveauSol');
});

test('pose seul les rampes d’une ligne à l’étage tracée au-dessus d’un convoyeur', async ({ page }) => {
  await page.goto('/');
  await startWorkshop(page, 'Rampes');
  await page.getByRole('button', { name: /^Convoyeur/ }).first().click();
  const drag = async (from: [number, number], to: [number, number]) => {
    const a = await tileAtCenterZoom(page, ...from);
    const b = await tileAtCenterZoom(page, ...to);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 6 });
    await page.mouse.up();
  };
  await drag([29, 32], [35, 32]);
  await expect(equipment(page)).toHaveText('7');
  await page.keyboard.press('e');
  await drag([32, 34], [32, 30]);
  await expect(equipment(page)).toHaveText('12');
  await page.keyboard.press('e');
  await page.keyboard.press('i');
  await clickTile(page, 32, 34);
  await expect(inspector(page).getByRole('heading', { name: 'Rampe montante' })).toBeVisible();
  await clickTile(page, 32, 30);
  await expect(inspector(page).getByRole('heading', { name: 'Rampe descendante' })).toBeVisible();
});

test('règle la cadence avec des modules, choisit la recette alternative et planifie un débit', async ({ page }) => {
  await page.goto('/');
  await startWorkshop(page, 'Cadence');
  await page.getByRole('button', { name: /^Four\b/ }).click();
  await clickTile(page, 30, 30);
  await page.keyboard.press('i');
  await clickTile(page, 30, 30);
  const rates = inspector(page).locator('.rate-stats');
  await expect(rates).toContainText('Débit nominal10/min Poudre céramique');
  await expect(rates).toContainText('Débit réel (dernière minute)');
  await inspector(page).getByRole('button', { name: `Ajouter un module · ${euros(3_000)}` }).click();
  await expect(inspector(page)).toContainText('Plafond 150');
  const slider = inspector(page).getByRole('slider', { name: 'Cadence' });
  await slider.fill('150');
  await slider.blur();
  await expect(rates).toContainText('Débit nominal15/min Poudre céramique');
  await inspector(page).getByRole('combobox', { name: 'Recette' }).selectOption('alternate');
  await expect(inspector(page).getByRole('combobox', { name: 'Recette' })).toHaveValue('alternate');
  await expect(rates).toContainText('Minerai de fer');

  await page.getByRole('button', { name: 'Planificateur' }).click();
  const planner = page.getByRole('dialog', { name: 'Planificateur' });
  await planner.getByLabel('Produit').selectOption('ceramic-powder');
  await planner.getByLabel('Débit visé (unités/min)').fill('15');
  await expect(planner.getByRole('table', { name: 'Calculateur' })).toContainText('2 (1,5)75');
  await planner.getByRole('tab', { name: 'Bilan de l’usine' }).click();
  await expect(planner.getByRole('table', { name: 'Bilan de l’usine' })).toContainText('Poudre céramique');
  await planner.getByRole('button', { name: 'Fermer' }).click();
});

test('règle une presse sur sa recette alternative, la diagnostique, mesure son débit réel et retrouve ses réglages', async ({ page }) => {
  await page.goto('/');
  await startWorkshop(page, 'Atelier Cadence');
  const speed = page.getByRole('group', { name: 'Vitesse de simulation' });
  await speed.getByRole('button', { name: 'Pause' }).click();
  const build = async (name: RegExp, x: number, y: number) => {
    await page.getByRole('button', { name }).click();
    await clickTile(page, x, y);
  };
  await build(/^Réception/, 30, 36);
  await build(/^Presse/, 31, 33);
  await build(/^Réseau/, 28, 33);
  await build(/^Câble/, 30, 33);
  await build(/^Convoyeur/, 31, 35);
  await page.keyboard.press('i');
  await clickTile(page, 31, 33);
  const machine = inspector(page);
  await machine.getByRole('combobox', { name: 'Recette' }).selectOption('alternate');
  await expect(machine.getByRole('list', { name: 'Recette' })).toContainText('2 × Feuille de cuivre');
  await machine.getByRole('button', { name: `Ajouter un module · ${euros(3_000)}` }).click();
  await machine.getByRole('group', { name: 'Préréglages' }).getByRole('button', { name: '150 %' }).click();
  await expect(machine.getByRole('slider', { name: 'Cadence' })).toHaveValue('150');

  const openPlanner = page.getByRole('button', { name: 'Planificateur', exact: true });
  const planner = page.getByRole('dialog', { name: 'Planificateur' });
  await openPlanner.click();
  await planner.getByLabel('Produit').selectOption('capacitor-reel');
  await planner.getByLabel('Débit visé (unités/min)').fill('5');
  await planner.getByRole('checkbox', { name: 'Presse à condensateurs · Céramique allégée' }).check();
  // The alternative makes 4 reels a minute at 100 %: two machines at 63 %.
  await expect(planner.getByRole('table', { name: 'Calculateur' })).toContainText('2 (1,25)63');
  await expect(planner.getByRole('region', { name: 'Diagnostic du site' })).toContainText('En attente de pièces');
  await planner.getByRole('button', { name: 'Voir Presse à condensateurs' }).click();
  await expect(machine.getByRole('heading', { name: 'Presse à condensateurs' })).toBeVisible();

  await page.getByRole('button', { name: 'Boutique', exact: true }).click();
  const shop = page.getByRole('dialog', { name: 'Boutique de composants' });
  for (const item of ['Poudre céramique', 'Feuille de cuivre']) {
    await shop.getByRole('listitem', { name: item, exact: true }).getByRole('button', { name: 'Ajouter un lot' }).click();
  }
  await shop.getByRole('region', { name: 'Panier' }).getByRole('button', { name: /^Commander/ }).click();
  await shop.getByRole('button', { name: 'Fermer' }).click();
  await speed.getByRole('button', { name: '×5' }).click();
  await openPlanner.click();
  await planner.getByRole('tab', { name: 'Bilan de l’usine' }).click();
  const reels = planner.getByRole('table', { name: 'Bilan de l’usine' }).getByRole('row', { name: /Bobine de condensateurs/ });
  await expect(reels.getByRole('cell').nth(1)).toHaveText(/[1-9]/, { timeout: 20_000 });
  await planner.getByRole('button', { name: 'Fermer' }).click();
  await speed.getByRole('button', { name: 'Pause' }).click();

  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(page.getByText('Atelier enregistré', { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Reprendre Atelier Cadence', exact: true }).click();
  await expect(canvas(page)).toBeVisible();
  await clickTile(page, 31, 33);
  await expect(machine.getByRole('slider', { name: 'Cadence' })).toHaveValue('150');
  await expect(machine.getByRole('combobox', { name: 'Recette' })).toHaveValue('alternate');
});

test('pose un répartiteur intelligent à la place d’un convoyeur, règle ses sorties et retire des objets d’une machine', async ({ page }) => {
  await page.goto('/');
  await startWorkshop(page, 'Tri malin');
  const speed = page.getByRole('group', { name: 'Vitesse de simulation' });
  await speed.getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: /^Convoyeur/ }).first().click();
  const a = await tileAtCenterZoom(page, 30, 36);
  const b = await tileAtCenterZoom(page, 30, 32);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 6 });
  await page.mouse.up();
  await expect(equipment(page)).toHaveText('5');
  await page.getByRole('button', { name: /^Rép\. intelligent/ }).click();
  await tileAtCenterZoom(page, 30, 34).then(point => page.mouse.move(point.x, point.y));
  await expect(inspector(page)).toContainText('Remplace 1 convoyeur');
  await clickTile(page, 30, 34);
  await expect(equipment(page)).toHaveText('5');
  await page.keyboard.press('i');
  await clickTile(page, 30, 34);
  await expect(inspector(page).getByRole('heading', { name: 'Répartiteur intelligent' })).toBeVisible();
  const rules = inspector(page).locator('.smart-rules');
  await rules.getByRole('combobox', { name: 'Sortie gauche', exact: true }).selectOption('items');
  await rules.getByRole('combobox', { name: 'Sortie gauche · Objet 1' }).selectOption('carton');
  await rules.getByRole('combobox', { name: 'Sortie avant', exact: true }).selectOption('rest');
  await rules.getByRole('combobox', { name: 'Sortie droite', exact: true }).selectOption('overflow');
  await expect(rules.getByRole('combobox', { name: 'Sortie gauche · Objet 1' })).toHaveValue('carton');
  await expect(rules.getByRole('combobox', { name: 'Sortie droite', exact: true })).toHaveValue('overflow');

  await page.getByRole('button', { name: /^Four\b/ }).click();
  await clickTile(page, 40, 30);
  await page.getByRole('button', { name: /^Stockage/ }).click();
  await clickTile(page, 44, 30);
  await page.getByRole('button', { name: /^Réception/ }).click();
  await clickTile(page, 39, 33);
  await page.getByRole('button', { name: /^Convoyeur/ }).first().click();
  await clickTile(page, 40, 32);
  await page.getByRole('button', { name: 'Boutique', exact: true }).click();
  const shop = page.getByRole('dialog', { name: 'Boutique de composants' });
  await shop.getByRole('listitem', { name: 'Sable de quartz', exact: true }).getByRole('button', { name: 'Ajouter un lot' }).click();
  await shop.getByRole('region', { name: 'Panier' }).getByRole('button', { name: /^Commander/ }).click();
  await shop.getByRole('button', { name: 'Fermer' }).click();
  await speed.getByRole('button', { name: '×5' }).click();
  await page.keyboard.press('i');
  await clickTile(page, 40, 30);
  // Mk1 buffers hold four batches: eight sand for two per batch.
  await expect(inspector(page).getByRole('list', { name: 'Recette' })).toContainText('8 / 8', { timeout: 20_000 });
  await speed.getByRole('button', { name: 'Pause' }).click();
  const tools = inspector(page).locator('form', { has: page.getByRole('heading', { name: 'Retirer de la machine' }) });
  await tools.getByLabel('Quantité').fill('5');
  await tools.getByRole('button', { name: 'Récupérer' }).click();
  await expect(inspector(page).getByRole('list', { name: 'Recette' })).toContainText('3 / 8');
  const before = await capital(page).innerText();
  await tools.getByLabel('Quantité').fill('3');
  await tools.getByRole('button', { name: /^Revendre/ }).click();
  await expect(capital(page)).not.toHaveText(before);
  await expect(inspector(page).getByRole('heading', { name: 'Retirer de la machine' })).toBeHidden();
});

test('améliore un quai de réception, réserve une sortie et règle les lots de réassort', async ({ page }) => {
  await page.goto('/');
  await startWorkshop(page, 'Quai central');
  await page.getByRole('group', { name: 'Vitesse de simulation' }).getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: /^Réception/ }).click();
  await clickTile(page, 30, 32);
  await page.keyboard.press('i');
  await clickTile(page, 30, 32);
  await inspector(page).getByRole('button', { name: `Améliorer en Mk2 · ${euros(2_100)}` }).click();
  await expect(inspector(page)).toContainText('Livraisons économiques 25 % plus rapides');
  await inspector(page).getByLabel('Sortie 2').selectOption('carton');
  await expect(inspector(page).getByLabel('Sortie 2')).toHaveValue('carton');
  await expect(inspector(page).getByLabel('Sortie 1').locator('option', { hasText: 'Carton' })).toHaveCount(0);
  await inspector(page).getByRole('checkbox', { name: 'Carton' }).check();
  await inspector(page).getByLabel('Lots gardés en stock').selectOption('3');
  await expect(inspector(page).getByLabel('Lots gardés en stock')).toHaveValue('3');
  await expect(inspector(page)).toContainText('Articles suivis : 1 / 5');
});

test('pose des tuyaux, choisit la recette d’une fonderie et accepte un contrat affecté à un quai', async ({ page }) => {
  await page.goto('/');
  await startWorkshop(page, 'Contrats');
  await page.getByRole('group', { name: 'Vitesse de simulation' }).getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('tab', { name: 'Fluides' }).click();
  await page.getByRole('button', { name: /^Tuyau/ }).click();
  await clickTile(page, 28, 30);
  await expect(page.getByText('1 tuyau posé pour')).toBeVisible();
  await page.getByRole('tab', { name: 'Tout' }).click();
  await page.getByRole('button', { name: /^Fonte/ }).click();
  await clickTile(page, 30, 30);
  await page.keyboard.press('i');
  await clickTile(page, 30, 30);
  await expect(inspector(page).getByRole('heading', { name: 'Fonderie de minerai' })).toBeVisible();
  await expect(inspector(page).getByLabel('Modèle de PC')).toHaveCount(0);
  await inspector(page).getByRole('combobox', { name: 'Recette', exact: true }).selectOption('iron-ingot');
  await expect(inspector(page)).toContainText('Lingot de fer');

  await page.getByRole('button', { name: 'Contrats', exact: true }).click();
  const panel = page.getByRole('dialog', { name: 'Contrats' });
  await expect(panel).toContainText('Mission 1 / 5');
  await panel.getByRole('button', { name: 'Accepter' }).first().click();
  await expect(panel.getByRole('button', { name: /^Abandonner/ })).toHaveCount(1);
  await panel.getByRole('button', { name: 'Fermer' }).click();

  await page.getByRole('button', { name: /^Expédition/ }).click();
  await clickTile(page, 36, 32);
  await page.keyboard.press('i');
  await clickTile(page, 36, 32);
  const dock = inspector(page).getByLabel('Contrat du quai');
  await expect(dock.locator('option')).toHaveCount(3);
  await dock.selectOption({ index: 2 });
  await expect(dock).not.toHaveValue('');
});

test('passe de la ville à l’usine par le fil de navigation ou le terrain', async ({ page }) => {
  await page.goto('/');
  await startWorkshop(page, 'Navigation');
  await page.getByRole('group', { name: 'Vue' }).getByRole('button', { name: 'Ville' }).click();
  const town = page.getByRole('dialog', { name: 'Ville' });
  const trail = town.getByRole('navigation', { name: 'Navigation' });
  await expect(trail.getByText('Ville')).toHaveAttribute('aria-current', 'page');
  await expect(trail.getByRole('button', { name: 'Monde' })).toBeDisabled();
  await trail.getByRole('button', { name: 'Usine' }).click();
  await expect(town).toBeHidden();
  await page.getByRole('group', { name: 'Vue' }).getByRole('button', { name: 'Ville' }).click();
  await town.getByRole('button', { name: 'Ancien atelier · Entrer dans l’usine' }).click();
  await expect(town).toBeHidden();
  await expect(page.getByRole('group', { name: 'Vue' }).getByRole('button', { name: 'Usine' })).toHaveAttribute('aria-pressed', 'true');
});

test('affiche les statistiques et améliore un répartiteur collé au quai pour trier deux composants', async ({ page }) => {
  await page.goto('/');
  await startWorkshop(page, 'Tri direct');
  const stats = page.getByRole('region', { name: 'Statistiques' });
  await expect(stats).toContainText('unités / min');
  await expect(stats.getByLabel('Dépenses')).toHaveText(`−${euros(0)}`);
  await page.getByRole('button', { name: /^Réception/ }).click();
  await clickTile(page, 30, 32);
  await page.getByRole('button', { name: /^Répartiteur/ }).click();
  await clickTile(page, 31, 31);
  await expect(stats.getByLabel('Dépenses')).toHaveText(`−${euros(4_350)}`);
  await page.keyboard.press('i');
  await clickTile(page, 31, 31);
  await expect(inspector(page).locator('.logistics-stats')).toContainText('Entrée arrièreraccordée');
  await inspector(page).getByRole('button', { name: `Améliorer en Mk2 · ${euros(75)}` }).click();
  await expect(inspector(page).getByRole('heading', { name: 'Filtres (0 / 2)' })).toBeVisible();
  await inspector(page).getByLabel('Composant filtré').selectOption('cpu-8c');
  await expect(inspector(page).getByRole('heading', { name: 'Filtres (1 / 2)' })).toBeVisible();
  await inspector(page).getByLabel('Filtre 2').selectOption('ram-16g');
  await expect(inspector(page).getByRole('heading', { name: 'Filtres (2 / 2)' })).toBeVisible();
});

test('achète un terrain de carrière au départ, le retrouve en vue Ville et ne pose un extracteur que sur un gisement', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Nom de l’atelier').fill('Carrière du Nord');
  await page.getByRole('radio', { name: /^Classique/ }).check();
  await page.getByRole('button', { name: 'Nouvelle partie' }).click();
  const picker = page.getByRole('dialog', { name: 'Choisissez votre terrain' });
  await picker.getByRole('button', { name: 'Ancienne carrière' }).click();
  await expect(picker).toContainText('gisement riche (×2)');
  await picker.getByRole('button', { name: `Acheter ce terrain · ${euros(14_000)}` }).click();
  await expect(capital(page)).toHaveText(euros(21_000));

  await page.getByRole('group', { name: 'Vue' }).getByRole('button', { name: 'Ville' }).click();
  const town = page.getByRole('dialog', { name: 'Ville' });
  await expect(town.getByRole('heading', { name: 'Ancienne carrière' })).toBeVisible();
  await town.getByRole('button', { name: 'Entrer dans l’usine', exact: true }).click();
  await expect(page.getByRole('group', { name: 'Vue' }).getByRole('button', { name: 'Usine' })).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('button', { name: /^Extracteur/ }).click();
  await clickTile(page, 32, 32);
  await expect(inspector(page).getByRole('status')).toHaveText('Posez l’extracteur exactement sur un gisement.');
  await expect(equipment(page)).toHaveText('0');
});

test('restaure après rechargement et conserve les sauvegardes d’ateliers distincts', async ({ page }) => {
  await page.goto('/');
  await startWorkshop(page, 'Atelier des Pins');
  await page.getByRole('button', { name: /^Banc de test/ }).click();
  await page.keyboard.press('r');
  await clickTile(page, 32, 32);
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(page.getByText('Atelier enregistré', { exact: true })).toBeVisible();

  await page.reload();
  const resumeFirst = page.getByRole('button', { name: 'Reprendre Atelier des Pins' });
  await resumeFirst.click();
  await expect(capital(page)).toHaveText(euros(22_600));
  await expect(canvas(page)).toBeVisible();
  await clickTile(page, 32, 33);
  await expect(inspector(page).getByRole('heading', { name: 'Banc de test' })).toBeVisible();
  await expect(orientation(page)).toHaveText('Est');
  await expect(inspector(page).getByText('33, 33')).toBeVisible();

  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await startWorkshop(page, 'Atelier du Port');
  await expect(equipment(page)).toHaveText('0');
  await expect(capital(page)).toHaveText(euros(25_000));
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.getByRole('button', { name: 'Enregistrer et quitter' }).click();
  const resumeSecond = page.getByRole('button', { name: 'Reprendre Atelier du Port' });
  await expect(resumeSecond).toBeVisible();
  await expect(resumeFirst).toBeVisible();

  await page.getByRole('button', { name: 'Supprimer la sauvegarde « Atelier du Port »' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Supprimer', exact: true }).click();
  await expect(resumeSecond).toHaveCount(0);
  await page.reload();
  await expect(resumeFirst).toBeVisible();
  await expect(resumeSecond).toHaveCount(0);
});

test('suit le guide et transfère une sauvegarde JSON entre profils', async ({ browser, page }) => {
  await page.goto('/');
  await startWorkshop(page, 'Atelier portable');
  await page.keyboard.press('p');
  const openGuide = page.getByRole('button', { name: 'Guide d’atelier' });
  const guide = page.getByRole('dialog', { name: 'Guide d’atelier' });
  const currentStep = guide.locator('[aria-current="step"]');
  await openGuide.click();
  await expect(currentStep).toContainText('Construire un quai de réception');
  await guide.getByRole('button', { name: 'Fermer' }).click();

  await page.getByRole('button', { name: /^Réception/ }).click();
  await clickTile(page, 32, 32);
  await openGuide.click();
  await expect(currentStep).toContainText('Commander des pièces');
  await guide.getByRole('button', { name: 'Fermer' }).click();
  await page.keyboard.press('Escape');
  await clickTile(page, 32, 32);
  await inspector(page).getByLabel('Composant').selectOption('ram-16g');
  await inspector(page).getByRole('button', { name: /^Commander 10 unités/ }).click();
  await openGuide.click();
  await expect(currentStep).toContainText('Lancer l’emballage');
  await guide.getByRole('button', { name: 'Fermer' }).click();
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(page.getByText('Atelier enregistré', { exact: true })).toBeVisible();

  await page.reload();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Exporter en JSON · Atelier portable' }).click(),
  ]);
  const file = { name: download.suggestedFilename(), mimeType: 'application/json', buffer: await readFile(await download.path()) };
  expect(file.name).toMatch(/^silicon-empire-[a-f0-9]{8}\.json$/);

  await page.getByLabel('Fichier de sauvegarde').setInputFiles(file);
  await expect(page.getByRole('status')).toContainText('Copie importée.');
  await page.getByLabel('Fichier de sauvegarde').setInputFiles({ ...file, buffer: Buffer.from('{') });
  await expect(page.getByRole('alert')).toContainText('Sauvegarde invalide ou incompatible.');
  await expect(page.getByRole('button', { name: 'Reprendre Atelier portable', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reprendre Atelier portable (copie)', exact: true })).toBeVisible();

  const otherProfile = await browser.newContext({ locale: 'fr-FR' });
  try {
    const other = await otherProfile.newPage();
    await other.goto(page.url());
    await expect(other.getByText('Aucun atelier enregistré')).toBeVisible();
    const [chooser] = await Promise.all([
      other.waitForEvent('filechooser'),
      other.getByRole('button', { name: 'Importer une sauvegarde' }).click(),
    ]);
    await chooser.setFiles(file);
    await expect(other.getByRole('status')).toContainText('Copie importée.');
    await other.reload();
    await other.getByRole('button', { name: 'Reprendre Atelier portable (copie)' }).click();
    // Another profile has its own view setting.
    await topView(other);
    await expect(capital(other)).toHaveText(euros(25_000 - 4_200 - 400));
    await clickTile(other, 32, 32);
    const memory = inspector(other).getByRole('list', { name: 'Contenu du stock' })
      .getByRole('listitem').filter({ hasText: 'Barrette 16 Go' });
    await expect(memory.getByText('10', { exact: true })).toBeVisible();
    await other.getByRole('button', { name: 'Guide d’atelier' }).click();
    await expect(other.getByRole('dialog').locator('[aria-current="step"]')).toContainText('Lancer l’emballage');
  } finally {
    await otherProfile.close();
  }
});

test('reste dans l’atelier si IndexedDB annule la transaction d’écriture', async ({ page }) => {
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      const request = put.call(this, value, key);
      this.transaction.abort();
      return request;
    };
  });
  await page.goto('/');
  await startWorkshop(page, 'Atelier temporaire');
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: /Revenir au menu/ });
  await dialog.getByRole('button', { name: 'Enregistrer et quitter' }).click();
  await expect(dialog.getByRole('alert')).toHaveText(/Impossible d’enregistrer/);
  await dialog.getByRole('button', { name: 'Annuler' }).click();
  await expect(canvas(page)).toBeVisible();
  await expect(page.getByText(/Impossible d’enregistrer/)).toBeVisible();
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await dialog.getByRole('button', { name: 'Quitter sans sauvegarder' }).click();
  await expect(page.getByText('Aucun atelier enregistré')).toBeVisible();
});

test('achemine un lot du quai au casier et restaure les unités en transit', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  const speed = (label: string) => page.getByRole('group', { name: 'Vitesse de simulation' }).getByRole('button', { name: label });
  const stock = () => inspector(page).getByLabel('Stock', { exact: true });
  const time = () => page.getByLabel('Temps simulé', { exact: true });
  await page.goto('/');
  await startWorkshop(page, 'Atelier logistique');
  await page.keyboard.press('p');
  await expect(speed('Pause')).toHaveAttribute('aria-pressed', 'true');
  // The clock may have run a second while the 3D view loaded: it stays still once paused. Panels refresh
  // in groups while time passes; wait for the last refresh after the pause.
  await expect.poll(async () => {
    const before = await time().textContent();
    await page.waitForTimeout(300);
    return before === await time().textContent();
  }).toBe(true);
  const startedAt = await time().textContent();

  await page.getByRole('button', { name: /^Réception/ }).click();
  await clickTile(page, 30, 34);
  await page.getByRole('button', { name: /^Convoyeur/ }).click();
  await clickTile(page, 31, 33);
  await clickTile(page, 31, 32);
  await page.getByRole('button', { name: /^Stockage/ }).click();
  await clickTile(page, 31, 31);
  await expect(capital(page)).toHaveText(euros(25_000 - 4_200 - 80 - 600));

  await page.keyboard.press('Escape');
  await clickTile(page, 31, 35);
  await expect(inspector(page).getByText('Nord · raccordée')).toBeVisible();
  await inspector(page).getByLabel('Composant').selectOption('ram-16g');
  await inspector(page).getByRole('button', { name: /^Commander 10 unités/ }).click();
  await expect(capital(page)).toHaveText(euros(25_000 - 4_200 - 80 - 600 - 400));
  await expect(stock()).toHaveText('10 / 100');
  await expect(time()).toHaveText(startedAt ?? '');

  await clickTile(page, 31, 31);
  await expect(inspector(page).getByText('Sud · raccordée')).toBeVisible();
  await speed('×5').click();
  await expect(stock()).toHaveText('10 / 40', { timeout: 10_000 });
  await expect(inspector(page).getByRole('list', { name: 'Contenu du stock' })).toContainText('Barrette 16 Go');

  await clickTile(page, 31, 35);
  await expect(inspector(page).getByLabel('Composant')).toHaveValue('cpu-8c');
  await inspector(page).getByRole('button', { name: /^Commander 10 unités/ }).click();
  await speed('×1').click();
  await clickTile(page, 31, 31);
  await expect(stock()).toHaveText(/^1[1-9] \/ 40$/, { timeout: 10_000 });
  await page.keyboard.press('p');
  // Panels refresh in groups while time passes; wait for the last refresh after the pause.
  await expect.poll(async () => {
    const before = await time().textContent();
    await page.waitForTimeout(300);
    return before === await time().textContent();
  }).toBe(true);
  const pausedAt = await time().textContent();
  const storedThen = await stock().textContent();
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(page.getByText('Atelier enregistré', { exact: true })).toBeVisible();

  await page.reload();
  await page.getByRole('button', { name: 'Reprendre Atelier logistique' }).click();
  await expect(speed('Pause')).toHaveAttribute('aria-pressed', 'true');
  await expect(time()).toHaveText(pausedAt ?? '');
  await clickTile(page, 31, 31);
  await expect(stock()).toHaveText(storedThen ?? '');
  await speed('×5').click();
  await expect(stock()).toHaveText('20 / 40', { timeout: 10_000 });
  await expect(capital(page)).toHaveText(euros(25_000 - 4_200 - 80 - 600 - 400 - 1_800));
  expect(pageErrors).toEqual([]);
});

test('trace une ligne de convoyeurs au glisser et trie les composants avec un répartiteur filtré', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  const stock = () => inspector(page).getByLabel('Stock', { exact: true });
  await page.goto('/');
  await startWorkshop(page, 'Atelier de tri');
  await page.getByRole('group', { name: 'Vitesse de simulation' }).getByRole('button', { name: 'Pause' }).click();

  await page.getByRole('button', { name: /^Réception/ }).click();
  await clickTile(page, 26, 36);
  await page.getByRole('button', { name: /^Convoyeur/ }).click();
  const start = await tileAtCenterZoom(page, 27, 35);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  for (const [x, y] of [[27, 32], [30, 32]] as const) {
    const point = await tileAtCenterZoom(page, x, y);
    await page.mouse.move(point.x, point.y, { steps: 8 });
  }
  await expect(inspector(page).getByLabel('Coût du tracé')).toHaveText(euros(280));
  await expect(inspector(page).getByText('7 tuiles')).toBeVisible();
  await page.mouse.up();
  await expect(capital(page)).toHaveText(euros(25_000 - 4_200 - 280));
  await expect(equipment(page)).toHaveText('8');

  await page.getByRole('button', { name: /^Répartiteur/ }).click();
  await page.keyboard.press('r');
  await clickTile(page, 31, 32);
  await page.getByRole('button', { name: /^Stockage/ }).click();
  await clickTile(page, 31, 31);
  await page.keyboard.press('r');
  await clickTile(page, 32, 32);
  await page.keyboard.press('r');
  await clickTile(page, 31, 33);
  await expect(equipment(page)).toHaveText('12');

  await page.keyboard.press('Escape');
  await clickTile(page, 31, 32);
  await expect(inspector(page).getByRole('heading', { name: 'Répartiteur' })).toBeVisible();
  await inspector(page).getByLabel('Composant filtré').selectOption('gpu-8g');
  await inspector(page).getByLabel('Sortie du filtre').selectOption('right');
  await expect(inspector(page).getByText('Sortie droite')).toBeVisible();

  await clickTile(page, 27, 37);
  await inspector(page).getByRole('button', { name: /^Commander 10 unités/ }).click();
  await inspector(page).getByLabel('Composant').selectOption('gpu-8g');
  await inspector(page).getByRole('button', { name: /^Commander 10 unités/ }).click();
  await page.getByRole('group', { name: 'Vitesse de simulation' }).getByRole('button', { name: '×5' }).click();

  await clickTile(page, 31, 33);
  await expect(stock()).toHaveText('10 / 40', { timeout: 20_000 });
  await expect(inspector(page).getByRole('list', { name: 'Contenu du stock' })).toHaveText(/Carte graphique 8 Go V8\s*10/);
  for (const [x, y] of [[31, 31], [32, 32]] as const) {
    await clickTile(page, x, y);
    await expect(stock()).toHaveText('5 / 40', { timeout: 10_000 });
    await expect(inspector(page).getByRole('list', { name: 'Contenu du stock' })).toContainText('Processeur 8 cœurs K8');
  }
  expect(pageErrors).toEqual([]);
});

test('change de langue depuis le menu, traduit l’atelier et garde ce choix', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.goto('/');
  await page.getByLabel('Langue').selectOption('en');
  await expect(page.getByRole('button', { name: 'New game' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-GB');
  await page.reload();
  await expect(page.getByRole('button', { name: 'New game' })).toBeVisible();

  await page.getByLabel('Workshop name').fill('Tokyo');
  await page.getByRole('radio', { name: /^Classic/ }).check();
  await page.getByRole('button', { name: 'New game' }).click();
  await page.getByRole('dialog', { name: 'Choose your plot' }).getByRole('button', { name: /^Buy this plot/ }).click();
  await expect(page.getByRole('region', { name: 'Interactive workshop grid' })).toBeVisible();
  await expect(page.getByLabel('Available capital', { exact: true })).toHaveText('$28,000');
  await page.getByRole('button', { name: /^Storage/ }).click();
  const point = await (async () => {
    const box = await page.getByRole('region', { name: 'Interactive workshop grid' }).boundingBox();
    if (!box) throw new Error('Grid hidden');
    return { x: box.x + box.width / 2 + 16, y: box.y + box.height / 2 + 16 };
  })();
  await page.mouse.click(point.x, point.y);
  await expect(page.getByRole('complementary', { name: 'Inspection' }).getByRole('status')).toHaveText('Storage locker built.');

  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.getByRole('dialog', { name: /Back to the menu/ }).getByRole('button', { name: 'Leave without saving' }).click();
  await page.getByLabel('Language').selectOption('ja');
  await expect(page.getByRole('button', { name: 'ニューゲーム' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja-JP');
  expect(pageErrors).toEqual([]);
});

test.describe('langue du navigateur', () => {
  test.use({ locale: 'de-DE' });

  test('suit la langue du navigateur au premier lancement', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Neues Spiel' })).toBeVisible();
    await expect(page.getByLabel('Sprache')).toHaveValue('de');
    await expect(page.getByText('Startkapital')).toBeVisible();
  });
});

test('valide le premier jalon à la Direction, débloque l’établi et le garde après reprise', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.goto('/');
  await startWorkshop(page, 'Atelier progressif', { progression: true });
  await expect(page.getByRole('button', { name: /^Assemblage/ })).toHaveCount(0);
  await page.getByRole('group', { name: 'Vitesse de simulation' }).getByRole('button', { name: 'Pause' }).click();

  await page.getByRole('button', { name: /^Direction/ }).click();
  await clickTile(page, 30, 30);
  await expect(inspector(page).getByRole('heading', { name: 'Direction' })).toBeVisible();
  await page.getByRole('button', { name: /^Réception/ }).click();
  await clickTile(page, 28, 36);
  await page.getByRole('button', { name: /^Convoyeur/ }).click();
  const start = await tileAtCenterZoom(page, 29, 35);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  for (const [x, y] of [[29, 33], [30, 33], [30, 32]] as const) {
    const point = await tileAtCenterZoom(page, x, y);
    await page.mouse.move(point.x, point.y, { steps: 6 });
  }
  await page.mouse.up();
  await expect(capital(page)).toHaveText(euros(25_000 - 4_200 - 200));

  await page.getByRole('button', { name: /^Progression/ }).click();
  const panel = page.getByRole('dialog', { name: 'Progression' });
  const campus = panel.getByRole('listitem', { name: /Contrat phare/ });
  await expect(campus).toContainText('50');
  await expect(campus).toContainText('Convoyeurs rapides, Subvention régionale');
  await expect(campus.getByRole('button')).toHaveCount(0);
  await panel.getByRole('listitem', { name: 'Poste de montage' }).getByRole('button', { name: 'Définir comme objectif' }).click();
  await expect(panel.getByRole('listitem', { name: 'Poste de montage' })).toContainText('Objectif en cours');
  await panel.getByRole('button', { name: 'Fermer' }).click();
  await expect(page.getByRole('button', { name: /^Progression/ })).toContainText('Poste de montage');

  await page.keyboard.press('Escape');
  await clickTile(page, 29, 37);
  for (const item of ['psu-650', 'case-standard']) {
    await inspector(page).getByLabel('Composant').selectOption(item);
    await inspector(page).getByRole('button', { name: /^Commander 10 unités/ }).click();
  }
  await expect(capital(page)).toHaveText(euros(25_000 - 4_200 - 200 - 1_000));
  await page.getByRole('group', { name: 'Vitesse de simulation' }).getByRole('button', { name: '×5' }).click();

  await expect(page.getByRole('button', { name: /^Assemblage/ })).toBeVisible({ timeout: 20_000 });
  await expect(capital(page)).toHaveText(euros(25_000 - 4_200 - 200 - 1_000 + 1_500));
  await expect(page.getByRole('button', { name: /^Progression/ })).toContainText('Aucun objectif choisi.');

  await page.getByRole('group', { name: 'Vitesse de simulation' }).getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(page.getByText('Atelier enregistré', { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Reprendre Atelier progressif' }).click();
  await expect(page.getByRole('button', { name: /^Assemblage/ })).toBeVisible();
  await page.getByRole('button', { name: /^Progression/ }).click();
  await expect(page.getByRole('dialog', { name: 'Progression' }).getByRole('listitem', { name: 'Poste de montage' })).toContainText('Terminé');
  await expect(page.getByRole('dialog', { name: 'Progression' }).getByRole('listitem', { name: 'Contrôle qualité' })).toContainText('Disponible');
  expect(pageErrors).toEqual([]);
});

test('choisit la gamme gaming sur les trois machines et garde les modèles après reprise', async ({ page }) => {
  await page.goto('/');
  await startWorkshop(page, 'Atelier Valmont');
  const recipes = [
    { tool: /^Assemblage/, x: 29, name: 'PC gaming assemblé', input: /Carte graphique 8 Go V8/ },
    { tool: /^Banc de test/, x: 32, name: 'PC gaming testé', input: /PC gaming assemblé/ },
    { tool: /^Emballeuse/, x: 35, name: 'PC gaming emballé', input: /PC gaming testé/ },
  ];
  const model = inspector(page).getByLabel('Modèle de PC');
  const ingredients = inspector(page).getByRole('list', { name: 'Recette' });
  for (const station of recipes) {
    await page.getByRole('button', { name: station.tool }).click();
    await clickTile(page, station.x, 32);
    await page.keyboard.press('Escape');
    await clickTile(page, station.x, 32);
    await expect(model).toHaveValue('office');
    await model.selectOption('gaming');
    await expect(inspector(page)).toContainText(station.name);
    await expect(ingredients).toContainText(station.input);
  }
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(page.getByText('Atelier enregistré', { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Reprendre Atelier Valmont' }).click();
  await expect(canvas(page)).toBeVisible();
  for (const station of recipes) {
    await clickTile(page, station.x, 32);
    await expect(model).toHaveValue('gaming');
    await expect(ingredients).toContainText(station.input);
  }
  await clickTile(page, 32, 32);
  await expect(inspector(page).getByText('Sortie des rebuts')).toHaveCount(0);
  await model.selectOption('professional');
  await expect(inspector(page)).toContainText('Est · Non raccordée');
  await expect(inspector(page)).toContainText('Un PC sur 8 est écarté au contrôle.');
  await page.keyboard.press('r');
  await expect(inspector(page)).toContainText('Sud · Non raccordée');
});

test('livre le dernier PC du contrat de Valmont, crédite la récompense et débloque la gamme', async ({ page }) => {
  // Atelier sauvegardé avant sa dernière livraison. Les stocks et le registre reflètent les jalons déjà réglés.
  const saved = {
    version: 5,
    id: '56414c4d4f4e54000000000000000001',
    name: 'Contrat Valmont',
    createdAt: 1000,
    savedAt: 2000,
    world: {
      columns: 64, rows: 64, tick: 290_000, capitalCents: 1_500_000, nextMachineId: 4, nextItemId: 802,
      machines: [
        { id: 1, type: 'headquarters', x: 28, y: 30, rotation: 0, paidCents: 0 },
        { id: 2, type: 'conveyor', x: 28, y: 32, rotation: 0, paidCents: 4_000 },
        { id: 3, type: 'assembler', x: 32, y: 31, rotation: 0, paidCents: 180_000 },
      ],
      stocks: {},
      belts: { 2: [{ id: 801, item: 'pc-office-packaged', position: 19 }] },
      routers: {},
      production: {},
      progress: {
        sandbox: false,
        completed: ['assembly-bench', 'quality-control', 'flow-control', 'packaging', 'fast-belts', 'regional-grant'],
        active: null,
        delivered: { 'campus-contract': { 'pc-office-packaged': 49 } },
      },
      ledger: {
        purchaseSpentCents: 6_710_000,
        purchased: { 'cpu-8c': 140, 'ram-16g': 140, 'ssd-1t': 140, 'motherboard-atx': 140, 'psu-650': 150, 'case-standard': 150, carton: 100 },
        discarded: { 'cpu-8c': 5, 'ram-16g': 5, 'ssd-1t': 5, 'motherboard-atx': 5, 'psu-650': 5, 'case-standard': 5 },
        produced: { 'pc-office': 135, 'pc-office-tested': 130, 'pc-office-packaged': 100 },
        consumed: { 'cpu-8c': 135, 'ram-16g': 135, 'ssd-1t': 135, 'motherboard-atx': 135, 'psu-650': 135, 'case-standard': 135, carton: 100, 'pc-office': 130, 'pc-office-tested': 100 },
        delivered: { 'case-standard': 10, 'psu-650': 10, 'pc-office': 5, 'pc-office-tested': 30, 'pc-office-packaged': 99 },
      },
    },
  };
  await resumeFixture(page, saved);
  await clickTile(page, 32, 31);
  const model = inspector(page).getByLabel('Modèle de PC');
  await expect(model).toHaveCount(0);
  await expect(capital(page)).toHaveText(euros(15_000));

  await page.getByRole('button', { name: /^Progression/ }).click();
  const panel = page.getByRole('dialog', { name: 'Progression' });
  const contract = panel.getByRole('listitem', { name: /Contrat phare/ });
  await expect(contract).toContainText('49 / 50');
  await contract.getByRole('button', { name: 'Définir comme objectif' }).click();
  await panel.getByRole('button', { name: 'Fermer' }).click();
  await page.getByRole('group', { name: 'Vitesse de simulation' }).getByRole('button', { name: '×1' }).click();
  await expect(capital(page)).toHaveText(euros(53_000));
  await model.selectOption('gaming');
  await expect(inspector(page).getByRole('list', { name: 'Recette' })).toContainText('Carte graphique');
  await page.getByRole('button', { name: /^Progression/ }).click();
  await expect(contract).toContainText('Terminé');
  await expect(panel.getByRole('listitem', { name: 'Tournoi de Valmont' })).toContainText('Disponible');
  await expect(panel.getByRole('listitem', { name: /Institut Sorel/ })).toContainText('Verrouillé');
});

test('reprend un contrôle professionnel et stocke séparément le PC conforme et le rebut', async ({ page }) => {
  const saved = {
    version: 6,
    id: '534f52454c0000000000000000000001',
    name: 'Atelier Sorel',
    createdAt: 1000,
    savedAt: 2000,
    world: {
      columns: 64, rows: 64, tick: 7050, capitalCents: 1_000_000, nextMachineId: 6, nextItemId: 24,
      machines: [
        { id: 1, type: 'tester', x: 31, y: 32, rotation: 0, paidCents: 240000, model: 'professional' },
        { id: 2, type: 'conveyor', x: 32, y: 31, rotation: 0, paidCents: 4000 },
        { id: 3, type: 'storage', x: 32, y: 30, rotation: 0, paidCents: 60000 },
        { id: 4, type: 'conveyor', x: 33, y: 32, rotation: 1, paidCents: 4000 },
        { id: 5, type: 'storage', x: 34, y: 32, rotation: 1, paidCents: 60000 },
      ],
      stocks: {},
      belts: {},
      routers: {},
      production: {
        1: {
          batch: { item: 'pc-professional-rejected', remaining: 1 },
          output: { 'pc-professional-tested': 1 },
        },
      },
      progress: { sandbox: true, completed: [], active: null, delivered: {} },
      ledger: {
        purchased: {}, purchaseSpentCents: 0,
        produced: { 'pc-professional': 8, 'pc-professional-tested': 7, 'pc-professional-rejected': 1 },
        consumed: { 'pc-professional': 8 },
        discarded: { 'pc-professional-tested': 6 },
        delivered: {},
      },
    },
  };
  await resumeFixture(page, saved);
  await clickTile(page, 31, 32);
  await expect(inspector(page).getByLabel('Modèle de PC')).toHaveValue('professional');
  await expect(inspector(page)).toContainText('Est · raccordée');
  await expect(inspector(page)).toContainText('PC professionnel conforme · 1 / 4');
  const clock = page.getByRole('group', { name: 'Vitesse de simulation' });
  await clock.getByRole('button', { name: '×5' }).click();

  const stock = inspector(page).getByRole('list', { name: 'Contenu du stock' });
  await clickTile(page, 32, 30);
  await expect(stock.getByRole('listitem')).toHaveCount(1);
  await expect(stock).toContainText('PC professionnel conforme');
  await clickTile(page, 34, 32);
  await expect(stock.getByRole('listitem')).toHaveCount(1);
  await expect(stock).toContainText('PC professionnel non conforme');
});

test('accepte une commande au quai et affiche le paiement de la dernière livraison', async ({ page }) => {
  await resumeFixture(page, {
    version: 7,
    id: '56454e54450000000000000000000001',
    name: 'Atelier commercial',
    createdAt: 1000,
    savedAt: 2000,
    world: {
      columns: 64, rows: 64, tick: 1000, capitalCents: 1_000_000, nextMachineId: 3, nextItemId: 12,
      machines: [
        { id: 1, type: 'shipping', x: 32, y: 30, rotation: 0, paidCents: 160_000 },
        { id: 2, type: 'conveyor', x: 32, y: 32, rotation: 0, paidCents: 4000 },
      ],
      stocks: {}, routers: {}, production: {},
      belts: { 2: [{ id: 11, item: 'pc-office-packaged', position: 19 }] },
      progress: { sandbox: true, completed: [], active: null, delivered: {} },
      sales: {
        active: {
          delivered: 9,
          terms: { model: 'office', revision: 1, item: 'pc-office-packaged', units: 10, unitPriceCents: 65000, unitMaterialCents: 47300 },
        },
        completed: [],
      },
      ledger: {
        purchased: {}, discarded: {}, purchaseSpentCents: 0,
        produced: { 'pc-office-packaged': 10 }, consumed: {}, delivered: {},
      },
    },
  });
  await clickTile(page, 32, 30);
  await expect(inspector(page)).toContainText('9 / 10');
  await page.getByRole('group', { name: 'Vitesse de simulation' }).getByRole('button', { name: '×1' }).click();
  await expect(capital(page)).toHaveText(euros(16_500));
  await page.getByRole('button', { name: 'Ventes', exact: true }).first().click();
  const sales = page.getByRole('dialog', { name: 'Ventes' });
  await expect(sales.getByLabel('Recettes des ventes')).toHaveText(euros(6500));
  await sales.getByRole('listitem', { name: 'PC bureautique emballé' }).getByRole('button', { name: 'Accepter la commande' }).click();
  await expect(sales).toContainText('0 / 10');
  await expect(capital(page)).toHaveText(euros(16_500));
});

test('valide un modèle sur mesure et garde une commande fournisseur réservée', async ({ page }) => {
  await page.goto('/');
  await startWorkshop(page, 'Atelier Nacre');
  await page.getByRole('button', { name: 'Conception de PC' }).click();
  const designer = page.getByRole('dialog', { name: 'Conception de PC' });
  await designer.getByLabel('Nom du modèle').fill('Nacre');
  await designer.getByLabel('Carte graphique').selectOption('gpu-8g');
  await expect(designer.getByRole('alert')).toContainText('puissance requise');
  const publish = designer.getByRole('button', { name: 'Valider le modèle' });
  await expect(publish).toBeDisabled();
  await designer.getByLabel('Alimentation', { exact: true }).selectOption('psu-650');
  await publish.click();
  await expect(designer.getByRole('status')).toHaveText('Révision active 1 · Nacre');
  await designer.getByRole('button', { name: 'Fermer' }).click();

  await page.getByRole('button', { name: /^Assemblage/ }).click();
  await clickTile(page, 31, 32);
  await page.keyboard.press('Escape');
  await clickTile(page, 31, 32);
  await inspector(page).getByLabel('Modèle de PC').selectOption('custom');
  await expect(inspector(page).getByRole('list', { name: 'Recette' })).toContainText('Carte graphique 8 Go');

  await page.getByRole('button', { name: /^Réception/ }).click();
  await clickTile(page, 35, 34);
  await page.keyboard.press('Escape');
  await clickTile(page, 35, 34);
  await page.getByRole('group', { name: 'Vitesse de simulation' }).getByRole('button', { name: 'Pause' }).click();
  await inspector(page).getByLabel('Composant').selectOption('ram-16g');
  await inspector(page).getByLabel('Fournisseur').selectOption('economy');
  const order = inspector(page).getByRole('button', { name: /^Commander 10 unités/ });
  await expect(order).toContainText(euros(340));
  await order.click();
  const pending = inspector(page).getByRole('list', { name: 'Livraisons attendues' });
  await expect(pending).toContainText('10 × Barrette 16 Go');
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(page.getByText('Atelier enregistré', { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Reprendre Atelier Nacre' }).click();
  await expect(canvas(page)).toBeVisible();
  await clickTile(page, 35, 34);
  await expect(pending).toContainText('10 × Barrette 16 Go');
  await clickTile(page, 31, 32);
  await expect(inspector(page).getByLabel('Modèle de PC')).toHaveValue('custom');
});

test('améliore un établi en Mk2 et garde le projet de recherche choisi après reprise', async ({ page }) => {
  await page.goto('/');
  await startWorkshop(page, 'Atelier Orme');
  await page.getByRole('group', { name: 'Vitesse de simulation' }).getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: /^Assemblage/ }).click();
  await clickTile(page, 31, 32);
  await page.keyboard.press('Escape');
  await clickTile(page, 31, 32);
  const before = await capital(page).innerText();
  const upgrade = inspector(page).getByRole('button', { name: /^Améliorer en Mk2/ });
  await expect(upgrade).toContainText(euros(3000));
  await upgrade.click();
  await expect(page.getByText('Machine améliorée en Mk2.')).toBeVisible();
  await expect(upgrade).toHaveCount(0);
  await expect(inspector(page).locator('.machine-stats > div', { has: page.getByText('Niveau', { exact: true }) })).toContainText('Mk2');
  await expect(capital(page)).not.toHaveText(before);

  await page.getByRole('button', { name: /^Laboratoire/ }).click();
  await clickTile(page, 36, 32);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Recherche', exact: true }).click();
  const research = page.getByRole('dialog', { name: 'Recherche' });
  await expect(research.getByText('Construisez un laboratoire')).toHaveCount(0);
  const dock = research.getByRole('listitem', { name: 'Quai agrandi' });
  await dock.getByRole('button', { name: 'Lancer ce projet' }).click();
  await expect(dock).toContainText('Projet en cours');
  await expect(dock).toContainText('0 / 30');
  await research.getByRole('button', { name: 'Fermer' }).click();

  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(page.getByText('Atelier enregistré', { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Reprendre Atelier Orme' }).click();
  await expect(canvas(page)).toBeVisible();
  await clickTile(page, 36, 32);
  await expect(inspector(page)).toContainText('Quai agrandi');
  await clickTile(page, 31, 32);
  await expect(inspector(page).locator('.machine-stats > div', { has: page.getByText('Niveau', { exact: true }) })).toContainText('Mk2');
});

test('affiche les montants dans la devise choisie au menu et garde ce choix', async ({ page }) => {
  await page.goto('/');
  const currency = page.getByLabel('Devise');
  await expect(currency).toHaveValue('auto');
  await expect(currency.locator('option[value="auto"]')).toHaveText('Automatique (euro)');
  await currency.selectOption('USD');
  await startWorkshop(page, 'Atelier Brume');
  await expect(capital(page)).toHaveText(/^28\s000\s\$US$/);
  await page.reload();
  await expect(page.getByLabel('Devise')).toHaveValue('USD');
  await page.getByLabel('Langue').selectOption('ja');
  const yen = page.getByLabel('通貨');
  await yen.selectOption('auto');
  await expect(yen.locator('option[value="auto"]')).toHaveText('自動（日本円）');
  await page.reload();
  await expect(page.getByLabel('通貨')).toHaveValue('auto');
});

test('remplit le panier de la boutique avec remise de volume et livre le quai en une commande', async ({ page }) => {
  await page.goto('/');
  await startWorkshop(page, 'Atelier Lisière');
  await page.getByRole('group', { name: 'Vitesse de simulation' }).getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: /^Réception/ }).click();
  await clickTile(page, 35, 34);
  await page.keyboard.press('Escape');
  const before = await capital(page).innerText();

  await page.getByRole('button', { name: 'Boutique', exact: true }).click();
  const shop = page.getByRole('dialog', { name: 'Boutique de composants' });
  await expect(shop.getByLabel('Quai de livraison')).toContainText('100 places libres');
  const cpu = shop.getByRole('listitem', { name: 'Processeur 8 cœurs K8' }).first();
  for (let lot = 0; lot < 5; lot++) await cpu.getByRole('button', { name: 'Ajouter un lot' }).click();
  await shop.getByRole('listitem', { name: 'Barrette 16 Go' }).first().getByRole('button', { name: 'Ajouter un lot' }).click();
  const cart = shop.getByRole('region', { name: 'Panier' });
  await expect(cart.getByRole('listitem', { name: 'Processeur 8 cœurs K8' })).toContainText('5 lots');
  await expect(cart.getByRole('listitem', { name: 'Processeur 8 cœurs K8' })).toContainText('−5');
  await expect(cart).toContainText('60 unités pour 100 places libres');
  // 5 lots of CPUs at 1 800 € with 5 % off, plus one lot of memory at 400 €.
  const checkout = cart.getByRole('button', { name: /^Commander/ });
  await expect(checkout).toContainText(euros(8950));
  await checkout.click();
  await expect(page.getByText(`Commande passée\u2009: 6 lots pour ${euros(8950)}.`)).toBeVisible();
  await expect(cart).toContainText('Le panier est vide.');
  await shop.getByRole('button', { name: 'Fermer' }).click();

  await expect(capital(page)).not.toHaveText(before);
  await clickTile(page, 35, 34);
  const stock = inspector(page).getByRole('list', { name: 'Contenu du stock' });
  await expect(stock).toContainText('Processeur 8 cœurs K8');
  await expect(stock).toContainText('50');
  await expect(stock).toContainText('Barrette 16 Go');
});

test('embauche un candidat, l’affecte à l’établi depuis l’inspecteur puis le licencie', async ({ page }) => {
  await page.goto('/');
  await startWorkshop(page, 'Atelier Saule');
  await page.getByRole('group', { name: 'Vitesse de simulation' }).getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: /^Assemblage/ }).click();
  await clickTile(page, 31, 32);
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Personnel', exact: true }).click();
  const staff = page.getByRole('dialog', { name: 'Personnel' });
  await expect(staff.getByText('Aucun employé.')).toBeVisible();
  const candidates = staff.getByRole('region', { name: 'Candidats' });
  await expect(candidates.getByRole('listitem')).toHaveCount(5);
  const first = candidates.getByRole('listitem').first();
  const name = await first.getAttribute('aria-label');
  if (!name) throw new Error('Candidat sans nom.');
  await first.getByRole('button', { name: /^Embaucher/ }).click();
  await expect(page.getByText(`${name} rejoint l’atelier.`)).toBeVisible();
  await expect(candidates.getByRole('listitem')).toHaveCount(4);
  const employee = staff.getByRole('region', { name: 'Employés' }).getByRole('listitem', { name });
  await expect(employee.getByLabel('Poste')).toHaveValue('');
  await staff.getByRole('button', { name: 'Fermer' }).click();

  await clickTile(page, 31, 32);
  const operator = inspector(page).getByLabel('Opérateur');
  const option = await operator.locator('option', { hasText: name }).getAttribute('value');
  if (!option) throw new Error('Employé absent de la liste des opérateurs.');
  await operator.selectOption(option);
  await expect(operator).not.toHaveValue('');

  await page.getByRole('button', { name: 'Personnel', exact: true }).click();
  await expect(employee.getByLabel('Poste')).toHaveValue('1');
  const before = await capital(page).innerText();
  await employee.getByRole('button', { name: /^Licencier/ }).click();
  await expect(page.getByText(`${name} quitte l’atelier.`)).toBeVisible();
  await expect(staff.getByText('Aucun employé.')).toBeVisible();
  await expect(capital(page)).not.toHaveText(before);
});

test('trace des murs au glisser, ferme une salle de repos et pose un parquet', async ({ page }) => {
  await page.goto('/');
  await startWorkshop(page, 'Atelier Tilleul');
  await page.getByRole('group', { name: 'Vitesse de simulation' }).getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: /^Mur/ }).click();
  const path: [number, number][] = [[30, 28], [33, 28], [33, 32], [28, 32], [28, 28]];
  const [start, ...rest] = path;
  if (!start) throw new Error('Tracé vide.');
  const first = await tileAtCenterZoom(page, start[0], start[1]);
  await page.mouse.move(first.x, first.y);
  await page.mouse.down();
  for (const [x, y] of rest) {
    const point = await tileAtCenterZoom(page, x, y);
    await page.mouse.move(point.x, point.y, { steps: 6 });
  }
  await page.mouse.up();
  await expect(page.getByText(`17 murs construits pour ${euros(340)}.`)).toBeVisible();

  await page.getByRole('button', { name: /^Porte/ }).click();
  await clickTile(page, 29, 28);
  await page.getByRole('button', { name: /^Canapé/ }).click();
  await clickTile(page, 29, 29);
  await page.getByRole('button', { name: /^Café/ }).click();
  await clickTile(page, 32, 31);
  await page.getByRole('button', { name: /^Parquet/ }).click();
  await clickTile(page, 31, 30);
  await expect(page.getByText(`Parquet posé pour ${euros(15)}.`)).toBeVisible();
  await page.keyboard.press('Escape');

  await clickTile(page, 29, 29);
  await expect(inspector(page)).toContainText('Salle de repos');
  await expect(inspector(page)).toContainText('12 tuiles');
  await expect(inspector(page)).toContainText('4 places assises');
  await page.getByRole('button', { name: 'Personnel', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Personnel' })).toContainText('Salles de repos : 4 places pour 0 employé');
});

test('démarre une carrière : spécialité, prêt, première chaîne guidée par le tutoriel et vente au grossiste', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('radio', { name: /^Carrière/ })).toBeChecked();
  await startWorkshop(page, 'Atelier Ardoise', { career: true });
  // The town's grant pays the old workshop plot and leaves 10 000 € to start with.
  await expect(capital(page)).toHaveText(euros(10_000));
  const tutorial = page.getByRole('complementary', { name: 'Tutoriel' });
  await expect(tutorial).toContainText('Étape 1 sur 10');

  const starter = page.getByRole('dialog', { name: 'Choisissez votre spécialité' });
  await starter.getByRole('listitem', { name: 'Composants passifs' }).getByRole('button', { name: 'Démarrer avec cette spécialité' }).click();
  await expect(starter).toHaveCount(0);
  await topView(page);
  await expect(tutorial).toContainText('Étape 2 sur 10');
  await expect(page.getByRole('button', { name: 'Banque', exact: true })).toHaveClass(/tutorial-target/);

  await page.getByRole('button', { name: 'Banque', exact: true }).click();
  const bank = page.getByRole('dialog', { name: 'Banque' });
  await bank.getByRole('listitem', { name: 'Prêt de démarrage' }).getByRole('button', { name: `Emprunter ${euros(20_000)}` }).click();
  await expect(capital(page)).toHaveText(euros(30_000));
  await expect(bank.getByRole('list', { name: 'Prêts en cours' })).toContainText('24 mensualités restantes');
  await bank.getByRole('button', { name: 'Fermer' }).click();
  await page.getByRole('group', { name: 'Vitesse de simulation' }).getByRole('button', { name: 'Pause' }).click();

  await expect(page.getByRole('button', { name: /^Réception/ })).toHaveClass(/tutorial-target/);
  await page.getByRole('button', { name: /^Réception/ }).click();
  await clickTile(page, 30, 36);
  await expect(page.getByRole('button', { name: /^Presse/ })).toHaveClass(/tutorial-target/);
  await page.getByRole('button', { name: /^Presse/ }).click();
  await clickTile(page, 31, 33);
  await expect(tutorial).toContainText('Étape 5 sur 10');
  await expect(page.getByRole('button', { name: /^Réseau/ })).toHaveClass(/tutorial-target/);
  await page.getByRole('button', { name: /^Réseau/ }).click();
  await clickTile(page, 28, 33);
  await page.getByRole('button', { name: /^Câble/ }).click();
  await clickTile(page, 30, 33);
  await expect(page.getByText(`1 câble posé pour ${euros(5)}.`)).toBeVisible();
  await expect(tutorial).toContainText('Étape 6 sur 10');
  await page.getByRole('button', { name: /^Convoyeur/ }).click();
  await clickTile(page, 31, 35);
  await expect(tutorial).toContainText('Étape 7 sur 10');
  await clickTile(page, 32, 32);
  await page.getByRole('button', { name: /^Expédition/ }).click();
  await clickTile(page, 32, 30);
  await expect(tutorial).toContainText('Étape 8 sur 10');

  await page.getByRole('button', { name: 'Boutique', exact: true }).click();
  const shop = page.getByRole('dialog', { name: 'Boutique de composants' });
  const ceramic = shop.getByRole('listitem', { name: 'Poudre céramique' }).first();
  await ceramic.getByRole('button', { name: 'Ajouter un lot' }).click();
  await ceramic.getByRole('button', { name: 'Ajouter un lot' }).click();
  await shop.getByRole('listitem', { name: 'Feuille de cuivre' }).first().getByRole('button', { name: 'Ajouter un lot' }).click();
  await shop.getByRole('region', { name: 'Panier' }).getByRole('button', { name: /^Commander/ }).click();
  await shop.getByRole('button', { name: 'Fermer' }).click();
  await expect(tutorial).toContainText('Étape 9 sur 10');

  const before = 30_000 - 4_200 - 6_000 - 5_000 - 5 - 80 - 1_600 - 700;
  await expect(capital(page)).toHaveText(euros(before));
  await page.getByRole('group', { name: 'Vitesse de simulation' }).getByRole('button', { name: '×5' }).click();
  await expect(capital(page)).toHaveText(euros(before + 140), { timeout: 20_000 });
  await expect(tutorial).toContainText('Étape 10 sur 10');
  await page.getByRole('button', { name: 'Ventes', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Grossiste' })).toContainText('Ventes au grossiste');
});

test('trie la construction par onglets, cherche à la boutique, alimente une machine et l’améliore en Mk3', async ({ page }) => {
  await page.goto('/');
  await startWorkshop(page, 'Atelier Volta');
  await page.getByRole('group', { name: 'Vitesse de simulation' }).getByRole('button', { name: 'Pause' }).click();
  const tools = page.getByRole('group', { name: 'Outils de construction' });
  await page.getByRole('tab', { name: 'Énergie' }).click();
  await expect(page.getByRole('tab', { name: 'Énergie' })).toHaveAttribute('aria-selected', 'true');
  await expect(tools.getByRole('button', { name: /^Assemblage/ })).toHaveCount(0);
  await expect(tools.getByRole('button', { name: /^Réseau/ })).toBeVisible();
  await expect(tools.getByRole('button', { name: /^Câble/ })).toBeVisible();
  await page.getByRole('tab', { name: 'Tout' }).click();

  await page.getByRole('button', { name: /^Assemblage/ }).click();
  await clickTile(page, 31, 32);
  await page.keyboard.press('Escape');
  await clickTile(page, 31, 32);
  await expect(inspector(page)).toContainText('Aucun câble');
  await expect(inspector(page)).toContainText('Sans électricité');
  await page.getByRole('button', { name: /^Réseau/ }).click();
  await clickTile(page, 34, 32);
  await page.getByRole('button', { name: /^Câble/ }).click();
  await clickTile(page, 33, 32);
  await page.keyboard.press('Escape');
  await clickTile(page, 31, 32);
  await expect(inspector(page)).toContainText('10 / 150 kW');

  await inspector(page).getByRole('button', { name: /^Améliorer en Mk2/ }).click();
  await inspector(page).getByRole('button', { name: /^Améliorer en Mk3/ }).click();
  await expect(page.getByText('Machine améliorée en Mk3.')).toBeVisible();
  await expect(inspector(page)).toContainText('20 / 150 kW');

  // The energy panel lists the network, its demand and sources.
  await page.getByRole('navigation', { name: 'Panneaux' }).getByRole('button', { name: 'Énergie' }).click();
  const energy = page.getByRole('dialog', { name: 'Énergie' });
  const network = energy.getByRole('row', { name: 'Réseau 1' });
  await expect(network).toContainText('20\u2009kW');
  await expect(network).toContainText('150\u2009kW');
  await expect(network).toContainText('100\u2009%');
  await energy.getByRole('button', { name: 'Fermer' }).click();

  await page.getByRole('button', { name: 'Boutique', exact: true }).click();
  const shop = page.getByRole('dialog', { name: 'Boutique de composants' });
  await shop.getByLabel('Rechercher').fill('ceramique');
  await expect(shop.getByRole('list', { name: 'Boutique de composants' }).getByRole('listitem')).toHaveCount(1);
  await expect(shop.getByRole('listitem', { name: 'Poudre céramique' })).toBeVisible();
  await shop.getByLabel('Rechercher').fill('');
  await shop.getByLabel('Trier').selectOption('priceDesc');
  await expect(shop.getByRole('list', { name: 'Boutique de composants' }).getByRole('listitem').first()).toHaveAttribute('aria-label', 'Barre de combustible');
});

test('personnalise l’entreprise et confie le réassort d’un quai à un magasinier', async ({ page }) => {
  await page.goto('/');
  await startWorkshop(page, 'Atelier Héron');
  await page.getByRole('group', { name: 'Vitesse de simulation' }).getByRole('button', { name: 'Pause' }).click();

  await page.getByRole('button', { name: 'Entreprise', exact: true }).click();
  const company = page.getByRole('dialog', { name: 'Entreprise' });
  await company.getByLabel('Couleur').selectOption('sky');
  await company.getByLabel('Emblème').selectOption('bolt');
  await company.getByRole('button', { name: 'Enregistrer l’identité' }).click();
  await expect(page.getByText('Identité de l’entreprise enregistrée.')).toBeVisible();
  await expect(page.locator('.workshop-brand .brand-mark')).toHaveCSS('background-color', 'rgb(140, 200, 255)');
  await expect(company.getByRole('listitem', { name: 'Magasinier' })).toContainText('0 employé');
  await company.getByRole('button', { name: 'Fermer' }).click();

  await page.getByRole('button', { name: /^Réception/ }).click();
  await clickTile(page, 30, 34);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Personnel', exact: true }).click();
  const staff = page.getByRole('dialog', { name: 'Personnel' });
  const storekeeper = staff.getByRole('region', { name: 'Candidats' }).getByRole('listitem').filter({ hasText: 'Magasinier' }).first();
  await expect(storekeeper).toContainText('Tient un quai de réception');
  await storekeeper.getByRole('button', { name: /^Embaucher/ }).click();
  await staff.getByRole('button', { name: 'Fermer' }).click();

  await clickTile(page, 30, 34);
  await inspector(page).getByLabel('Magasinier').selectOption({ index: 1 });
  await inspector(page).getByRole('checkbox', { name: /Processeur 8 cœurs K8/ }).check();
  await expect(page.getByText('Liste de réassort enregistrée.')).toBeVisible();
  const before = await capital(page).innerText();
  await page.getByRole('group', { name: 'Vitesse de simulation' }).getByRole('button', { name: '×1' }).click();
  await expect(capital(page)).not.toHaveText(before, { timeout: 15_000 });
  await expect(inspector(page).getByRole('list', { name: 'Contenu du stock' })).toContainText('Processeur 8 cœurs K8');
});

test('choisit l’année de départ d’une carrière et consulte les époques et leurs pièces', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Nom de l’atelier').fill('Atelier 1985');
  await page.getByRole('radio', { name: /^Classique/ }).check();
  await expect(page.getByLabel('Année de départ (Carrière)')).toBeHidden();
  await page.getByRole('radio', { name: /^Carrière/ }).check();
  await page.getByLabel('Année de départ (Carrière)').selectOption('1985');
  await page.getByRole('button', { name: 'Nouvelle partie' }).click();
  await page.getByRole('dialog', { name: 'Choisissez votre terrain' }).getByRole('button', { name: /^Acheter ce terrain/ }).click();
  await page.getByRole('button', { name: 'Démarrer avec cette spécialité' }).first().click();
  await expect(page.getByLabel('Date', { exact: true })).toHaveText(/janvier 1985/i);

  await page.getByRole('button', { name: 'Époques', exact: true }).click();
  const eras = page.getByRole('dialog', { name: 'Époques' });
  await expect(eras.getByRole('listitem', { name: 'PC 16 bits' })).toContainText('Équipée');
  await expect(eras.getByRole('listitem', { name: 'PC 16 bits' })).toContainText('Disque dur 10 Mo');
  await expect(eras.getByRole('listitem', { name: 'Multimédia et 3D' })).toContainText('Dans 12 ans');
  await expect(eras.getByRole('listitem', { name: 'Micro-ordinateurs 8 bits' })).toHaveCount(0);
  await expect(eras.getByText('suit gratuitement chaque nouvelle époque')).toBeVisible();
  await eras.getByRole('button', { name: 'Fermer' }).click();

  await page.getByRole('button', { name: 'Boutique', exact: true }).click();
  const shop = page.getByRole('dialog', { name: 'Boutique de composants' });
  await shop.getByLabel('Rechercher').fill('disque dur');
  await expect(shop.getByRole('listitem', { name: 'Disque dur 10 Mo' })).toContainText('Nécessite la licence Ordinateurs');
  await expect(shop.getByRole('listitem', { name: 'Disque dur 250 Go' })).toBeVisible();
});

test('n’affiche pas les pièces historiques hors carrière', async ({ page }) => {
  await page.goto('/');
  await startWorkshop(page, 'Atelier moderne');
  await page.getByRole('button', { name: 'Boutique', exact: true }).click();
  const shop = page.getByRole('dialog', { name: 'Boutique de composants' });
  await shop.getByLabel('Rechercher').fill('processeur');
  await expect(shop.getByRole('listitem', { name: 'Processeur 8 cœurs K8' })).toBeVisible();
  await expect(shop.getByRole('listitem', { name: /^Processeur \d+ bits/ })).toHaveCount(0);
  await expect(page.getByLabel('Date', { exact: true })).toHaveCount(0);
});

test('propose le poste informatique et la plante dans l’aménagement, et pose une plante', async ({ page }) => {
  await page.goto('/');
  await startWorkshop(page, 'Atelier Verdure');
  await page.getByRole('group', { name: 'Vitesse de simulation' }).getByRole('button', { name: 'Pause' }).click();
  const tools = page.getByRole('group', { name: 'Outils de construction' });
  await page.getByRole('tab', { name: 'Aménagement' }).click();
  await expect(tools.getByRole('button', { name: /^Poste/ })).toBeVisible();
  await tools.getByRole('button', { name: /^Plante/ }).click();
  const before = await capital(page).innerText();
  await clickTile(page, 30, 30);
  await expect(capital(page)).not.toHaveText(before);
  await page.keyboard.press('Escape');
  await clickTile(page, 30, 30);
  await expect(inspector(page)).toContainText('Plante verte');
});

test('ouvre la carte du monde, suit une expédition et achète une usine en Inde', async ({ page }) => {
  const saved = JSON.parse(await readFile(new URL('./fixtures/career-world.json', import.meta.url), 'utf8'));
  await resumeFixture(page, saved);
  await page.getByRole('group', { name: 'Vitesse de simulation' }).getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: /^Monde/ }).click();
  const panel = page.getByRole('dialog', { name: 'Monde' });
  await expect(panel.getByRole('img', { name: 'Carte du monde' })).toBeVisible();
  await expect(panel.getByRole('region', { name: 'Expéditions en cours' })).toContainText('100 × Bobine de condensateurs · Chine');
  const regions = panel.getByRole('group', { name: 'Régions' });
  await regions.getByRole('button', { name: 'Mexique' }).click();
  await expect(panel.getByRole('region', { name: 'Mexique' })).toContainText('Usine possédée');
  await regions.getByRole('button', { name: 'Inde' }).click();
  const india = panel.getByRole('region', { name: 'Inde' });
  await expect(india).toContainText('Bateau 25 j · avion 2 j');
  await india.getByRole('button', { name: /^Acheter l’usine/ }).click();
  await expect(page.getByText('Usine achetée : Inde.')).toBeVisible();
  await india.getByLabel('Production').selectOption('circuit-board');
  await india.getByLabel('Débouché').selectOption('export');
  await india.getByLabel('Transport').selectOption('air');
  await india.getByRole('button', { name: 'Appliquer' }).click();
  await expect(page.getByText('Usine réglée : Inde.')).toBeVisible();
});

test('affiche les marchés, les rivaux et l’indice de prix dans la concurrence', async ({ page }) => {
  const saved = JSON.parse(await readFile(new URL('./fixtures/career-world.json', import.meta.url), 'utf8'));
  await resumeFixture(page, saved);
  await page.getByRole('group', { name: 'Vitesse de simulation' }).getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('button', { name: 'Concurrence', exact: true }).click();
  const panel = page.getByRole('dialog', { name: 'Concurrence' });
  const markets = panel.getByRole('table', { name: 'Marchés' });
  await expect(markets.getByRole('row', { name: 'Bobine de condensateurs' })).toContainText('300');
  await expect(markets.getByRole('row', { name: 'Bureautique' })).toContainText('100');
  await expect(panel.getByRole('listitem', { name: 'Xinhe Electronics' })).toContainText('Depuis 1990');
  await expect(panel.getByText('Rien à signaler pour l’instant.')).toBeVisible();

  // Marketing: neutral reputation, then a local campaign on the capacitor market.
  await expect(panel.getByText('50 / 100')).toBeVisible();
  await expect(panel.getByText('Effet sur vos prix de vente : 100 %.')).toBeVisible();
  const before = await capital(page).innerText();
  await panel.getByRole('combobox', { name: 'Marché' }).selectOption('capacitor-reel');
  await panel.getByRole('combobox', { name: 'Portée' }).selectOption('local');
  await panel.getByRole('button', { name: `Lancer la campagne · ${euros(2_100)}` }).click();
  await expect(page.getByText(`Campagne lancée pour ${euros(2_100)}.`)).toBeVisible();
  await expect(capital(page)).not.toHaveText(before);
  await expect(markets.getByRole('row', { name: 'Bobine de condensateurs' })).toContainText('330');
  await expect(panel.getByRole('button', { name: /^Lancer la campagne/ })).toBeDisabled();
  await expect(panel.getByText('Une campagne est déjà en cours sur ce marché.')).toBeVisible();
});

test('bâtit une fonderie de processeurs et met les puces maison dans les PC', async ({ page }) => {
  const saved = JSON.parse(await readFile(new URL('./fixtures/career-chips.json', import.meta.url), 'utf8'));
  await resumeFixture(page, saved);
  await page.getByRole('group', { name: 'Vitesse de simulation' }).getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('tab', { name: 'Production' }).click();
  const tools = page.getByRole('group', { name: 'Outils de construction' });
  await expect(tools.getByRole('button', { name: /^Fonderie RAM/ })).toBeVisible();
  await expect(tools.getByRole('button', { name: /^Fonderie GPU/ })).toBeVisible();
  await page.getByRole('button', { name: 'Technologies', exact: true }).click();
  const tech = page.getByRole('dialog', { name: 'Technologies' });
  const chips = tech.getByRole('region', { name: 'Puces maison dans les PC' });
  await expect(chips.getByRole('checkbox', { name: /Processeur maison/ })).toBeChecked();
  await chips.getByRole('checkbox', { name: /Puce mémoire maison/ }).check();
  await chips.getByRole('button', { name: 'Appliquer aux chaînes' }).click();
  await expect(page.getByText('Puces maison enregistrées pour les prochains PC.')).toBeVisible();
});

test('passe sur le site de l’usine en Chine, y construit puis revient à l’atelier', async ({ page }) => {
  const saved = JSON.parse(await readFile(new URL('./fixtures/career-world.json', import.meta.url), 'utf8'));
  await resumeFixture(page, saved);
  await page.getByRole('group', { name: 'Vitesse de simulation' }).getByRole('button', { name: 'Pause' }).click();
  const homeEquipment = await equipment(page).innerText();
  await page.getByRole('button', { name: /^Monde/ }).click();
  const world = page.getByRole('dialog', { name: 'Monde' });
  await world.getByRole('group', { name: 'Régions' }).getByRole('button', { name: 'Chine' }).click();
  await world.getByRole('button', { name: 'Construire sur ce site' }).click();
  await expect(page.getByLabel('Site')).toHaveValue('china');
  await expect(page.getByRole('button', { name: /^Direction/ })).toHaveCount(0);
  const before = await capital(page).innerText();
  await page.getByRole('button', { name: /^Stockage/ }).click();
  await clickTile(page, 30, 30);
  await expect(capital(page)).not.toHaveText(before);
  await page.keyboard.press('Escape');
  await clickTile(page, 30, 30);
  await expect(inspector(page)).toContainText('Casier de stockage');
  // Moving and demolishing work on the site shown.
  await page.keyboard.press('m');
  await clickTile(page, 30, 30);
  await clickTile(page, 32, 30);
  await expect(page.getByText('Équipement déplacé avec son contenu.')).toBeVisible();
  await page.keyboard.press('x');
  await clickTile(page, 32, 30);
  const demolition = page.getByRole('dialog', { name: /Démolir cet équipement/ });
  await expect(demolition).toContainText('Casier de stockage');
  await page.keyboard.press('Escape');
  await page.getByLabel('Site').selectOption('');
  await expect(equipment(page)).toHaveText(homeEquipment);
});

test('relie un quai d’expédition de l’atelier à un quai de réception en Chine', async ({ page }) => {
  const saved = JSON.parse(await readFile(new URL('./fixtures/career-world.json', import.meta.url), 'utf8'));
  await resumeFixture(page, saved);
  await page.getByRole('group', { name: 'Vitesse de simulation' }).getByRole('button', { name: 'Pause' }).click();
  await page.getByLabel('Site').selectOption('china');
  await page.getByRole('button', { name: /^Réception/ }).click();
  await clickTile(page, 30, 30);
  await page.keyboard.press('Escape');
  await page.getByLabel('Site').selectOption('');
  await page.getByRole('button', { name: /^Expédition/ }).click();
  await clickTile(page, 40, 33);
  await page.keyboard.press('Escape');
  await clickTile(page, 40, 33);
  const route = inspector(page);
  await expect(route.getByText('Sans route : le quai vend au grossiste.')).toBeVisible();
  await expect(route.getByLabel('Destination')).toHaveValue('china');
  await route.getByRole('combobox', { name: 'Transport' }).selectOption('air');
  await route.getByRole('button', { name: 'Enregistrer la route' }).click();
  await expect(page.getByText('Route enregistrée.')).toBeVisible();
  await expect(route).toContainText('Route vers Chine');
  await page.getByRole('button', { name: /^Monde/ }).click();
  await expect(page.getByRole('region', { name: 'Transferts entre sites' })).toContainText('Aucun transfert en route.');
});
