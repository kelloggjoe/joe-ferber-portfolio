// Detail version switch. The detail version applies the fourteen modeling
// checks in DETAIL.md (window depth, roof eaves, arch stones, coping, weave,
// wheels, rope, cloth, fruit, edges, wet deck, pop-in, before/after).
// It is on by default (it replaced the original as the main version);
// ?detail=0 shows the original model for a same-camera comparison. The
// separate detail page sets globalThis.CASA_DETAIL = true, which also shows
// the compare link under Settings.
const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('detail') : null;
export const DETAIL = q != null ? q !== '0' : (globalThis.CASA_DETAIL ?? true);
