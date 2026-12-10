import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { seedVijayawadaDataset } from './vijayawadaSeed.js';

async function main() {
  await connectDatabase();
  await seedVijayawadaDataset(true);
  await disconnectDatabase();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
