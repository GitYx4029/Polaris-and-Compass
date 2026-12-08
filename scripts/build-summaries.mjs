import fs from 'node:fs/promises';
import {createBasketSummary,createMarginSummary} from '../lib/snapshotSummary.ts';
for(const [name,create] of [['etf-basket',createBasketSummary],['margin',createMarginSummary]]){
  const raw=await fs.readFile(`public/data/${name}.json`,'utf8'),summary=JSON.stringify(create(JSON.parse(raw)));
  await fs.writeFile(`public/data/${name}-summary.json`,summary+'\n');
  console.log(`${name}: ${Buffer.byteLength(raw)} -> ${Buffer.byteLength(summary)} bytes; full history retained`);
}
