export function normalizeCurriculum(payload) {
  const units = Array.isArray(payload) ? payload : payload?.units;
  if (!Array.isArray(units)) throw new TypeError('Curriculum data must be an array or an object with a units array.');
  return units;
}
