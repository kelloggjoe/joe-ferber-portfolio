// Detail version switch. The detail version applies the fourteen modeling
// checks in DETAIL.md (window depth, roof eaves, arch stones, coping, weave,
// wheels, rope, cloth, fruit, edges, wet deck, pop-in, before/after).
// It is on when the host page sets globalThis.CASA_DETAIL = true (the
// separate detail page does this) or the address has ?detail=1; ?detail=0
// shows the original model for a same-camera comparison.
const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('detail') : null;
export const DETAIL = q != null ? q !== '0' : !!globalThis.CASA_DETAIL;
