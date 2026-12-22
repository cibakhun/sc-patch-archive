// Oeffentliche 3D-Modelle (Items in 3D, Schiffs-Hologramm) nur mit VB_3D=1
// beim Bauen, Standard aus in beiden Bauten (Krisz 22.12.2026). Regel und
// Begruendung: scripts/lib/public3d-switch.mjs.
import { oeffentlich3dImBau } from '../../scripts/lib/public3d-switch.mjs';

export const HAS_PUBLIC_3D: boolean = oeffentlich3dImBau();
