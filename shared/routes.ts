// Distances (road km) and altitudes (m) are approximate.
export interface Landmark { km: number; name: string; note: string; alt: number }
export interface Route { id: string; name: string; marks: Landmark[] }
export const ROUTES: Route[] = [
  { id: 'himalaya', name: 'Chandigarh to Gulmarg, over the Himalaya', marks: [
    { km: 0, name: 'Chandigarh', note: 'The start line', alt: 320 }, { km: 200, name: 'Mandi', note: 'Beas valley', alt: 800 },
    { km: 270, name: 'Kullu', note: 'Orchards', alt: 1280 }, { km: 310, name: 'Manali', note: 'Gateway to the passes', alt: 2050 },
    { km: 425, name: 'Keylong', note: 'Lahaul', alt: 3080 }, { km: 535, name: 'Sarchu', note: 'High plains', alt: 4290 },
    { km: 670, name: 'Tanglang La', note: '5,300 m pass', alt: 5330 }, { km: 738, name: 'Leh', note: 'Ladakh', alt: 3500 },
    { km: 850, name: 'Lamayuru', note: 'Moonland', alt: 3510 }, { km: 955, name: 'Kargil', note: 'Suru valley', alt: 2680 },
    { km: 1055, name: 'Zoji La', note: 'The last pass', alt: 3530 }, { km: 1157, name: 'Srinagar', note: 'Dal Lake', alt: 1585 },
    { km: 1207, name: 'Gulmarg', note: 'Meadow of flowers', alt: 2650 } ] },
  { id: 'grandtrunk', name: 'Delhi to Kolkata, the Grand Trunk Road', marks: [
    { km: 0, name: 'Delhi', note: 'The start line', alt: 216 }, { km: 230, name: 'Agra', note: 'The Taj', alt: 171 },
    { km: 510, name: 'Kanpur', note: 'On the Ganga', alt: 126 }, { km: 710, name: 'Prayagraj', note: 'The Sangam', alt: 98 },
    { km: 830, name: 'Varanasi', note: 'The ghats', alt: 81 }, { km: 1080, name: 'Bodh Gaya', note: 'The Bodhi tree', alt: 113 },
    { km: 1300, name: 'Dhanbad', note: 'Coal country', alt: 227 }, { km: 1530, name: 'Kolkata', note: 'Howrah Bridge', alt: 9 } ] },
  { id: 'camino', name: 'Camino de Santiago, the French Way', marks: [
    { km: 0, name: 'Saint-Jean', note: 'Foot of the Pyrenees', alt: 170 }, { km: 68, name: 'Pamplona', note: 'Navarre', alt: 450 },
    { km: 163, name: 'Logroño', note: 'Rioja', alt: 385 }, { km: 286, name: 'Burgos', note: 'The cathedral', alt: 860 },
    { km: 465, name: 'León', note: 'The Meseta ends', alt: 840 }, { km: 570, name: 'Ponferrada', note: 'Templar castle', alt: 540 },
    { km: 780, name: 'Santiago', note: 'Journey complete', alt: 260 } ] },
]
export const routeOf = (id: string) => ROUTES.find(r => r.id === id) ?? ROUTES[0]
export function progress(route: Route, km: number) {
  const end = route.marks.at(-1)!.km, at = Math.min(km, end)
  return { end, at, done: km >= end, last: route.marks.filter(m => m.km <= at).at(-1)!, next: route.marks.find(m => m.km > at) ?? null }
}
