import { chromium } from 'playwright-core';

const BASE_URL = 'http://localhost:5173';
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

function assert(cond, msg) {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

async function run() {
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-gpu'],
  });

  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();

  const consoleErrors = [];
  const pageErrors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('response', (res) => {
    if (res.status() >= 400 && !res.url().includes('tile.openstreetmap.org')) {
      consoleErrors.push(`HTTP ${res.status()} on ${res.url()}`);
    }
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  try {
    console.log('0. Resetting demo baseline before E2E suite...');
    await page.request.post('http://localhost:5000/api/simulations/reset');

    console.log('1. Loading Landing Gate...');
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.getByTestId('enter-dashboard-btn').waitFor({ timeout: 10000 });
    const landingText = await page.textContent('body');
    assert(landingText.includes('ResQSwarm AI'), 'Landing title missing');
    assert(landingText.includes('Vijayawada Flood Corridor'), 'Landing scenario missing');

    console.log('2. Entering Emergency Command Dashboard...');
    await page.getByTestId('enter-dashboard-btn').click();
    await page.getByTestId('dashboard-activate-swarm').waitFor({ timeout: 10000 });
    const dashText = await page.textContent('body');
    assert(dashText.includes('5,000'), 'Affected population KPI missing');
    assert(dashText.includes('Disaster Intelligence Agent'), 'Agent list missing on dashboard');

    console.log('3. Checking Live Disaster Map...');
    await page.getByTestId('nav-map').click();
    await page.locator('.leaflet-container').waitFor({ timeout: 10000 });
    await page.waitForFunction(
      () => (document.body.textContent || '').includes('OSM Hospitals (20)'),
      null,
      { timeout: 10000 }
    );
    const mapText = await page.textContent('body');
    assert(mapText.includes('Location & Route Inspector'), 'Map inspector missing');

    console.log('4. Activating 8-Agent Emergency Swarm...');
    await page.getByTestId('nav-swarm').click();
    await page.getByTestId('activate-emergency-swarm-btn').waitFor();
    await page.getByTestId('activate-emergency-swarm-btn').click();
    await page.waitForFunction(
      () => (document.body.textContent || '').includes('staged behind Human Approval Gate'),
      null,
      { timeout: 15000 }
    );

    console.log('5. Verifying Emergency Supply Chain...');
    await page.getByTestId('nav-supply').click();
    await page.waitForFunction(
      () => (document.body.textContent || '').includes('Vijayawada Central Relief Depot'),
      null,
      { timeout: 10000 }
    );
    const supplyText = await page.textContent('body');
    assert(supplyText.includes('Vijayawada Central Relief Depot'), 'Warehouse missing');
    assert(supplyText.includes('Krishna Valley Aqua Pure'), 'Supplier missing');

    console.log('6. Approving Missions via Human Approval Gate...');
    await page.getByTestId('nav-fleet').click();
    await page.getByTestId('approve-all-missions-btn').waitFor({ timeout: 10000 });
    await page.getByTestId('approve-all-missions-btn').click();
    await page.waitForFunction(
      () => (document.body.textContent || '').includes('Human-in-the-Loop Dispatch Gate (0 Pending Missions)'),
      null,
      { timeout: 12000 }
    );

    console.log('7. Testing Demand Forecasting (24h horizon) & Optimization...');
    await page.getByTestId('nav-forecasting').click();
    await page.getByTestId('horizon-24h').click();
    await page.waitForFunction(
      () => (document.body.textContent || '').includes('Before vs. After Optimization Engine'),
      null,
      { timeout: 10000 }
    );

    console.log('8. Running Emergency Simulation Lab & Dynamic Replanning...');
    await page.getByTestId('nav-simulation').click();
    await page.getByTestId('scenario-cyclone').click();
    await page.getByTestId('run-autonomous-response-btn').click();
    await page.waitForFunction(
      () => (document.body.textContent || '').includes('Simulation Results: Baseline vs. Optimized Swarm Plan'),
      null,
      { timeout: 15000 }
    );
    await page.getByTestId('inject-road-blockage-btn').click();
    await page.waitForFunction(
      () => (document.body.textContent || '').includes('Dynamic Replanning Decision History'),
      null,
      { timeout: 15000 }
    );

    console.log('9. Checking Mission Reports & Audit Trail...');
    await page.getByTestId('nav-reports').click();
    await page.getByTestId('export-pdf-btn').waitFor({ timeout: 10000 });
    const reportText = await page.textContent('body');
    assert(reportText.includes('Immutable Governance & Agent Decision Audit Trail'), 'Audit trail missing');

    console.log('10. Checking Mobile Responsive Viewport (390x844)...');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(300);
    const mobileMenuBtn = page.getByLabel('Open navigation');
    assert(await mobileMenuBtn.isVisible(), 'Mobile navigation toggle not visible at 390px');
    await mobileMenuBtn.click();
    await page.waitForTimeout(200);
    assert(await page.getByTestId('nav-dashboard').last().isVisible(), 'Mobile drawer nav did not open');

    // Filter out harmless network warnings if external tile/weather servers are unreachable offline
    const criticalErrors = pageErrors.concat(
      consoleErrors.filter((e) => !e.includes('tile.openstreetmap.org') && !e.includes('ERR_NAME_NOT_RESOLVED'))
    );
    assert(criticalErrors.length === 0, `Unexpected browser errors: ${criticalErrors.join(' | ')}`);

    // Restore clean seeded baseline so the live dashboard opens in pristine demo state
    await page.request.post('http://localhost:5000/api/simulations/reset');

    console.log('ALL E2E BROWSER CHECKS PASSED CLEANLY!');
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
