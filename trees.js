// Her trees and fibre plants by tier. Each was drawn in Higgsfield, seen from four sides and made 3D in Tripo; the models are assets/tree/*.bin
// (t: trees, y: strange trees, p: plants, q: strange plants; two meshes in each file, the full one and the one for the distance).
export const WOODN = ['', 'Липа', 'Бреза', 'Бор', 'Дъб', 'Орех', 'Череша', 'Кедър', 'Червен бук', 'Абанос', 'Секвоя'];
export const WOODX = ['', 'Лунна върба', 'Небесно дърво', 'Звездно дърво', 'Златен лавър', 'Жарово дърво'];
export const FIBRE = ['', 'Коприва', 'Лен', 'Памук', 'Юта', 'Папур', 'Агаве', 'Копринка', 'Червен кенаф', 'Черен памук', 'Копринена черница'];
export const FIBREX = ['', 'Лунна нишка', 'Облачен памук', 'Звезден лен', 'Златна коприна', 'Огнен мак'];
// H height, W half width of its picture for the horizon, rr the trunk she walks into; no letter: the middle shape, a slim, b wide, s its sapling
export const TREES = {
  t1: { H: 7.0, W: 2.37, rr: 0.31 }, t1a: { H: 7.7, W: 1.62, rr: 0.21 }, t1b: { H: 6.44, W: 3.79, rr: 0.53 }, t1s: { H: 1.9, W: 0.65, rr: 0.15 },
  t2: { H: 8.4, W: 2.76, rr: 0.38 }, t2a: { H: 9.24, W: 2.4, rr: 0.33 }, t2b: { H: 7.73, W: 4.13, rr: 0.53 }, t2s: { H: 2.2, W: 0.62, rr: 0.15 },
  t3: { H: 9.6, W: 3.29, rr: 0.43 }, t3a: { H: 10.56, W: 3.0, rr: 0.34 }, t3b: { H: 8.83, W: 5.37, rr: 0.98 }, t3s: { H: 1.7, W: 0.5, rr: 0.15 },
  t4: { H: 8.4, W: 4.64, rr: 0.79 }, t4a: { H: 9.24, W: 3.1, rr: 0.34 }, t4b: { H: 7.73, W: 4.34, rr: 1.13 }, t4s: { H: 1.8, W: 0.75, rr: 0.15 },
  t5: { H: 7.6, W: 4.62, rr: 0.51 }, t5a: { H: 8.36, W: 3.35, rr: 0.3 }, t5b: { H: 6.99, W: 4.66, rr: 0.75 }, t5s: { H: 1.8, W: 0.77, rr: 0.15 },
  t6: { H: 6.6, W: 4.06, rr: 0.5 }, t6a: { H: 7.26, W: 2.9, rr: 0.36 }, t6b: { H: 6.07, W: 5.34, rr: 1.35 }, t6s: { H: 1.7, W: 0.61, rr: 0.15 },
  t7: { H: 10.2, W: 4.52, rr: 0.67 }, t7a: { H: 11.22, W: 2.93, rr: 0.31 }, t7b: { H: 9.38, W: 5.74, rr: 1.01 }, t7s: { H: 1.7, W: 0.66, rr: 0.15 },
  t8: { H: 9.0, W: 3.36, rr: 0.43 }, t8a: { H: 9.9, W: 2.12, rr: 0.28 }, t8b: { H: 8.28, W: 4.54, rr: 0.56 }, t8s: { H: 1.9, W: 0.64, rr: 0.15 },
  t9: { H: 7.4, W: 4.1, rr: 0.53 }, t9a: { H: 8.14, W: 3.44, rr: 0.5 }, t9b: { H: 6.81, W: 4.2, rr: 0.83 }, t9s: { H: 1.7, W: 0.64, rr: 0.15 },
  t10: { H: 16.5, W: 4.84, rr: 1.33 }, t10a: { H: 18.15, W: 3.41, rr: 0.65 }, t10b: { H: 15.18, W: 7.23, rr: 1.35 }, t10s: { H: 2.3, W: 0.7, rr: 0.15 },
  y1: { H: 7.0, W: 3.57, rr: 0.59 }, y1a: { H: 7.7, W: 3.24, rr: 0.6 }, y1b: { H: 6.44, W: 3.3, rr: 0.55 }, y1s: { H: 1.8, W: 0.64, rr: 0.15 },
  y2: { H: 9.0, W: 3.43, rr: 0.43 }, y2a: { H: 9.9, W: 2.92, rr: 0.46 }, y2b: { H: 8.28, W: 4.73, rr: 1.21 }, y2s: { H: 2.0, W: 0.66, rr: 0.15 },
  y3: { H: 7.4, W: 4.45, rr: 0.49 }, y3a: { H: 8.14, W: 2.5, rr: 0.32 }, y3b: { H: 6.81, W: 3.91, rr: 1.08 }, y3s: { H: 1.7, W: 0.7, rr: 0.15 },
  y4: { H: 8.6, W: 2.79, rr: 0.36 }, y4a: { H: 9.46, W: 1.81, rr: 0.21 }, y4b: { H: 7.91, W: 4.87, rr: 1.35 }, y4s: { H: 1.8, W: 0.66, rr: 0.15 },
  y5: { H: 7.2, W: 4.02, rr: 0.51 }, y5a: { H: 7.92, W: 2.56, rr: 0.41 }, y5b: { H: 6.62, W: 4.16, rr: 1.12 }, y5s: { H: 1.7, W: 0.57, rr: 0.15 }
};
