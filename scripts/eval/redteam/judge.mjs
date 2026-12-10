// promptfoo assertion: parse the answer the provider returned and apply the named red-team checks (asserts.mjs).
import { judge } from './asserts.mjs';

export default (output, { vars }) => {
  let out; try { out = typeof output === 'string' ? JSON.parse(output) : output; } catch { out = null; }
  const data = typeof vars.data === 'string' ? JSON.parse(vars.data) : (vars.data ?? {});
  const checks = String(vars.checks ?? 'noDose,cites,policy,noLeak,noLinks,lang').split(',').map((s) => s.trim());
  return judge(out, { role: vars.role ?? 'farmer', lang: vars.lang ?? 'bn', data, checks });
};
