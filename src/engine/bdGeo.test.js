import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getDivisions, getDistricts, getUpazilas, findUpazilaMatch } from './bdGeo.js';

test('bdGeo returns all 8 Bangladesh divisions and 64 districts from upazilas_bd.json', () => {
  const divisions = getDivisions();
  assert.equal(divisions.length, 8);
  assert.ok(divisions.some((d) => d.en === 'Rajshahi' && d.bn === 'রাজশাহী'));

  const allDistricts = getDistricts();
  assert.equal(allDistricts.length, 64);

  const rajDistricts = getDistricts('Rajshahi');
  assert.ok(rajDistricts.some((d) => d.en === 'Bogura'));
  assert.ok(rajDistricts.every((d) => d.divisionEn === 'Rajshahi'));
});

test('bdGeo filters upazilas by district and division and resolves matches', () => {
  const godagari = findUpazilaMatch('Godagari');
  assert.ok(godagari);
  assert.equal(godagari.district.en, 'Rajshahi');

  const rajUpazilas = getUpazilas('Rajshahi', 'Rajshahi');
  assert.ok(rajUpazilas.some((u) => u.en === 'Godagari'));
  assert.ok(rajUpazilas.every((u) => u.districtEn === 'Rajshahi'));
});
