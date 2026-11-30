import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateEnergy, ENERGY_PRESETS, RO_COST_PER_KWH } from '../src/explorers/energy.mjs';

const near = (actual, expected, tolerance = 1e-8) => assert.ok(Math.abs(actual-expected)<tolerance, `${actual} != ${expected}`);

test('both published cap baselines reproduce Ofgem workbook totals', () => {
  for (const [preset,source] of Object.entries(ENERGY_PRESETS)) {
    const model = calculateEnergy({preset});
    near(model.total, source.publishedTotal);
    near(model.delta, 0);
    near(Object.values(model.costs).reduce((a,b)=>a+b,0),model.total);
  }
});

test('zero usage preserves the published connected-supply standing charges', () => {
  const model = calculateEnergy({electricity:0,gas:0});
  near(model.total,308.1125190182979);
  near(model.publicFunding,0);
  near(model.costs.wholesale,0);
});

test('moving RO funding changes who pays without destroying the cost or deducting the existing grant twice', () => {
  const baseline = calculateEnergy();
  const allOnBills = calculateEnergy({publicShare:0});
  const allPublic = calculateEnergy({publicShare:100});
  near(baseline.publicFunding,2500*RO_COST_PER_KWH*.75);
  near(allOnBills.total+allOnBills.publicFunding,baseline.total+baseline.publicFunding);
  near(allPublic.total+allPublic.publicFunding,baseline.total+baseline.publicFunding);
  near(allOnBills.total-baseline.total,baseline.publicFunding);
  near(allPublic.total-baseline.total,-2500*RO_COST_PER_KWH*.25);
});

test('halving wholesale changes only wholesale and its gas VAT, not the entire bill', () => {
  const base = calculateEnergy();
  const half = calculateEnergy({wholesale:50});
  near(half.costs.wholesale,base.costs.wholesale/2);
  near(half.costs.network,base.costs.network);
  near(half.costs.other,base.costs.other);
  near(half.costs.policy,base.costs.policy);
  near(base.total-half.total,base.electricity.costs.wholesale/2+base.gas.costs.wholesale/2*1.05);
  assert.ok(half.total>base.total/2);
});

test('bill computed from derived unit rates and standing charges agrees at custom use', () => {
  const model=calculateEnergy({electricity:4200,gas:13000,wholesale:65,network:120,publicShare:20});
  const {electricity:e,gas:g}=model.rates;
  near(model.total,(4200*e.unit+13000*g.unit+365*(e.standing+g.standing))/100);
});

test('numeric bounds prevent negative consumption or invalid public shares', () => {
  const model=calculateEnergy({electricity:-100,gas:NaN,publicShare:150,wholesale:-50});
  assert.equal(model.values.electricity,0);
  assert.equal(model.values.gas,9500);
  assert.equal(model.values.publicShare,100);
  assert.equal(model.values.wholesale,0);
  assert.ok(Number.isFinite(model.total));
});
