/*
 * Safe formula parser for bill layout formulas (v8 ev). Supports + - * / ( ), unary minus,
 * field ids and sum(id). Divide by zero gives 0. Result rounded to 2 dp. Never uses eval.
 *   ev('nw*rt', { nw: 10, rt: 5 }, id => total)  -> 50
 */
export function ev(f, sc, sum) {
  const t = String(f).match(/[a-z_]\w*|\d*\.?\d+|[-+*/(),]/gi) || [];
  let i = 0;
  const P = () => {
    const x = t[i++];
    if (x == '(') { const v = A(); i++; return v; }
    if (x == '-') return -P();
    if (/^[a-z_]/i.test(x)) {
      if (t[i] == '(') { i++; const a = t[i++]; i++; return sum(a); }
      return +sc[x] || 0;
    }
    return +x || 0;
  };
  const M = () => {
    let v = P();
    while (t[i] == '*' || t[i] == '/') { const o = t[i++], r = P(); v = o == '*' ? v * r : (r ? v / r : 0); }
    return v;
  };
  const A = () => {
    let v = M();
    while (t[i] == '+' || t[i] == '-') { const o = t[i++], r = M(); v = o == '+' ? v + r : v - r; }
    return v;
  };
  try { const r = A(); return isFinite(r) ? Math.round(r * 100) / 100 : 0; } catch { return 0; }
}
