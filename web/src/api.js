export async function api(url, data) {
  const r = await fetch('/api/' + url, data ? {method: 'POST', headers: {'Content-Type': 'application/json', 'X-BB': '1'}, body: JSON.stringify(data)} : {});
  const j = await r.json().catch(() => ({error: 'Server error'}));
  if (!r.ok) throw Object.assign(new Error(j.error), {status: r.status});
  return j;
}
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
